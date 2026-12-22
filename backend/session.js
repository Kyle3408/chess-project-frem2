import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const sessionSecret = Buffer.from(
  process.env.SESSION_SECRET || randomBytes(32).toString('hex')
);
const sessionDurationMs = 12 * 60 * 60 * 1000;

export const createSessionToken = (userId) => {
  const payload = Buffer.from(JSON.stringify({
    userId: String(userId),
    expiresAt: Date.now() + sessionDurationMs,
  })).toString('base64url');
  const signature = createHmac('sha256', sessionSecret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
};

export const verifySessionToken = (token) => {
  if (typeof token !== 'string') return null;
  const [payload, signature, ...extra] = token.split('.');
  if (!payload || !signature || extra.length > 0) return null;

  try {
    const expected = createHmac('sha256', sessionSecret).update(payload).digest();
    const provided = Buffer.from(signature, 'base64url');
    if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
      return null;
    }

    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      typeof session.userId !== 'string' ||
      typeof session.expiresAt !== 'number' ||
      session.expiresAt <= Date.now()
    ) {
      return null;
    }
    return session.userId;
  } catch {
    return null;
  }
};
