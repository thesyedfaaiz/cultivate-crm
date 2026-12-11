import type { IncomingMessage } from 'node:http';
import { AppError } from '../errors/AppError.js';
import type { AuthenticatedRequest } from './requestContext.js';

const UPLOAD_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/x-png',
  'image/webp',
  'application/pdf',
  'application/octet-stream',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

/** Accept the raw body so the byte sniffer can identify the file. */
export function isUploadBody(req: IncomingMessage) {
  const header = req.headers['content-type'];
  const raw = Array.isArray(header) ? header[0] ?? '' : header ?? '';
  const type = (raw.split(';')[0] ?? '').trim().toLowerCase();
  return type.length === 0 || UPLOAD_TYPES.has(type);
}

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
