import { describe, expect, it } from 'vitest';
import { formatTimeRemaining, getNextWeekPlanningWindow } from './availabilityUtils';

describe('Next-week availability planning & Thursday 14:30 Vienna cutoff', () => {
  it('stays open on Wednesday before Thursday 14:30 and computes next Monday-Sunday', () => {
    // Wed Dec 23, 2026 20:30 Vienna (UTC+1 -> 19:30Z)
    const wedEvening = new Date('2026-12-23T19:30:00Z');
    const win = getNextWeekPlanningWindow(wedEvening);

    expect(win.todayIso).toBe('2026-12-23');
    expect(win.deadlineIsoDate).toBe('2026-12-24');
    expect(win.weekStartIso).toBe('2026-12-28');
    expect(win.weekEndIso).toBe('2027-01-03');
    expect(win.weekDates).toHaveLength(7);
    expect(win.isLocked).toBe(false);
    expect(win.minutesUntilDeadline).toBe(18 * 60); // 18h until Thu 14:30
    expect(formatTimeRemaining(win.minutesUntilDeadline, 'de')).toBe('Noch 18 Std. 0 Min.');
    expect(formatTimeRemaining(win.minutesUntilDeadline, 'en')).toBe('18h 0m left');
  });

  it('stays open at Thursday 14:29 Vienna and locks at exactly Thursday 14:30 Vienna', () => {
    // Thu Dec 24, 2026 14:29 Vienna (UTC+1 -> 13:29Z)
    const beforeCutoff = getNextWeekPlanningWindow(new Date('2026-12-24T13:29:00Z'));
    expect(beforeCutoff.isLocked).toBe(false);
    expect(beforeCutoff.minutesUntilDeadline).toBe(1);

    // Thu Dec 24, 2026 14:30 Vienna (UTC+1 -> 13:30Z)
    const atCutoff = getNextWeekPlanningWindow(new Date('2026-12-24T13:30:00Z'));
    expect(atCutoff.isLocked).toBe(true);
    expect(atCutoff.minutesUntilDeadline).toBe(0);
  });

  it('remains locked on Friday through Sunday and re-opens on Monday for the following week', () => {
    // Sat Dec 26, 2026 10:00 Vienna (UTC+1 -> 09:00Z)
    const saturday = getNextWeekPlanningWindow(new Date('2026-12-26T09:00:00Z'));
    expect(saturday.isLocked).toBe(true);
    expect(saturday.weekStartIso).toBe('2026-12-28');

    // Mon Dec 28, 2026 09:00 Vienna (UTC+1 -> 08:00Z) -> new cycle for Jan 4..Jan 10
    const nextMonday = getNextWeekPlanningWindow(new Date('2026-12-28T08:00:00Z'));
    expect(nextMonday.isLocked).toBe(false);
    expect(nextMonday.deadlineIsoDate).toBe('2026-12-31');
    expect(nextMonday.weekStartIso).toBe('2027-01-04');
    expect(nextMonday.weekEndIso).toBe('2027-01-10');
  });
});
