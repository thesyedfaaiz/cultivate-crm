import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { env } from '../../config/env.js';
import type { AuthTokens, TokenPayload } from '../../shared/domain/types.js';
import { AppError } from '../../shared/errors/AppError.js';

export function createAuthTokens(userId: string): AuthTokens & { sessionId: string } {
  const sessionId = randomUUID();

  const accessToken = jwt.sign(
    { sub: userId, sid: sessionId, typ: 'access' } satisfies TokenPayload,
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] },
  );

  const refreshToken = jwt.sign(
    { sub: userId, sid: sessionId, typ: 'refresh' } satisfies TokenPayload,
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'] },
  );

  return { accessToken, refreshToken, sessionId };
}

export function verifyAccessToken(token: string): TokenPayload {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as TokenPayload;
    if (payload.typ !== 'access') {
      throw AppError.unauthorized('Invalid access token');
    }
    return payload;
  } catch {
    throw AppError.unauthorized('Invalid or expired access token');
  }
}

export function verifyRefreshToken(token: string): TokenPayload {
  try {
    const payload = jwt.verify(token, env.JWT_REFRESH_SECRET) as TokenPayload;
    if (payload.typ !== 'refresh') {
      throw AppError.unauthorized('Invalid refresh token');
    }
    return payload;
  } catch {
    throw AppError.unauthorized('Invalid or expired refresh token');
  }
}

export function hashToken(token: string) {
  return Buffer.from(token).toString('base64url');
}
