# 01 · Authentication & sessions

**Actors:** Owner and Tenant self-register; Staff are created by an Owner; Super admins sign in with an allowlisted Google account.
**Code:** `backend/src/modules/auth/*`, `backend/src/lib/auth.ts`, `backend/src/middleware/authenticate.ts`, `authorize.ts`
**Frontend:** `frontend/src/pages/Login.tsx`, `Register.tsx`, `frontend/src/lib/auth.tsx`, `lib/api.ts`

---

## Overview

```mermaid
sequenceDiagram
  participant U as User
  participant FE as Frontend
  participant API as Backend
  participant DB as MongoDB

  U->>FE: email + password
  FE->>API: POST /auth/login
  API->>DB: find user, verify bcrypt hash
  API->>DB: create RefreshToken (sha256 hash only)
  API-->>FE: { user, accessToken (15m), refreshToken (7d) }
  FE->>FE: store both in localStorage
  Note over FE,API: every request → Authorization: Bearer <accessToken>
  API-->>FE: 401 when access token expires
  FE->>API: POST /auth/refresh { refreshToken }
  API->>DB: revoke old token, issue new pair (rotation)
  API-->>FE: new { accessToken, refreshToken }
```

## Registration `[public]`

`POST /auth/register` accepts `{ email, password, fullName, phone?, role? }`. The Google signup endpoint, `POST /auth/register/google`, accepts `{ credential, role? }`.

- Public signup accepts Gmail addresses and the `OWNER` or `TENANT` role. Tenant is the default. Property owners create staff accounts separately.
- Passwords require at least eight characters, an uppercase letter, a lowercase letter and a digit, with a maximum of 72 bytes.
- The API sends a six-digit code via Brevo and returns a `challengeId`. Codes expire after 10 minutes and allow five guesses. The API stores a keyed hash of the code.
- `POST /auth/register/resend` accepts `{ challengeId }` after a one-minute delay. `POST /auth/register/verify` accepts `{ challengeId, code }` and creates the account and session after confirmation. Successful registration records the `auth.register` audit event.
- An existing account returns `409 ACCOUNT_EXISTS` with its saved role after mailbox confirmation. A valid Google ID token can establish ownership of the Gmail address during Google signup. [Google ID token verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)

## Login `[public]`

`POST /auth/login` — body `{ email, password }`

- Generic `401` (`Invalid email or password`) whether the email is unknown, the password is wrong, or the account is inactive — no user enumeration.
- Rate limited: 20 attempts / 15 min / IP (`authLimiter`).
- Tenant and property owner sign-in requires Gmail. Staff credentials and allowlisted administrator access follow their existing sign-in rules.
- Returns `{ user, accessToken, refreshToken }`.
- Audit: `auth.login`.

## Google sign-in `[public]`

`POST /auth/google` — body `{ credential }`

- The browser receives an ID token from Google Identity Services. The API uses Google's
  verifier to check the signature, issuer, expiry, and configured audience; the email
  must be verified.
- New tenant and owner accounts start at **Get started** and complete Gmail verification.
  An email in `SUPER_ADMIN_EMAILS` receives the super admin role through sign-in.
- An existing password account with the same email is only linked automatically when
  that email is in the admin allowlist. Other users can sign in with their password,
  then connect the same Google email from the Account page (`POST /auth/google/link`).
- Public user responses include `googleConnected` and `hasPassword`. A Google account
  without a password is routed to `/set-password` before entering its workspace.
  Protected API requests are also blocked until setup is complete; identity lookup,
  initial password setup, and sign-out remain available.
- Super admins can use email/password once a password is set, provided their email
  remains in `SUPER_ADMIN_EMAILS`. Promoting an account revokes its previous refresh
  tokens; access tokens with an old role are rejected.

## First password setup `[authenticated]`

`POST /auth/set-password` — body `{ password }`

- Requires an authenticated, active Google-connected account with no existing password.
- Uses the same 8–128 character policy as registration and stores a bcrypt hash.
- An atomic conditional update prevents concurrent requests from overwriting a password.
- Returns the public user with `hasPassword: true`; hashes are never returned.
- An existing password can only be changed via `/auth/change-password`, with the current password.
- Audit: `auth.set_password`.

## Tokens

| Token | Lifetime | Storage | Notes |
| --- | --- | --- | --- |
| Access (JWT) | `JWT_ACCESS_EXPIRES` (15m) | client `localStorage` | claims: `sub`, `email`, `role`, `name` |
| Refresh (opaque random 48 bytes, base64url) | `JWT_REFRESH_EXPIRES` (7d) | **only its SHA-256 hash** in `RefreshToken` | rotated on every use |

A DB leak of `RefreshToken` rows cannot mint sessions — only hashes are stored.

## Refresh & rotation

`POST /auth/refresh` — body `{ refreshToken }`

1. Look up by `sha256(token)`.
2. Reject if missing, revoked, expired, or the user is inactive → `401`.
3. **Revoke the used token** (`revokedAt = now`).
4. Issue a fresh access + refresh pair.

The frontend axios interceptor (`lib/api.ts`) does this automatically on the first
`401`, retries the original request once, and de-duplicates concurrent refreshes
with a single in-flight promise. If refresh fails it clears tokens and redirects to `/login`.

## Logout

| Endpoint | Effect |
| --- | --- |
| `POST /auth/logout` `{ refreshToken }` | revokes that one session |
| `POST /auth/logout-all` `[authenticated]` | revokes **all** the user's non-revoked refresh tokens. Audit `auth.logout_all`. |

## Change password

`POST /auth/change-password` `[authenticated]` — body `{ currentPassword, newPassword }`

- Verifies `currentPassword` → `401` if wrong.
- Re-hashes and stores the new password.
- **Revokes every session** (all refresh tokens) — the user must sign in again everywhere.
- Audit: `auth.change_password`.

## Request authentication (every protected route)

`authenticate` middleware:

1. Requires `Authorization: Bearer <jwt>` → `401` if absent.
2. Verifies the JWT signature/expiry → `401` on failure.
3. Re-loads the user from the DB on **every request** and checks `isActive`, role consistency, and the admin allowlist → `401` when access is no longer valid.
4. Attaches `req.user = { id, email, role, fullName }`.

`optionalAuthenticate` does the same but never fails — used where a route is nicer with a user but works without one.

## Authorization (RBAC)

`authorize(...roles)` runs after `authenticate`:

- `401` if no `req.user`.
- `403 FORBIDDEN` (`Requires role: X or Y`) if `req.user.role` isn't in the list.

Route groups are role-locked at the router level, e.g. `ownerApplicationRoutes.use(authenticate, authorize('OWNER'))`. Ownership of the specific record is then checked in the service layer (see [`lib/access.ts`](../../backend/src/lib/access.ts)).

## Edge cases

| Situation | Result |
| --- | --- |
| Expired access token, valid refresh | transparent refresh + retry (frontend) |
| Expired/revoked refresh token | `401`, tokens cleared, redirect to login |
| Account deactivated mid-session | next request → `401` (DB check in `authenticate`) |
| Password changed elsewhere | all other sessions invalidated on next request |
| 21st login attempt in 15 min | `429 RATE_LIMITED` |
| Register with existing email | `409 CONFLICT` |
| Register with `role: "STAFF"` | `400` validation error |
