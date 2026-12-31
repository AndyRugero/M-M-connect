import { describe, expect, it } from 'vitest';
import type { ShiftItem } from '../types/mmTypes';
import {
  doIntervalsOverlap,
  findExistingOverlapKeys,
  findWorkerOverlap,
  getShiftTimeOfDay,
  suggestNextShiftSlot,
} from './shiftConflictUtils';

function makeShift(partial: Partial<ShiftItem> & Pick<ShiftItem, 'id' | 'date' | 'startTime' | 'endTimeApprox' | 'client' | 'assignedStaffIds'>): ShiftItem {
  return {
    company: 'catering',
    location: 'Wien',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Wien',
    contactPerson: '',
    contactPhone: '',
    dressCode: '',
    department: 'Service',
    updatedAt: '2026-12-27T00:00:00Z',
    ...partial,
  };
}

describe('shiftConflictUtils (double-booking prevention)', () => {
  const lukas = 'lukas-id';
  const berrin = 'berrin-id';
  const yosef = 'yosef-id';

  it('blocks overlapping shifts for Lukas at two different places at the same time', () => {
    const existing = [
      makeShift({
        id: 'sh-doco',
        date: '2026-12-28',
        startTime: '06:00',
        endTimeApprox: '16:00',
        client: 'DO&CO · DMG',
        department: 'Küchenhilfe',
        assignedStaffIds: [lukas],
      }),
    ];

    const hit = findWorkerOverlap(
      lukas,
      { date: '2026-12-28', startTime: '06:00', endTimeApprox: '17:00' },
      existing
    );
    expect(hit?.id).toBe('sh-doco');

    const partialHit = findWorkerOverlap(
      lukas,
      { date: '2026-12-28', startTime: '14:00', endTimeApprox: '22:00' },
      existing
    );
    expect(partialHit?.id).toBe('sh-doco');
  });

  it('allows Lukas to work two places on the SAME day at DIFFERENT non-overlapping hours', () => {
    const existing = [
      makeShift({
        id: 'sh-doco-morning',
        date: '2026-12-28',
        startTime: '06:00',
        endTimeApprox: '14:00',
        client: 'DO&CO · DMG',
        department: 'Küchenhilfe',
        assignedStaffIds: [lukas],
      }),
    ];

    // Back-to-back or evening shift on the same day is completely valid
    expect(
      findWorkerOverlap(lukas, { date: '2026-12-28', startTime: '14:00', endTimeApprox: '22:00' }, existing)
    ).toBeNull();
    expect(
      findWorkerOverlap(lukas, { date: '2026-12-28', startTime: '17:00', endTimeApprox: '23:30' }, existing)
    ).toBeNull();
  });

  it('allows Lukas+Berrin morning and Yosef evening at the same Rainer Hotel on Wednesday with zero conflicts', () => {
    const morning = makeShift({
      id: 'sh-rainer-am',
      date: '2026-12-30',
      startTime: '07:00',
      endTimeApprox: '15:00',
      client: 'Rainer Hotel Management GmbH · RHM 1170',
      assignedStaffIds: [lukas, berrin],
    });
    const evening = makeShift({
      id: 'sh-rainer-pm',
      date: '2026-12-30',
      startTime: '17:00',
      endTimeApprox: '23:30',
      client: 'Rainer Hotel Management GmbH · RHM 1170',
      assignedStaffIds: [yosef],
    });

    const map = findExistingOverlapKeys([morning, evening]);
    expect(map.size).toBe(0);
    expect(getShiftTimeOfDay(morning.startTime)).toBe('morning');
    expect(getShiftTimeOfDay(evening.startTime)).toBe('evening');
  });

  it('detects overnight shift overlaps crossing midnight into the next morning', () => {
    expect(
      doIntervalsOverlap(
        { date: '2026-12-28', startTime: '22:00', endTimeApprox: '04:00' },
        { date: '2026-12-29', startTime: '03:00', endTimeApprox: '11:00' }
      )
    ).toBe(true);

    expect(
      doIntervalsOverlap(
        { date: '2026-12-28', startTime: '10:00', endTimeApprox: '00:00' },
        { date: '2026-12-29', startTime: '06:00', endTimeApprox: '14:00' }
      )
    ).toBe(false);
  });

  it('suggests non-overlapping evening hours (17:00–22:00) when Lukas works morning 06:00–16:00', () => {
    const existing = [
      makeShift({
        id: 'sh-lukas-am',
        date: '2027-01-04',
        startTime: '06:00',
        endTimeApprox: '16:00',
        client: 'DO & CO · DMG (Dampfmühlgasse)',
        department: 'Warme Küche',
        assignedStaffIds: [lukas],
      }),
    ];

    const slot = suggestNextShiftSlot(['2027-01-04'], [lukas], existing);
    expect(slot).toEqual({ startTime: '17:00', endTimeApprox: '22:00' });
    expect(
      findWorkerOverlap(lukas, { date: '2027-01-04', ...slot }, existing)
    ).toBeNull();
  });

  it('skips 17:00–22:00 and suggests 18:00–23:00 if morning shift runs until 17:30', () => {
    const existing = [
      makeShift({
        id: 'sh-lukas-long',
        date: '2027-01-04',
        startTime: '06:00',
        endTimeApprox: '17:30',
        client: 'DO & CO · DMG',
        assignedStaffIds: [lukas],
      }),
    ];

    const slot = suggestNextShiftSlot(['2027-01-04'], [lukas], existing);
    expect(slot).toEqual({ startTime: '18:00', endTimeApprox: '23:00' });
    expect(
      findWorkerOverlap(lukas, { date: '2027-01-04', ...slot }, existing)
    ).toBeNull();
  });

  it('suggests daytime hours (06:00–14:00) when only an evening shift is booked', () => {
    const existing = [
      makeShift({
        id: 'sh-berrin-pm',
        date: '2026-12-29',
        startTime: '17:00',
        endTimeApprox: '21:00',
        client: 'Rainer Hotel Management GmbH',
        assignedStaffIds: [berrin],
      }),
    ];

    const slot = suggestNextShiftSlot(['2026-12-29'], [berrin], existing);
    expect(slot).toEqual({ startTime: '06:00', endTimeApprox: '14:00' });
  });
});
