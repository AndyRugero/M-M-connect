import { describe, expect, it } from 'vitest';
import { buildKwWeek, getIsoWeek, getIsoWeeksInYear, listKwWeeksForYear } from './kwUtils';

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
});
