import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { Prisma, type Role } from '@prisma/client';
import { env } from '../../config/env';
import { AppError, badRequest, conflict } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { emailSender, sendTransactionalEmail } from '../../lib/transactionalEmail';

type SignupProfile = {
  email: string;
  fullName: string;
  role: Role;
  phone?: string | null;
  passwordHash?: string | null;
  googleId?: string | null;
};

const CODE_DURATION_MS = 10 * 60_000;
const RESEND_DELAY_MS = 60_000;
const MAX_ATTEMPTS = 5;

function gmailMailbox(email: string) {
  return email.split('@')[0].split('+')[0].replaceAll('.', '');
}

const roleLabels: Record<Role, string> = {
  TENANT: 'Tenant', OWNER: 'Property owner', STAFF: 'Staff', SUPER_ADMIN: 'Super admin',
};

export function existingAccount(role: Role) {
  return new AppError(409, 'ACCOUNT_EXISTS', `An account already exists for this Gmail address. Your role is ${roleLabels[role]}. Sign in to continue.`, { role });
}

export async function findSignupAccount(db: Prisma.TransactionClient, email: string, googleId?: string | null) {
  const exact = await db.user.findFirst({
    where: { OR: [{ email }, ...(googleId ? [{ googleId }] : [])] }, select: { role: true },
  });
  if (exact) return exact;

  // Gmail delivers dotted addresses and plus aliases to the same inbox, including older Roomora accounts.
  const mailbox = gmailMailbox(email);
  const pattern = `^${mailbox.split('').join('\\.?')}(?:\\+[^@]+)?@gmail\\.com$`;
  const matches = await db.user.findRaw({
    filter: { email: { $regex: pattern } }, options: { projection: { role: 1, _id: 0 }, limit: 1 },
  }) as unknown as { role: Role }[];
  return matches[0] ?? null;
}

function digest(challengeId: string, code: string) {
  return createHmac('sha256', env.jwt.accessSecret).update(`signup:${challengeId}:${code}`).digest('hex');
}

function issueCode(challengeId: string, previousHash?: string) {
  let code: string;
  let codeHash: string;
  do {
    code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    codeHash = digest(challengeId, code);
  } while (codeHash === previousHash);
  const now = Date.now();
  return {
    code,
    data: {
      codeHash, attempts: 0,
      expiresAt: new Date(now + CODE_DURATION_MS), resendAfter: new Date(now + RESEND_DELAY_MS),
    },
  };
}

function verificationSender() {
  const sender = emailSender(process.env.SIGNUP_EMAIL_FROM || process.env.PASSWORD_RESET_FROM);
  if (!sender) throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Verification email is currently unavailable. Try again later.');
  return sender;
}

const waitForResend = () => new AppError(429, 'RATE_LIMITED', 'Wait one minute before requesting another verification code.');
const invalidCode = () => badRequest('This code is invalid, expired or used. Check the code or request a new one.');

async function deliverCode(sender: ReturnType<typeof verificationSender>, email: string, challengeId: string, issued: ReturnType<typeof issueCode>) {
  try {
    await sendTransactionalEmail(sender, email, 'Your Roomora verification code',
      `Your Roomora verification code is ${issued.code}. It expires in 10 minutes.\n\nIf you did not request this code, you can ignore this email.`);
  } catch {
    await prisma.signupVerification.updateMany({
      where: { challengeId, codeHash: issued.data.codeHash }, data: { resendAfter: new Date() },
    }).catch(() => undefined);
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'We could not send your verification code. Try again.');
  }
  return { challengeId, email, resendAfter: issued.data.resendAfter };
}

export async function beginSignup(profile: SignupProfile) {
  const sender = verificationSender();
  const mailbox = gmailMailbox(profile.email);
  const challengeId = randomBytes(24).toString('base64url');
  const issued = issueCode(challengeId);
  const data = { phone: null, googleId: null, passwordHash: null, ...profile, challengeId, ...issued.data };
  const previous = await prisma.signupVerification.findUnique({ where: { mailbox }, select: { challengeId: true } });

  if (previous) {
    const updated = await prisma.signupVerification.updateMany({
      where: { mailbox, challengeId: previous.challengeId, resendAfter: { lte: new Date() } }, data,
    });
    if (!updated.count) throw waitForResend();
  } else {
    try {
      await prisma.signupVerification.create({ data: { mailbox, ...data } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw waitForResend();
      throw error;
    }
  }

  return deliverCode(sender, profile.email, challengeId, issued);
}

export async function resendSignup(challengeId: string) {
  const sender = verificationSender();
  const challenge = await prisma.signupVerification.findUnique({ where: { challengeId } });
  const now = new Date();
  if (!challenge || challenge.expiresAt <= now) throw badRequest('This verification request expired. Start sign-up again for a new code.');
  const issued = issueCode(challengeId, challenge.codeHash);
  const updated = await prisma.signupVerification.updateMany({
    where: { challengeId, codeHash: challenge.codeHash, resendAfter: { lte: now }, expiresAt: { gt: now } }, data: issued.data,
  });
  if (!updated.count) throw waitForResend();
  return deliverCode(sender, challenge.email, challengeId, issued);
}

export async function verifySignup(challengeId: string, code: string) {
  const challenge = await prisma.signupVerification.findUnique({ where: { challengeId } });
  if (!challenge || challenge.expiresAt <= new Date()) throw invalidCode();
  const usable = { challengeId, codeHash: challenge.codeHash, expiresAt: { gt: new Date() }, attempts: { lt: MAX_ATTEMPTS } };
  if (!timingSafeEqual(Buffer.from(digest(challengeId, code), 'hex'), Buffer.from(challenge.codeHash, 'hex'))) {
    await prisma.signupVerification.updateMany({ where: usable, data: { attempts: { increment: 1 } } });
    throw invalidCode();
  }
  const { email, googleId, phone, passwordHash, fullName, role } = challenge;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const claimed = await tx.signupVerification.deleteMany({ where: usable });
      if (!claimed.count) throw invalidCode();
      const existing = await findSignupAccount(tx, email, googleId);
      if (existing) return { existing } as const;
      const user = await tx.user.create({ data: { email, googleId, phone, passwordHash, fullName, role } });
      return { user } as const;
    });
    if (result.existing) throw existingAccount(result.existing.role);
    return result.user;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2034') throw conflict('Verification changed while you were submitting. Try the latest code again.');
      if (error.code === 'P2002') {
        const existing = await findSignupAccount(prisma, email, googleId);
        if (existing) {
          await prisma.signupVerification.deleteMany({ where: usable });
          throw existingAccount(existing.role);
        }
      }
    }
    throw error;
  }
}
