import { COMPANY_TIMEZONE, type AppLanguage } from '@mm/shared';
import { toIsoDate } from '../Calendar/calendarUtils';

export interface ViennaWallClock {
  year: number;
  month: number; // 0-indexed (0..11)
  day: number;
  hour: number;
  minute: number;
  weekdayIndex: number; // 0=Mon .. 6=Sun
  isoDate: string;
}

export interface NextWeekPlanningWindow {
  todayIso: string;
  weekStartIso: string; // Monday of next week
  weekEndIso: string; // Sunday of next week
  weekDates: string[]; // 7 ISO dates (Mon..Sun of next week)
  deadlineIsoDate: string; // Thursday of the current week
  deadlineHour: number; // 14
  deadlineMinute: number; // 30
  isLocked: boolean; // true at or after Thursday 14:30 (through Sunday of the current week)
  minutesUntilDeadline: number; // 0 when locked
}

const WEEKDAY_MAP: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6,
};

/**
 * Extracts Europe/Vienna wall-clock components so the Thursday 14:30 cutoff
 * behaves consistently regardless of the browser's local timezone.
 */
export function getViennaWallClock(now: Date = new Date()): ViennaWallClock {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: COMPANY_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  }).formatToParts(now);

  const lookup = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';

  const year = Number(lookup('year'));
  const month = Number(lookup('month')) - 1;
  const day = Number(lookup('day'));
  const hour = Number(lookup('hour')) % 24;
  const minute = Number(lookup('minute'));
  const weekdayIndex = WEEKDAY_MAP[lookup('weekday')] ?? 0;

  return {
    year,
    month,
    day,
    hour,
    minute,
    weekdayIndex,
    isoDate: toIsoDate(year, month, day),
  };
}

function addUtcDays(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
}

/**
 * Computes the upcoming week (Monday..Sunday) and its Thursday 14:30 Vienna cutoff.
 * On Mon..Thu before 14:30 -> editable.
 * On Thu >= 14:30 through Sun -> locked (changes no longer allowed).
 */
export function getNextWeekPlanningWindow(now: Date = new Date()): NextWeekPlanningWindow {
  const clock = getViennaWallClock(now);
  const currentMonday = addUtcDays(clock.isoDate, -clock.weekdayIndex);
  const deadlineIsoDate = addUtcDays(currentMonday, 3); // Thursday of current week
  const weekStartIso = addUtcDays(currentMonday, 7); // Next Monday
  const weekDates = Array.from({ length: 7 }, (_, i) => addUtcDays(weekStartIso, i));
  const weekEndIso = weekDates[6];

  const deadlineHour = 14;
  const deadlineMinute = 30;
  const nowWeekMinutes = clock.weekdayIndex * 24 * 60 + clock.hour * 60 + clock.minute;
  const cutoffWeekMinutes = 3 * 24 * 60 + deadlineHour * 60 + deadlineMinute; // Thu 14:30

  const isLocked = nowWeekMinutes >= cutoffWeekMinutes;
  const minutesUntilDeadline = Math.max(0, cutoffWeekMinutes - nowWeekMinutes);

  return {
    todayIso: clock.isoDate,
    weekStartIso,
    weekEndIso,
    weekDates,
    deadlineIsoDate,
    deadlineHour,
    deadlineMinute,
    isLocked,
    minutesUntilDeadline,
  };
}

export function formatTimeRemaining(minutes: number, lang: AppLanguage): string {
  const safe = Math.max(0, Math.floor(minutes));
  const days = Math.floor(safe / (24 * 60));
  const hours = Math.floor((safe % (24 * 60)) / 60);
  const mins = safe % 60;

  if (lang === 'de') {
    const parts: string[] = [];
    if (days > 0) parts.push(`${days} ${days === 1 ? 'Tag' : 'Tage'}`);
    if (hours > 0) parts.push(`${hours} Std.`);
    if (days === 0) parts.push(`${mins} Min.`);
    return `Noch ${parts.join(' ')}`;
  }

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (days === 0) parts.push(`${mins}m`);
  return `${parts.join(' ')} left`;
}
