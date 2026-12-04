import type { Role } from '@prisma/client';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../../config/env';
import {
  generateRefreshToken,
  hashPassword,
  hashToken,
  refreshTokenExpiry,
  signAccessToken,
  verifyPassword,
} from '../../lib/auth';
import { badRequest, conflict, forbidden, unauthorized } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { isGmail, type GoogleInput, type LoginInput, type RegisterInput } from './auth.schema';
import { beginSignup, existingAccount, findSignupAccount, resendSignup, verifySignup } from './signupVerification';

const googleClient = new OAuth2Client();

async function verifiedGoogleAccount(credential: string) {
  if (!env.googleClientId) throw badRequest('Google sign-in is not configured');
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: env.googleClientId });
    payload = ticket.getPayload();
  } catch {
    throw unauthorized('Invalid Google credential');
  }
  if (!payload?.sub || !payload.email || !payload.email_verified) throw unauthorized('Google email must be verified');
  return { id: payload.sub, email: payload.email.toLowerCase(), name: payload.name };
}

interface SessionMeta {
  userAgent?: string;
  ip?: string;
}

function toPublicUser(u: {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  phone: string | null;
  staffType: string | null;
  googleId: string | null;
  passwordHash: string | null;
}) {
  return {
    id: u.id,
    email: u.role === 'STAFF' && u.email.endsWith('@accounts.roomora.invalid') ? '' : u.email,
    fullName: u.fullName,
    role: u.role,
    phone: u.phone,
    staffType: u.staffType,
    googleConnected: !!u.googleId,
    hasPassword: !!u.passwordHash,
  };
}

async function issueSession(
  user: { id: string; email: string; role: Role; fullName: string },
  meta: SessionMeta,
) {
  if ((user.role === 'TENANT' || user.role === 'OWNER') && !isGmail(user.email)) {
    throw forbidden('Tenant and property owner accounts require a Gmail address. Contact support to update your account.');
  }
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
    name: user.fullName,
  });
  const { token: refreshToken, tokenHash } = generateRefreshToken();
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: refreshTokenExpiry(),
      userAgent: meta.userAgent,
      ip: meta.ip,
    },
  });
  return { accessToken, refreshToken };
}

export const authService = {
  async register(input: RegisterInput) {
    const { password, ...profile } = input;
    return beginSignup({ ...profile, passwordHash: await hashPassword(password) });
  },

  async registerGoogle(input: GoogleInput) {
    const { id, email, name } = await verifiedGoogleAccount(input.credential);
    if (!isGmail(email)) throw badRequest('Use an @gmail.com address to create a Roomora account.');
    const existing = await findSignupAccount(prisma, email, id);
    if (existing) throw existingAccount(existing.role);
    return beginSignup({ email, googleId: id, fullName: name || email.split('@')[0], role: input.role });
  },

  resendSignup,

  async confirmSignup(challengeId: string, code: string, meta: SessionMeta) {
    const user = await verifySignup(challengeId, code);
    const session = await issueSession(user, meta);
    return { user: toPublicUser(user), ...session };
  },

  async login(input: LoginInput, meta: SessionMeta) {
    const identifier = input.email.trim();
    const user = identifier.includes('@')
      ? await prisma.user.findUnique({ where: { email: identifier.toLowerCase() } })
      : await prisma.user.findFirst({ where: { role: 'STAFF', OR: [{ phone: identifier }, { staffProfile: { is: { workerId: identifier } } }] } });
    if (!user || !user.isActive || !user.passwordHash || (user.role === 'SUPER_ADMIN' && !env.superAdminEmails.includes(user.email))) throw unauthorized('Invalid credentials');
    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) throw unauthorized('Invalid credentials');
    const session = await issueSession(user, meta);
    return { user: toPublicUser(user), ...session };
  },

  async google(input: GoogleInput, meta: SessionMeta) {
    const { id, email, name } = await verifiedGoogleAccount(input.credential);
    const admin = env.superAdminEmails.includes(email);
    let user = await prisma.user.findFirst({ where: { googleId: id } });
    if (user && user.email !== email) throw forbidden('Google account email has changed; contact an administrator');
    const existing = user ?? await prisma.user.findUnique({ where: { email } });
    if (!admin && existing?.role !== 'STAFF' && !isGmail(email)) throw forbidden('Sign in with an @gmail.com address.');
    if (!user) {
      if (existing && !admin) throw conflict('An account with this email already exists. Sign in with its password.');
      if (!existing && !admin) throw badRequest('Create a Roomora account and verify your Gmail before signing in.');
      if (existing && existing.googleId && existing.googleId !== id) throw forbidden('This email is linked to another Google account');
      if (existing && !existing.isActive) throw forbidden('This account has been disabled');
      if (existing) {
        user = await prisma.user.update({ where: { id: existing.id }, data: { googleId: id, role: 'SUPER_ADMIN' } });
        await prisma.refreshToken.updateMany({ where: { userId: existing.id, OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }] }, data: { revokedAt: new Date() } });
      } else {
        user = await prisma.user.create({ data: { email, googleId: id, fullName: name || email.split('@')[0], role: 'SUPER_ADMIN' } });
      }
    }
    if (!user.isActive) throw forbidden('This account has been disabled');
    if (user.role === 'SUPER_ADMIN' && !admin) throw forbidden('Administrator access is no longer configured');
    if (admin && user.role !== 'SUPER_ADMIN') {
      user = await prisma.user.update({ where: { id: user.id }, data: { role: 'SUPER_ADMIN' } });
      await prisma.refreshToken.updateMany({ where: { userId: user.id, OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }] }, data: { revokedAt: new Date() } });
    }
    const session = await issueSession(user, meta);
    return { user: toPublicUser(user), ...session };
  },

  async linkGoogle(userId: string, credential: string) {
    if (!env.googleClientId) throw badRequest('Google sign-in is not configured');
    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: env.googleClientId });
      payload = ticket.getPayload();
    } catch {
      throw unauthorized('Invalid Google credential');
    }
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) throw unauthorized();
    if (!payload?.sub || !payload.email_verified || payload.email?.toLowerCase() !== user.email) throw forbidden('Use the Google account with the same email address');
    const linked = await prisma.user.findFirst({ where: { googleId: payload.sub } });
    if (linked && linked.id !== userId) throw conflict('This Google account is already linked to another user');
    if (user.googleId && user.googleId !== payload.sub) throw conflict('This account is already linked to another Google account');
    const updated = await prisma.user.update({ where: { id: userId }, data: { googleId: payload.sub } });
    return toPublicUser(updated);
  },

  async refresh(refreshToken: string, meta: SessionMeta) {
    const tokenHash = hashToken(refreshToken);
    const record = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!record || record.revokedAt || record.expiresAt < new Date() || !record.user.isActive || (record.user.role === 'SUPER_ADMIN' && !env.superAdminEmails.includes(record.user.email))) {
      throw unauthorized('Invalid or expired refresh token');
    }

    // Rotate: revoke the used token, issue a fresh pair.
    await prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date() },
    });
    const session = await issueSession(record.user, meta);
    return { user: toPublicUser(record.user), ...session };
  },

  async logout(refreshToken: string) {
    const tokenHash = hashToken(refreshToken);
    await prisma.refreshToken.updateMany({
      where: { tokenHash, OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }] },
      data: { revokedAt: new Date() },
    });
  },

  async logoutAll(userId: string) {
    await prisma.refreshToken.updateMany({
      where: { userId, OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }] },
      data: { revokedAt: new Date() },
    });
  },

  async me(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) throw unauthorized();
    return toPublicUser(user);
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw unauthorized();
    if (!user.passwordHash) throw badRequest('This account uses Google sign-in');
    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) throw unauthorized('Current password is incorrect');
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await hashPassword(newPassword), passwordResetHash: null, passwordResetExpiresAt: null },
    });
    // Invalidate all other sessions on password change.
    await prisma.refreshToken.updateMany({
      where: { userId, OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }] },
      data: { revokedAt: new Date() },
    });
  },

  async setPassword(userId: string, password: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) throw unauthorized();
    if (!user.googleId) throw badRequest('Sign in with Google before setting your first password');
    if (user.passwordHash) throw conflict('A password is already set. Use Change password in your account.');
    const updated = await prisma.user.updateMany({
      where: { id: userId, isActive: true, OR: [{ passwordHash: null }, { passwordHash: { isSet: false } }] },
      data: { passwordHash: await hashPassword(password) },
    });
    if (updated.count !== 1) throw conflict('A password is already set. Sign in with your password.');
    return { ...toPublicUser(user), hasPassword: true };
  },
};
