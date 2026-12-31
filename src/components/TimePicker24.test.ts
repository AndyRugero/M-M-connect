import { describe, expect, it } from 'vitest';
import { isNextDayTime, parseTypedTime24 } from './TimePicker24';

describe('TimePicker24 typing parser', () => {
  it('parses flexible 24-hour typed formats cleanly', () => {
    expect(parseTypedTime24('14:30')).toBe('14:30');
    expect(parseTypedTime24('14.30')).toBe('14:30');
    expect(parseTypedTime24('1430')).toBe('14:30');
    expect(parseTypedTime24('630')).toBe('06:30');
    expect(parseTypedTime24('6')).toBe('06:00');
    expect(parseTypedTime24('17')).toBe('17:00');
    expect(parseTypedTime24('0:05')).toBe('00:05');
    expect(parseTypedTime24('23:59')).toBe('23:59');
  });

  it('rejects out-of-range or empty typed values', () => {
    expect(parseTypedTime24('')).toBeNull();
    expect(parseTypedTime24('25:00')).toBeNull();
    expect(parseTypedTime24('12:75')).toBeNull();
    expect(parseTypedTime24('9999')).toBeNull();
  });

  it('detects overnight next-day shift end times accurately', () => {
    expect(isNextDayTime('10:00', '00:00')).toBe(true);
    expect(isNextDayTime('17:00', '02:00')).toBe(true);
    expect(isNextDayTime('06:00', '16:00')).toBe(false);
  });
});
