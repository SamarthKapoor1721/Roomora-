import { Router } from 'express';
import { z } from 'zod';
import { generateRefreshToken, hashPassword, hashToken } from '../../lib/auth';
import { badRequest, AppError } from '../../lib/errors';
import { asyncHandler, ok } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { authLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { registerSchema } from './auth.schema';

const requestSchema = z.object({ email: z.string().trim().toLowerCase().max(254).email() });
const resetSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{64}$/),
  password: registerSchema.shape.password.refine((value) => Buffer.byteLength(value) <= 72, 'Password must be at most 72 bytes'),
});

const expiryMs = 30 * 60 * 1000;

async function sendReset(email: string, config: { key: string; from: string; origin: URL }) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user?.isActive || !user.passwordHash || email.endsWith('@accounts.roomora.invalid')) return;

  const { token, tokenHash } = generateRefreshToken();
  const updated = await prisma.user.updateMany({
    where: { id: user.id, email, isActive: true, passwordHash: user.passwordHash },
    data: { passwordResetHash: tokenHash, passwordResetExpiresAt: new Date(Date.now() + expiryMs) },
  });
  if (!updated.count) return;

  const link = new URL('/reset-password', config.origin);
  link.hash = new URLSearchParams({ token }).toString();
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': config.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: { name: 'Roomora', email: config.from },
      to: [{ email }],
      subject: 'Reset your Roomora password',
      textContent: `Reset your Roomora password using this link within 30 minutes:\n\n${link}\n\nIf you did not request this, you can ignore this email.`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('Password reset email provider rejected the request');
}

export const passwordRecoveryRoutes = Router();

passwordRecoveryRoutes.post('/forgot-password', authLimiter, validate({ body: requestSchema }), asyncHandler(async (req, res) => {
  const key = process.env.BREVO_API_KEY?.trim();
  const sender = z.string().email().safeParse(process.env.PASSWORD_RESET_FROM?.trim());
  const origin = URL.canParse(process.env.PASSWORD_RESET_ORIGIN ?? '') ? new URL(process.env.PASSWORD_RESET_ORIGIN!) : null;
  if (!key || !sender.success || !origin || !(origin.protocol === 'https:' || (origin.protocol === 'http:' && origin.hostname === 'localhost'))) {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Password reset email is currently unavailable. Contact support for help.');
  }

  // Return the same response without waiting for account lookup or email delivery.
  void sendReset(req.body.email, { key, from: sender.data, origin }).catch(() => {
    console.error('[password recovery] Could not prepare or deliver reset email');
  });
  ok(res, { success: true }, 202);
}));

passwordRecoveryRoutes.post('/reset-password', authLimiter, validate({ body: resetSchema }), asyncHandler(async (req, res) => {
  const tokenHash = hashToken(req.body.token);
  const user = await prisma.user.findFirst({
    where: { passwordResetHash: tokenHash, passwordResetExpiresAt: { gt: new Date() }, isActive: true },
    select: { id: true, passwordHash: true },
  });
  if (!user?.passwordHash) throw badRequest('This reset link is invalid or expired. Request a new link.');
  const passwordHash = await hashPassword(req.body.password);
  await prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: { id: user.id, passwordHash: user.passwordHash, isActive: true, passwordResetHash: tokenHash, passwordResetExpiresAt: { gt: new Date() } },
      data: { passwordHash, passwordResetHash: null, passwordResetExpiresAt: null },
    });
    if (!updated.count) throw badRequest('This reset link is invalid or expired. Request a new link.');
    await tx.refreshToken.updateMany({ where: { userId: user.id }, data: { revokedAt: new Date() } });
  });
  ok(res, { success: true });
}));
