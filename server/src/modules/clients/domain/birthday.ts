import { AppError } from '../../../shared/errors/AppError.js';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Store date-only birthdays at UTC noon to keep calendar day stable. */
export function parseBirthdayInput(value: string): Date {
  const match = ISO_DATE.exec(value);
  if (!match) {
    throw AppError.badRequest('Birthday must be YYYY-MM-DD.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw AppError.badRequest('Birthday is not a valid calendar date.');
  }
  return date;
}

export function serializeBirthday(value?: Date | null): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function monthDayInTimeZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  return { month, day };
}

export function calendarDayKeyInTimeZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  return `${year}-${month}-${day}`;
}

export function birthdayMatchesToday(birthday: Date, now: Date, timeZone: string) {
  const today = monthDayInTimeZone(now, timeZone);
  const bd = monthDayInTimeZone(birthday, timeZone);
  return today.month === bd.month && today.day === bd.day;
}