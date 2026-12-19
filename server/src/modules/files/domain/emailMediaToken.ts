import jwt from 'jsonwebtoken';
import { env } from '../../../config/env.js';
import { AppError } from '../../../shared/errors/AppError.js';

export const EMAIL_MEDIA_TOKEN_TTL = '30d';

type EmailMediaPayload = {
  typ: 'email_media';
  fileId: string;
  org: string;
};

export function signEmailMediaToken(organizationId: string, fileId: string) {
  return jwt.sign(
    { typ: 'email_media', fileId, org: organizationId } satisfies EmailMediaPayload,
    env.JWT_ACCESS_SECRET,
    { expiresIn: EMAIL_MEDIA_TOKEN_TTL },
  );
}

export function verifyEmailMediaToken(token: string, expectedFileId: string) {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as EmailMediaPayload;
    if (payload.typ !== 'email_media' || payload.fileId !== expectedFileId) {
      throw AppError.unauthorized('Invalid media link');
    }
    return { organizationId: payload.org, fileId: payload.fileId };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw AppError.unauthorized('Invalid or expired media link');
  }
}

export function publicEmailMediaUrl(organizationId: string, fileId: string, token: string) {
  const base = env.API_PUBLIC_URL.replace(/\/$/, '');
  const encoded = encodeURIComponent(token);
  return `${base}/api/public/email-media/${fileId}?token=${encoded}`;
}