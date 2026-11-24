import { AppError } from '../errors/AppError.js';
import type { AuthenticatedRequest } from './requestContext.js';

export function readRawUpload(req: AuthenticatedRequest) {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw AppError.badRequest('Choose a file');
  }
  const type = req.header('content-type')?.split(';')[0]?.trim() || '';
  const rawName = req.header('x-original-name') || 'file';
  let name = rawName;
  try {
    name = decodeURIComponent(rawName);
  } catch {
    name = rawName;
  }
  return { buffer: req.body as Buffer, type, name };
}
