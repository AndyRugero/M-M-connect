import { describe, expect, it } from 'vitest';
import { MM_COMPANIES, MM_COMPANY_LIST } from '../types/mmTypes';
import { localizeDepartment, t } from './i18n';

describe('M&M Connect bilingual i18n (DE / EN) & Design-Handbuch companies', () => {
  it('translates key labels in German and English', () => {
    expect(t('de', 'myShift')).toBe('Mein Dienst');
    expect(t('en', 'myShift')).toBe('My Shift');
    expect(t('de', 'fromToApprox', { start: '14:00', end: '23:00' })).toBe('ab 14:00 bis ca. 23:00');
    expect(t('en', 'fromToApprox', { start: '14:00', end: '23:00' })).toBe('from 14:00 until approx. 23:00');
  });

  it('localizes catering department names cleanly', () => {
    expect(localizeDepartment('Koch', 'de')).toBe('Koch');
    expect(localizeDepartment('Koch', 'en')).toBe('Chef (Koch)');
    expect(localizeDepartment('Abwasch', 'en')).toBe('Dishwashing (Abwasch)');
  });

  it('defines the 3 active M&M companies with exact Design-Handbuch colors and contrast rules (excluding Vitalis)', () => {
    expect(MM_COMPANY_LIST).toHaveLength(3);
    expect(MM_COMPANY_LIST.map((c) => c.name)).toEqual([
      'M&M Management GmbH',
      'M&M Catering GmbH',
      'M&M Foodworks',
    ]);
    expect(MM_COMPANIES.management.color).toBe('#2F5D6B');
    expect(MM_COMPANIES.management.textColor).toBe('#FFFFFF');
    expect(MM_COMPANIES.catering.color).toBe('#B8553A');
    expect(MM_COMPANIES.catering.textColor).toBe('#FFFFFF');
    expect(MM_COMPANIES.foodworks.color).toBe('#FC6A22');
    expect(MM_COMPANIES.foodworks.textColor).toBe('#202328');
  });
});
