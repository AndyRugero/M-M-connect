export const COMPANY_TIMEZONE = 'Europe/Vienna';

/**
 * Calculates net worked minutes from HH:mm start/end times minus break minutes.
 * Handles overnight catering shifts (e.g. 17:00 -> 02:30).
 */
export function calculateNetMinutes(startHHMM: string, endHHMM: string, breakMinutes = 0): number {
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;

  let startTotal = sh * 60 + sm;
  let endTotal = eh * 60 + em;
  if (endTotal <= startTotal) {
    endTotal += 24 * 60; // overnight catering shift
  }
  const net = endTotal - startTotal - Math.max(0, breakMinutes);
  return Math.max(0, net);
}

/** Formats minutes into a compact hours string like "7.5 h" or "7h 30m". */
export function formatWorkedHours(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function minutesToDecimalHours(minutes: number): number {
  return Math.round((Math.max(0, minutes) / 60) * 100) / 100;
}

/**
 * Formats YYYY-MM-DD in Austrian German (de-AT, always "Jän." instead of "Jan.")
 * or English (en-GB).
 */
export function formatShortDate(isoDate: string, lang: 'de' | 'en' = 'de'): string {
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  const formatted = new Intl.DateTimeFormat(lang === 'de' ? 'de-AT' : 'en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: COMPANY_TIMEZONE,
  }).format(d);

  if (lang === 'de') {
    return formatted.replace(/\bJanuar\b/g, 'Jänner').replace(/\bJan\.?(?=\s|$)/g, 'Jän.');
  }
  return formatted;
}
