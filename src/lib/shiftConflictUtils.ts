import type { ShiftItem } from '../types/mmTypes';

export interface ShiftOverlapConflict {
  workerId: string;
  date: string;
  proposedStart: string;
  proposedEnd: string;
  existingShift: ShiftItem;
}

/** Convert "HH:MM" into minutes since midnight (0..1439). */
export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.trim().split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return Math.max(0, Math.min(23, h)) * 60 + Math.max(0, Math.min(59, m));
}

/**
 * Convert an ISO date + start/end HH:MM into absolute UTC minute bounds [startAbs, endAbs).
 * Supports overnight shifts where end <= start (e.g. 10:00–00:00 or 22:00–04:00 -> extends into next day).
 */
export function getShiftIntervalMinutes(
  isoDate: string,
  startTime: string,
  endTimeApprox: string
): { start: number; end: number } {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const dayStartMinutes = Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 60000);
  const s = timeToMinutes(startTime);
  let e = timeToMinutes(endTimeApprox);
  if (e <= s) {
    // Overnight or ends at midnight (00:00)
    e += 1440;
  }
  return {
    start: dayStartMinutes + s,
    end: dayStartMinutes + e,
  };
}

/**
 * Returns true if two shifts strictly overlap in time.
 * Adjacent back-to-back shifts (e.g. 06:00–14:00 and 14:00–22:00) do NOT overlap and are allowed.
 */
export function doIntervalsOverlap(
  a: { date: string; startTime: string; endTimeApprox: string },
  b: { date: string; startTime: string; endTimeApprox: string }
): boolean {
  const ia = getShiftIntervalMinutes(a.date, a.startTime, a.endTimeApprox);
  const ib = getShiftIntervalMinutes(b.date, b.startTime, b.endTimeApprox);
  return ia.start < ib.end && ib.start < ia.end;
}

/**
 * Find any existing shift that overlaps in time for a specific worker on a proposed slot.
 * Same-day shifts with DIFFERENT non-overlapping hours (e.g. 06:00–14:00 at DO&CO and 16:00–23:00 at Rainer Hotel)
 * return null (allowed).
 */
export function findWorkerOverlap(
  workerId: string,
  proposed: { date: string; startTime: string; endTimeApprox: string },
  existingShifts: ShiftItem[],
  ignoreShiftId?: string
): ShiftItem | null {
  for (const s of existingShifts) {
    if (ignoreShiftId && s.id === ignoreShiftId) continue;
    if (!s.assignedStaffIds.includes(workerId)) continue;
    if (doIntervalsOverlap(proposed, s)) {
      return s;
    }
  }
  return null;
}

/**
 * Validate a batch of proposed (workerId, date, startTime, endTimeApprox) assignments against
 * existing shifts AND against each other (so the same batch cannot double-book a worker either).
 */
export function findBatchShiftConflicts(
  proposals: Array<{
    workerId: string;
    date: string;
    startTime: string;
    endTimeApprox: string;
  }>,
  existingShifts: ShiftItem[],
  ignoreShiftId?: string
): ShiftOverlapConflict[] {
  const conflicts: ShiftOverlapConflict[] = [];

  for (const p of proposals) {
    const hit = findWorkerOverlap(p.workerId, p, existingShifts, ignoreShiftId);
    if (hit) {
      conflicts.push({
        workerId: p.workerId,
        date: p.date,
        proposedStart: p.startTime,
        proposedEnd: p.endTimeApprox,
        existingShift: hit,
      });
    }
  }

  return conflicts;
}

/**
 * Scan all existing shifts and return a Set of `${shiftId}|${workerId}` keys that currently overlap
 * another shift for the same worker (used to highlight any pre-existing conflicts in the Einteilung table).
 */
export function findExistingOverlapKeys(shifts: ShiftItem[]): Map<string, ShiftItem> {
  const conflictMap = new Map<string, ShiftItem>();
  for (let i = 0; i < shifts.length; i += 1) {
    const a = shifts[i];
    for (let j = i + 1; j < shifts.length; j += 1) {
      const b = shifts[j];
      if (!doIntervalsOverlap(a, b)) continue;
      for (const uid of a.assignedStaffIds) {
        if (b.assignedStaffIds.includes(uid)) {
          conflictMap.set(`${a.id}|${uid}`, b);
          conflictMap.set(`${b.id}|${uid}`, a);
        }
      }
    }
  }
  return conflictMap;
}

/** Classify a shift's time of day for clean visual separation. */
export function getShiftTimeOfDay(startTime: string): 'morning' | 'midday' | 'evening' | 'night' {
  const mins = timeToMinutes(startTime);
  if (mins >= 300 && mins < 690) return 'morning'; // 05:00–11:29
  if (mins >= 690 && mins < 960) return 'midday'; // 11:30–15:59
  if (mins >= 960 && mins < 1320) return 'evening'; // 16:00–21:59
  return 'night'; // 22:00–04:59
}

export interface TimeSlotPreset {
  startTime: string;
  endTimeApprox: string;
}

/** Clean 1-click 24h time presets for fast morning/day/evening scheduling. */
export const SHIFT_TIME_PRESETS: ReadonlyArray<TimeSlotPreset> = [
  { startTime: '06:00', endTimeApprox: '14:00' },
  { startTime: '06:00', endTimeApprox: '16:00' },
  { startTime: '11:00', endTimeApprox: '17:00' },
  { startTime: '17:00', endTimeApprox: '22:00' },
  { startTime: '18:00', endTimeApprox: '00:00' },
];

const EVENING_FIRST_CANDIDATES: ReadonlyArray<TimeSlotPreset> = [
  { startTime: '17:00', endTimeApprox: '22:00' },
  { startTime: '18:00', endTimeApprox: '23:00' },
  { startTime: '18:00', endTimeApprox: '00:00' },
  { startTime: '19:00', endTimeApprox: '23:30' },
  { startTime: '16:00', endTimeApprox: '21:00' },
  { startTime: '14:00', endTimeApprox: '20:00' },
  { startTime: '20:00', endTimeApprox: '00:00' },
  { startTime: '22:00', endTimeApprox: '02:00' },
  { startTime: '06:00', endTimeApprox: '14:00' },
  { startTime: '06:00', endTimeApprox: '12:00' },
];

const DAYTIME_FIRST_CANDIDATES: ReadonlyArray<TimeSlotPreset> = [
  { startTime: '06:00', endTimeApprox: '14:00' },
  { startTime: '06:00', endTimeApprox: '16:00' },
  { startTime: '08:00', endTimeApprox: '14:00' },
  { startTime: '10:00', endTimeApprox: '16:00' },
  { startTime: '11:00', endTimeApprox: '16:00' },
  { startTime: '12:00', endTimeApprox: '17:00' },
  { startTime: '18:00', endTimeApprox: '00:00' },
  { startTime: '22:00', endTimeApprox: '02:00' },
];

/**
 * Pick a clean, non-overlapping 2nd shift time slot on the given date(s) for the chosen worker(s).
 * - If a morning/day shift already exists (e.g. 06:00–16:00), suggests evening hours (17:00–22:00).
 * - If only an evening shift exists (e.g. 17:00–21:00), suggests daytime hours (06:00–14:00).
 * - If the day is completely free, returns fallbackStart / fallbackEnd (06:00–16:00).
 */
export function suggestNextShiftSlot(
  dates: string[],
  staffIds: string[],
  existingShifts: ShiftItem[],
  fallbackStart = '06:00',
  fallbackEnd = '16:00'
): TimeSlotPreset {
  if (dates.length === 0) {
    return { startTime: fallbackStart, endTimeApprox: fallbackEnd };
  }

  const dateSet = new Set(dates);
  const relevantShifts = existingShifts.filter((s) => {
    if (!dateSet.has(s.date)) return false;
    if (staffIds.length === 0) return true;
    return s.assignedStaffIds.some((id) => staffIds.includes(id));
  });

  if (relevantShifts.length === 0) {
    return { startTime: fallbackStart, endTimeApprox: fallbackEnd };
  }

  const hasDaytimeShift = relevantShifts.some((s) => timeToMinutes(s.startTime) < 15 * 60);
  const candidates = hasDaytimeShift ? EVENING_FIRST_CANDIDATES : DAYTIME_FIRST_CANDIDATES;

  for (const cand of candidates) {
    const overlapsAny = dates.some((date) =>
      relevantShifts.some((s) =>
        doIntervalsOverlap(
          { date, startTime: cand.startTime, endTimeApprox: cand.endTimeApprox },
          s
        )
      )
    );
    if (!overlapsAny) {
      return cand;
    }
  }

  return { startTime: '17:00', endTimeApprox: '22:00' };
}
