/**
 * Shared connection guard for the wipe and company seed commands.
 * Never prints the database URI.
 */
import { config as loadEnv } from 'dotenv';
import dns from 'node:dns';
import mongoose from 'mongoose';
import path from 'node:path';

export const LOCAL_DB = 'cultivate-crm-local';
export const PROD_DB = 'cultivate-crm-prod';

export function seedEnvFile() {
  return process.argv.find((arg) => arg === '.env' || arg.startsWith('.env.')) ?? '.env';
}

export function loadSeedEnv() {
  const envFile = seedEnvFile();
  loadEnv({ path: path.resolve(process.cwd(), envFile), override: true });
  return envFile;
}

export function confirmProd() {
  return process.argv.includes('--confirm-prod');
}

export function readFlag(name: string) {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) throw new Error(`${name} needs a value`);
  return value;
}

export function safeMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/\/\/[^@\s/]+@/g, '//[user]@');
}

export function databaseName(uri: string) {
  return uri.split('/').pop()?.split('?')[0] ?? '';
}

export function assertDatabase(name: string, envFile: string, action: 'wipe' | 'seed') {
  const verb = action === 'wipe' ? 'wipe' : 'write';
  if (name === LOCAL_DB) {
    if (envFile !== '.env') throw new Error('The local database only runs with .env.');
    return;
  }
  if (name === PROD_DB && confirmProd() && envFile === '.env.prod') return;
  if (name === PROD_DB) {
    throw new Error(`Refusing to ${verb} production. Pass .env.prod and --confirm-prod together.`);
  }
  throw new Error(`Refusing to ${verb} database "${name || '(unknown)'}".`);
}

export async function connectDatabase(uri: string) {
  const options = { serverSelectionTimeoutMS: 20000 };
  for (let attempt = 1; attempt <= 8; attempt += 1) {
    try {
      await mongoose.connect(uri, options);
      return;
    } catch (error) {
      await mongoose.disconnect().catch(() => undefined);
      const message = error instanceof Error ? error.message : String(error);
      if (/querySrv|ECONNREFUSED/i.test(message)) dns.setServers(['8.8.8.8', '1.1.1.1']);
      if (attempt === 8) throw error;
      const reason = /tlsv1 alert|SSL/i.test(message) ? 'tls' : 'network';
      console.log(`Retrying the database connection (${reason}, attempt ${attempt}).`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
}
