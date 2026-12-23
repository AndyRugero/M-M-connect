import { describe, expect, it } from 'vitest';
import type { ShiftItem } from '../../types/mmTypes';
import { buildMonthGrid, formatMonthTitle, groupShiftsByDate, pickInitialMonth } from './calendarUtils';

describe('M&M Calendar utilities', () => {
  it('builds a Monday-first month grid with leading and trailing dates', () => {
    // December 2026 starts on Tuesday (offset 1 from Monday) and has 31 days -> 35 cells
    const grid = buildMonthGrid(2026, 11, '2026-12-23');
    expect(grid).toHaveLength(35);
    expect(grid[0]).toMatchObject({ isoDate: '2026-11-30', dayNumber: 30, inCurrentMonth: false });
    expect(grid[1]).toMatchObject({ isoDate: '2026-12-01', dayNumber: 1, inCurrentMonth: true });
    expect(grid.find((c) => c.isoDate === '2026-12-23')?.isToday).toBe(true);
    expect(grid[31]).toMatchObject({ isoDate: '2026-12-31', dayNumber: 31, inCurrentMonth: true });
    expect(grid[34]).toMatchObject({ isoDate: '2027-01-03', dayNumber: 3, inCurrentMonth: false });
  });

  it('uses Austrian German Jänner for January', () => {
    expect(formatMonthTitle(2027, 0, 'de')).toBe('Jänner 2027');
    expect(formatMonthTitle(2027, 0, 'en')).toBe('January 2027');
  });

  it('groups shifts by date sorted by start time and selects initial month smartly', () => {
    const mockShifts: ShiftItem[] = [
      {
        id: 'b',
        date: '2026-12-23',
        startTime: '18:00',
        endTimeApprox: '23:00',
        client: 'Late Event',
        location: 'Wien',
        mapsUrl: '',
        contactPerson: 'Miriam',
        contactPhone: '',
        dressCode: '',
        department: 'Service',
        assignedStaffIds: [],
        updatedAt: '',
      },
      {
        id: 'a',
        date: '2026-12-23',
        startTime: '14:30',
        endTimeApprox: '17:30',
        client: 'Early Setup',
        location: 'Wien',
        mapsUrl: '',
        contactPerson: 'Miriam',
        contactPhone: '',
        dressCode: '',
        department: 'Logistik',
        assignedStaffIds: [],
        updatedAt: '',
      },
    ];

    const grouped = groupShiftsByDate(mockShifts);
    expect(grouped['2026-12-23'].map((s) => s.id)).toEqual(['a', 'b']);
    expect(pickInitialMonth(mockShifts, '2026-12-23')).toEqual({ year: 2026, month: 11 });
    expect(pickInitialMonth(mockShifts, '2026-11-10')).toEqual({ year: 2026, month: 11 });
  });
});
