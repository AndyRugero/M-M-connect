import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEPARTMENTS,
  calculateNetMinutes,
  formatShortDate,
  formatWorkedHours,
  minutesToDecimalHours,
  registerSchema,
  companySettingsSchema,
} from './index';

describe('@mm/shared schemas & catering time math', () => {
  it('defines all 8 default M&M Catering departments from the project plan', () => {
    expect(DEFAULT_DEPARTMENTS).toHaveLength(8);
    expect(DEFAULT_DEPARTMENTS).toContain('Abwasch');
    expect(DEFAULT_DEPARTMENTS).toContain('Service');
    expect(DEFAULT_DEPARTMENTS).toContain('Küchenhilfe');
    expect(DEFAULT_DEPARTMENTS).toContain('Koch');
    expect(DEFAULT_DEPARTMENTS).toContain('Logistik');
    expect(DEFAULT_DEPARTMENTS).toContain('Büro');
    expect(DEFAULT_DEPARTMENTS).toContain('Hostess');
    expect(DEFAULT_DEPARTMENTS).toContain('Garderobe');
  });

  it('calculates regular and overnight catering shift durations accurately', () => {
    expect(calculateNetMinutes('09:00', '17:30', 30)).toBe(480);
    expect(calculateNetMinutes('17:00', '02:00', 45)).toBe(495);
    expect(formatWorkedHours(495)).toBe('8h 15m');
    expect(minutesToDecimalHours(495)).toBe(8.25);
    expect(formatShortDate('2027-01-12', 'de')).toContain('Jän.');
    expect(formatShortDate('2027-01-12', 'en')).toContain('Jan');
  });

  it('validates registration payload with Zod', () => {
    const ok = registerSchema.safeParse({
      email: 'staff@mm-catering.at',
      username: 'anna.service',
      password: 'password123',
      firstName: 'Anna',
      lastName: 'Huber',
      departments: ['Service', 'Hostess'],
    });
    expect(ok.success).toBe(true);

    const bad = registerSchema.safeParse({
      email: 'not-an-email',
      username: 'a',
      password: '123',
      firstName: '',
      lastName: '',
    });
    expect(bad.success).toBe(false);
  });

  it('validates company settings schema', () => {
    const res = companySettingsSchema.safeParse({
      companyName: 'M&M Connect',
      hoursReportEmail: 'stunden@m-m.co.at',
      departments: [...DEFAULT_DEPARTMENTS],
      dressCodeTemplates: ['Schwarz/Weiß'],
      autoSendMonthlyHours: true,
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.logoUrl).toBe('/brand/MM_Connect_Logo_weiss.svg');
    }
  });
});

