import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEPARTMENTS,
  calculateNetMinutes,
  formatShortDate,
  formatWorkedHours,
  minutesToDecimalHours,
  registerSchema,
  companySettingsSchema,
  adminCreateStaffSchema,
} from './index';

describe('@mm/shared schemas & catering time math', () => {
  it('defines the 7 default M&M Catering departments without Hostess', () => {
    expect(DEFAULT_DEPARTMENTS).toHaveLength(7);
    expect(DEFAULT_DEPARTMENTS).toContain('Abwasch');
    expect(DEFAULT_DEPARTMENTS).toContain('Service');
    expect(DEFAULT_DEPARTMENTS).toContain('Küchenhilfe');
    expect(DEFAULT_DEPARTMENTS).toContain('Koch');
    expect(DEFAULT_DEPARTMENTS).toContain('Logistik');
    expect(DEFAULT_DEPARTMENTS).toContain('Büro');
    expect(DEFAULT_DEPARTMENTS).toContain('Garderobe');
    expect(DEFAULT_DEPARTMENTS).not.toContain('Hostess');
  });

  it('calculates regular and overnight catering shift durations accurately', () => {
    expect(calculateNetMinutes('09:00', '17:30', 30)).toBe(480);
    expect(calculateNetMinutes('17:00', '02:00', 45)).toBe(495);
    expect(formatWorkedHours(495)).toBe('8h 15m');
    expect(minutesToDecimalHours(495)).toBe(8.25);
    expect(formatShortDate('2027-01-12', 'de')).toContain('Jän.');
    expect(formatShortDate('2027-01-12', 'en')).toContain('Jan');
  });

  it('validates registration with short username and numeric-only password', () => {
    const ok = registerSchema.safeParse({
      username: 'lukas',
      password: '123456',
      firstName: 'Lukas',
      lastName: 'Steindl',
      departments: ['Service', 'Koch'],
    });
    expect(ok.success).toBe(true);

    const nonNumeric = registerSchema.safeParse({
      username: 'lukas',
      password: 'password123',
      firstName: 'Lukas',
      lastName: 'Steindl',
    });
    expect(nonNumeric.success).toBe(false);

    const bad = registerSchema.safeParse({
      username: 'a',
      password: '123',
      firstName: '',
      lastName: '',
    });
    expect(bad.success).toBe(false);
  });

  it('validates admin staff creation with short username and optional numeric PIN', () => {
    const ok = adminCreateStaffSchema.safeParse({
      username: 'osman',
      password: '482910',
      firstName: 'Osman',
      lastName: 'Maulid',
      departments: ['Koch', 'Service'],
    });
    expect(ok.success).toBe(true);
  });

  it('validates company settings schema with admin-only lock and cutoff defaults', () => {
    const res = companySettingsSchema.safeParse({
      companyName: 'M&M Connect',
      hoursReportEmail: 'personal@m-m.co.at',
      departments: [...DEFAULT_DEPARTMENTS],
      dressCodeTemplates: ['Schwarz/Weiß'],
      autoSendMonthlyHours: true,
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.logoUrl).toBe('/brand/MM_Connect_Logo_weiss.svg');
      expect(res.data.allowSelfRegistration).toBe(false);
      expect(res.data.availabilityCutoffDay).toBe(4);
      expect(res.data.availabilityCutoffTime).toBe('14:30');
    }
  });
});
