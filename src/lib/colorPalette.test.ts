import { describe, expect, it } from 'vitest';
import {
  SHIFT_BOX_THEMES,
  SHIFT_THEME_ORDER,
  assignDistinctThemesForCell,
  assignDistinctThemesForRow,
  pickRandomShiftTheme,
} from './colorPalette';

describe('colorPalette (16-color random varied shift box themes)', () => {
  it('assigns varied colors across shifts instead of locking Warme Küche to one color', () => {
    const dates = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'];
    const themes = dates.map((date, idx) =>
      pickRandomShiftTheme({
        id: `sh-${idx}-${date}`,
        date,
        startTime: '06:00',
        endTimeApprox: '16:00',
        client: 'DO & CO · DMG (Dampfmühlgasse)',
        department: 'Warme Küche',
      })
    );

    const unique = new Set(themes);
    expect(unique.size).toBeGreaterThanOrEqual(3);
    for (const t of themes) {
      expect(SHIFT_BOX_THEMES[t]).toBeDefined();
    }
  });

  it('never repeats a color inside the same day cell or across adjacent days in a venue row', () => {
    const sameDayThemes = assignDistinctThemesForCell([
      { id: 's1', date: '2027-01-04', startTime: '06:00', endTimeApprox: '16:00', department: 'Warme Küche' },
      { id: 's2', date: '2027-01-04', startTime: '17:00', endTimeApprox: '22:00', department: 'Warme Küche' },
      { id: 's3', date: '2027-01-04', startTime: '18:00', endTimeApprox: '23:00', department: 'Service' },
    ]);
    expect(new Set(sameDayThemes).size).toBe(3);

    const weekDates = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'];
    const byDate = {
      '2027-01-04': [{ id: 'a', date: '2027-01-04', startTime: '06:00', department: 'Warme Küche' }],
      '2027-01-05': [{ id: 'b', date: '2027-01-05', startTime: '06:00', department: 'Warme Küche' }],
      '2027-01-06': [{ id: 'c', date: '2027-01-06', startTime: '06:00', department: 'Warme Küche' }],
      '2027-01-07': [{ id: 'd', date: '2027-01-07', startTime: '06:00', department: 'Warme Küche' }],
    };
    const rowThemes = assignDistinctThemesForRow(byDate, weekDates);
    for (let i = 1; i < weekDates.length; i += 1) {
      expect(rowThemes[weekDates[i]][0]).not.toBe(rowThemes[weekDates[i - 1]][0]);
    }
    expect(SHIFT_THEME_ORDER.length).toBe(16);
  });
});
