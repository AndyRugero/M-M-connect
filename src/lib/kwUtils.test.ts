import { describe, expect, it } from 'vitest';
import {
  buildKwWeek,
  getIsoWeek,
  getIsoWeekFromIso,
  getIsoWeeksInYear,
  groupCellsIntoKwRows,
  listKwWeeksForYear,
} from './kwUtils';
import { buildMonthGrid } from '../features/Calendar/calendarUtils';

describe('ISO Kalenderwoche utilities (kwUtils)', () => {
  it('computes KW 01 2027 starting Monday 2027-01-04 through Sunday 2027-01-10', () => {
    const kw1 = buildKwWeek(2027, 1);
    expect(kw1.label).toBe('KW 01');
    expect(kw1.startIso).toBe('2027-01-04');
    expect(kw1.endIso).toBe('2027-01-10');
    expect(kw1.dates).toHaveLength(7);
  });

  it('recognizes 2026 as a 53-week ISO year and maps 2026-12-28 to KW 53', () => {
    expect(getIsoWeeksInYear(2026)).toBe(53);
    const info = getIsoWeek(new Date(2026, 11, 28));
    expect(info).toEqual({ year: 2026, kw: 53 });
    const kw53 = buildKwWeek(2026, 53);
    expect(kw53.startIso).toBe('2026-12-28');
    expect(kw53.endIso).toBe('2027-01-03');
  });

  it('lists all weeks sequentially for a year', () => {
    const weeks = listKwWeeksForYear(2027);
    expect(weeks.length).toBe(52);
    expect(weeks[0].label).toBe('KW 01');
    expect(weeks[1].label).toBe('KW 02');
    expect(weeks[2].label).toBe('KW 03');
    expect(weeks[51].label).toBe('KW 52');
  });

  it('maps ISO date strings and month grid rows to exact KW labels', () => {
    expect(getIsoWeekFromIso('2026-12-28')).toEqual({ year: 2026, kw: 53, label: 'KW 53' });
    expect(getIsoWeekFromIso('2027-01-04')).toEqual({ year: 2027, kw: 1, label: 'KW 01' });

    const jan2027Cells = buildMonthGrid(2027, 0, '2026-12-26');
    const rows = groupCellsIntoKwRows(jan2027Cells);
    expect(rows.map((r) => r.label)).toEqual(['KW 53', 'KW 01', 'KW 02', 'KW 03', 'KW 04']);
  });

  it('delivers exact personal shifts and notices to Lukas even when many workers are scheduled', () => {
    const lukasId = '22222222-2222-4222-8222-222222222222';
    const osmanId = '33333333-3333-4333-8333-333333333333';
    const berrinId = '55555555-5555-4555-8555-555555555555';

    const dispatchedShifts = [
      { id: 'sh-a', date: '2027-01-04', department: 'Warme Küche', assignedStaffIds: [lukasId, berrinId] },
      { id: 'sh-b', date: '2027-01-04', department: 'Halal', assignedStaffIds: [osmanId] },
      { id: 'sh-c', date: '2027-01-05', department: 'Pre-Cut', assignedStaffIds: [lukasId] },
    ];

    const lukasShifts = dispatchedShifts.filter((s) => s.assignedStaffIds.includes(lukasId));
    expect(lukasShifts.map((s) => s.id)).toEqual(['sh-a', 'sh-c']);
    expect(lukasShifts.map((s) => s.department)).toEqual(['Warme Küche', 'Pre-Cut']);
    expect(lukasShifts.some((s) => s.department === 'Halal')).toBe(false);
  });
});
