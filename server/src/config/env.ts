import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

loadEnv();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
  /** Public base URL for API links in email (stage photo full-resolution). */
  API_PUBLIC_URL: z.string().url().default('http://localhost:5000'),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((value) => value === 'true'),
  APP_NAME: z.string().default('Cultivate CRM'),
  SUPPORT_EMAIL: z.string().email().default('support@cultivate.local'),
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z
    .string()
    .optional()
    .default('')
    .transform((value) => value.trim()),
  SMTP_PASS: z
    .string()
    .optional()
    .default('')
    .transform((value) => value.replace(/\s+/g, '')),
  SMTP_FROM: z
    .string()
    .optional()
    .default('')
    .transform((value) => value.trim()),
  /** Human inbox for Reply. Change later without touching From (Resend). */
  SMTP_REPLY_TO: z
    .string()
    .optional()
    .default('')
    .transform((value) => value.trim()),
  /** Addresses are geocoded server-side on write; 'none' disables lookups. */
  GEOCODER_PROVIDER: z.enum(['none', 'nominatim']).default('nominatim'),
  GEOCODER_USER_AGENT: z.string().default('CultivateCRM/1.0 (support@cultivate.local)'),
  GEOCODER_TIMEOUT_MS: z.coerce.number().int().positive().default(4000),
  /** 0 disables the worker. Default: every 6 hours. */
  PAYMENT_REMINDER_INTERVAL_MS: z.coerce.number().int().min(0).default(6 * 60 * 60 * 1000),
  /** Do not re-remind the same client/contract within this many days. */
  PAYMENT_REMINDER_COOLDOWN_DAYS: z.coerce.number().int().positive().default(7),
  /** When contract has no endDate, due = startDate + these days. */
  PAYMENT_REMINDER_DAYS_AFTER_START: z.coerce.number().int().positive().default(30),
  /** 0 disables the warranty renewal worker. Default: every 12 hours. */
  WARRANTY_REMINDER_INTERVAL_MS: z.coerce.number().int().min(0).default(12 * 60 * 60 * 1000),
  /** Remind when warranty end date is on or before today + this many days. */
  WARRANTY_REMINDER_DAYS_AHEAD: z.coerce.number().int().min(0).default(30),
  /** Do not re-remind the same project within this many days. */
  WARRANTY_REMINDER_COOLDOWN_DAYS: z.coerce.number().int().positive().default(30),
  /** GoHighLevel Private Integration token (pit-…). Empty = SMS stays log-only. */
  GHL_API_KEY: z
    .string()
    .optional()
    .default('')
    .transform((value) => value.trim()),
  /** GHL sub-account / location id (from the app URL). */
  GHL_LOCATION_ID: z
    .string()
    .optional()
    .default('')
    .transform((value) => value.trim()),
  /** E.164 From number that owns SMS in that location, e.g. +19492094064. */
  GHL_SMS_FROM: z
    .string()
    .optional()
    .default('')
    .transform((value) => value.trim()),
  /** Empty keeps the API up and turns recipe suggestions off. */
  OPENAI_API_KEY: z
    .string()
    .optional()
    .default('')
    .transform((value) => value.trim()),
  OPENAI_MODEL: z
    .string()
    .optional()
    .default('gpt-4.1-mini')
    .transform((value) => value.trim() || 'gpt-4.1-mini'),
  OPENAI_TIMEOUT_MS: z.coerce.number().int().positive().default(20_000),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`Invalid environment configuration:\n${details}`);
}

export const env = parsed.data;
export type Env = typeof env;
