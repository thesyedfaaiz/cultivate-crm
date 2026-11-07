import type { Request } from 'express';
import { AppError } from '../errors/AppError.js';

export function paramId(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== 'string' || !value) {
    throw AppError.badRequest(`Missing route parameter: ${name}`);
  }
  return value;
}
