/**
 * ISO-8601 Kalenderwoche (KW 01 – KW 52/53) helpers for Austrian / German scheduling.
 * Weeks always run Monday (day 0) through Sunday (day 6).
 */

export interface KwWeekInfo {
  year: number;
  kw: number;
  /** e.g. "KW 01" */
  label: string;
  /** ISO YYYY-MM-DD for Monday */
  startIso: string;
  /** ISO YYYY-MM-DD for Sunday */
  endIso: string;
  /** 7 ISO YYYY-MM-DD strings [Mon..Sun] */
  dates: string[];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toIsoDateLocal(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Get ISO week year and week number (1..53) for a given Date. */
export function getIsoWeek(date: Date): { year: number; kw: number } {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7; // Mon=1 .. Sun=7
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum); // Nearest Thursday decides ISO year
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const kw = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { year: utc.getUTCFullYear(), kw };
}

/** Get ISO week year, week number, and formatted label ("KW 01") from an ISO YYYY-MM-DD string. */
export function getIsoWeekFromIso(isoDate: string): { year: number; kw: number; label: string } {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) {
    const fallback = getIsoWeek(new Date());
    return { ...fallback, label: `KW ${pad2(fallback.kw)}` };
  }
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const kw = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { year: utc.getUTCFullYear(), kw, label: `KW ${pad2(kw)}` };
}

/** Group a Monday-first flat calendar grid (35 or 42 cells) into week rows tagged with ISO KW. */
export function groupCellsIntoKwRows<T extends { isoDate: string }>(
  cells: T[]
): Array<{ year: number; kw: number; label: string; days: T[] }> {
  const rows: Array<{ year: number; kw: number; label: string; days: T[] }> = [];
  for (let i = 0; i < cells.length; i += 7) {
    const days = cells.slice(i, i + 7);
    if (days.length === 0) continue;
    // Thursday (index 3) defines the canonical ISO-8601 week for a Monday-Sunday row
    const anchor = days[3] ?? days[0];
    const info = getIsoWeekFromIso(anchor.isoDate);
    rows.push({ ...info, days });
  }
  return rows;
}

/** Number of ISO weeks in a given ISO week year (52 or 53). */
export function getIsoWeeksInYear(year: number): number {
  const dec28 = new Date(Date.UTC(year, 11, 28));
  return getIsoWeek(new Date(dec28.getUTCFullYear(), dec28.getUTCMonth(), dec28.getUTCDate())).kw;
}

/** Build exact Mon..Sun dates for a given ISO week year and KW number (1..53). */
export function buildKwWeek(year: number, kw: number): KwWeekInfo {
  // Jan 4 is always in ISO week 1
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7; // Mon=1..Sun=7
  const week1Monday = new Date(jan4.getTime());
  week1Monday.setUTCDate(jan4.getUTCDate() - (jan4Day - 1));

  const monday = new Date(week1Monday.getTime());
  monday.setUTCDate(week1Monday.getUTCDate() + (kw - 1) * 7);

  const dates: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(monday.getTime());
    d.setUTCDate(monday.getUTCDate() + i);
    dates.push(
      `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
    );
  }

  return {
    year,
    kw,
    label: `KW ${pad2(kw)}`,
    startIso: dates[0],
    endIso: dates[6],
    dates,
  };
}

/** Generate all ISO weeks (KW 01 .. KW 52/53) for a given year. */
export function listKwWeeksForYear(year: number): KwWeekInfo[] {
  const total = getIsoWeeksInYear(year);
  return Array.from({ length: total }, (_, idx) => buildKwWeek(year, idx + 1));
}

/** Format compact DD.MM. date range for KW pill (e.g. "04.01 – 10.01"). */
export function formatKwRangeCompact(startIso: string, endIso: string): string {
  const [, sm, sd] = startIso.split('-');
  const [, em, ed] = endIso.split('-');
  return `${sd}.${sm}. – ${ed}.${em}.`;
}
