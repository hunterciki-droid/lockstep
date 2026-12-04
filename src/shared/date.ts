// UTC-date helpers. The daily puzzle is keyed by UTC date; in WIB a new
// puzzle drops at 07:00.
import { EPOCH_DATE_KEY } from './engine/constants.ts';

export function utcDateKey(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateKey(key: string): Date {
  const parts = key.split('-').map(Number);
  return new Date(Date.UTC(parts[0] ?? 1970, (parts[1] ?? 1) - 1, parts[2] ?? 1));
}

export function daysBetween(aKey: string, bKey: string): number {
  return Math.round((parseDateKey(bKey).getTime() - parseDateKey(aKey).getTime()) / 86400000);
}

export function addDays(key: string, n: number): string {
  return utcDateKey(new Date(parseDateKey(key).getTime() + n * 86400000));
}

export function puzzleNoFor(dateKey: string): number {
  return daysBetween(EPOCH_DATE_KEY, dateKey) + 1;
}

export function dowFor(dateKey: string): number {
  return parseDateKey(dateKey).getUTCDay();
}

/** Next 00:00 UTC after nowMs. */
export function nextResetAtMs(nowMs: number): number {
  const d = new Date(nowMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

export function formatTimeMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;
