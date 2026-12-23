import type { AppLanguage } from '@mm/shared';
import type { ShiftItem } from '../../types/mmTypes';

export interface CalendarDayCell {
  isoDate: string; // YYYY-MM-DD
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

export function toIsoDate(year: number, monthIndex: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Builds a Monday-first calendar grid (35 or 42 cells) for the given year & 0-indexed month.
 */
export function buildMonthGrid(year: number, monthIndex: number, todayIso = getTodayIso()): CalendarDayCell[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();

  // Convert JS Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const totalCells = startOffset + daysInMonth <= 35 ? 35 : 42;

  const prevYear = monthIndex === 0 ? year - 1 : year;
  const prevMonth = monthIndex === 0 ? 11 : monthIndex - 1;
  const nextYear = monthIndex === 11 ? year + 1 : year;
  const nextMonth = monthIndex === 11 ? 0 : monthIndex + 1;

  const cells: CalendarDayCell[] = [];

  for (let i = 0; i < totalCells; i += 1) {
    const dayOfWeek = i % 7; // 0=Mon .. 6=Sun
    const isWeekend = dayOfWeek >= 5;

    if (i < startOffset) {
      const dayNumber = prevMonthDays - startOffset + i + 1;
      const isoDate = toIsoDate(prevYear, prevMonth, dayNumber);
      cells.push({
        isoDate,
        dayNumber,
        inCurrentMonth: false,
        isToday: isoDate === todayIso,
        isWeekend,
      });
    } else if (i < startOffset + daysInMonth) {
      const dayNumber = i - startOffset + 1;
      const isoDate = toIsoDate(year, monthIndex, dayNumber);
      cells.push({
        isoDate,
        dayNumber,
        inCurrentMonth: true,
        isToday: isoDate === todayIso,
        isWeekend,
      });
    } else {
      const dayNumber = i - (startOffset + daysInMonth) + 1;
      const isoDate = toIsoDate(nextYear, nextMonth, dayNumber);
      cells.push({
        isoDate,
        dayNumber,
        inCurrentMonth: false,
        isToday: isoDate === todayIso,
        isWeekend,
      });
    }
  }

  return cells;
}

/**
 * Formats month & year label in Austrian German ("Jänner" instead of "Januar") or English.
 */
export function formatMonthTitle(year: number, monthIndex: number, lang: AppLanguage): string {
  const date = new Date(Date.UTC(year, monthIndex, 15));
  const raw = new Intl.DateTimeFormat(lang === 'de' ? 'de-AT' : 'en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);

  return lang === 'de' ? raw.replace(/\bJanuar\b/g, 'Jänner') : raw;
}

export function getWeekdayLabels(lang: AppLanguage): string[] {
  return lang === 'de'
    ? ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
}

export function groupShiftsByDate(shifts: ShiftItem[]): Record<string, ShiftItem[]> {
  const map: Record<string, ShiftItem[]> = {};
  for (const shift of shifts) {
    const key = shift.date.slice(0, 10);
    if (!map[key]) map[key] = [];
    map[key].push(shift);
  }
  for (const list of Object.values(map)) {
    list.sort((a, b) => a.startTime.localeCompare(b.startTime));
  }
  return map;
}

export function pickInitialMonth(shifts: ShiftItem[], todayIso = getTodayIso()): { year: number; month: number } {
  const [todayYear, todayMonth] = todayIso.split('-').map(Number);
  const currentPrefix = `${String(todayYear).padStart(4, '0')}-${String(todayMonth).padStart(2, '0')}`;

  if (shifts.some((s) => s.date.startsWith(currentPrefix))) {
    return { year: todayYear, month: todayMonth - 1 };
  }

  const upcoming = [...shifts]
    .sort((a, b) => a.date.localeCompare(b.date))
    .find((s) => s.date >= todayIso);

  const fallback = upcoming ?? [...shifts].sort((a, b) => a.date.localeCompare(b.date))[0];
  if (fallback) {
    const [y, m] = fallback.date.split('-').map(Number);
    if (!Number.isNaN(y) && !Number.isNaN(m)) {
      return { year: y, month: m - 1 };
    }
  }

  return { year: todayYear, month: todayMonth - 1 };
}
