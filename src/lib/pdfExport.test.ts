import { describe, expect, it } from 'vitest';
import {
  extractShiftTaskAndWarning,
  openAdminKwSchedulePdf,
  openCateringDayPdf,
  openPersonalShiftsPdf,
} from './pdfExport';
import type { CompanySettings, MandatoryNotice, ShiftItem, StaffUser } from '../types/mmTypes';

const TEST_SETTINGS: CompanySettings = {
  companyName: 'M&M Connect',
  hoursReportEmail: 'personal@m-m.co.at',
  logoUrl: '/brand/MM_Connect_Logo_weiss.svg',
  departments: ['Service', 'Koch', 'Logistik'],
  dressCodeTemplates: ['Schwarze Stoffhose, weißes Hemd'],
  autoSendMonthlyHours: true,
  allowSelfRegistration: false,
  availabilityLocked: false,
  availabilityCutoffDay: 4,
  availabilityCutoffTime: '14:30',
};

const TEST_WORKER: StaffUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'lukas.steindl@m-m.co.at',
  username: 'lukas',
  firstName: 'Lukas',
  lastName: 'Steindl',
  phone: '+43 660 7654321',
  role: 'staff',
  departments: ['Service', 'Koch'],
  preferredLanguage: 'de',
  isActive: true,
  twoFactorEnabled: false,
};

describe('pdfExport (real jsPDF downloads)', () => {
  it('extracts specialTask and warningNote from shift notes cleanly', () => {
    const res = extractShiftTaskAndWarning({
      notes: 'Aufgabe: Aufbau · Treffpunkt 13:30 · ⚠️ Bitte 1 Stunde länger bleiben',
    });
    expect(res.specialTask).toBe('Aufbau');
    expect(res.warningNote).toBe('Bitte 1 Stunde länger bleiben');
    expect(res.cleanNotes).toBe('Treffpunkt 13:30');
  });

  it('generates valid real PDF bytes for a complete worker Dienstplan including warnings and admin notices', () => {
    const shifts: ShiftItem[] = [
      {
        id: 'sh-1',
        company: 'catering',
        date: '2026-12-28',
        startTime: '17:00',
        endTimeApprox: '02:00',
        client: 'DON Catering Gala',
        location: 'Marktstraße 5, 2331 Vösendorf',
        mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Marktstra%C3%9Fe%205',
        contactPerson: 'Maximillian Assmann',
        contactPhone: '+43 676 9781869',
        dressCode: 'Schwarze Stoffhose, weißes Hemd',
        department: 'Service',
        specialTask: 'Aufbau',
        warningNote: 'Aufbau-Team bitte 1 Stunde länger bleiben!',
        assignedStaffIds: [TEST_WORKER.id],
        updatedAt: '2026-12-25T18:00:00Z',
      },
    ];

    const notices: MandatoryNotice[] = [
      {
        id: 'n-1',
        title: 'Wichtige Info',
        body: 'Bitte 15 Minuten früher vor Ort sein.',
        type: 'warning',
        mandatoryPopup: true,
        createdAt: '2026-12-25T18:00:00Z',
        createdBy: 'Maximillian Assmann',
        acknowledgedByIds: [],
      },
    ];

    const bytes = openPersonalShiftsPdf({
      worker: TEST_WORKER,
      shifts,
      adminNotices: notices,
      settings: TEST_SETTINGS,
      lang: 'de',
      periodLabel: 'Mo., 28. Dez. 2026 – So., 03. Jän. 2027',
    });

    expect(bytes.length).toBeGreaterThan(2000);
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe('%PDF-');
  });

  it('generates landscape green KW calendar matrix PDF across multiple KWs and venues', () => {
    const multiKwShifts: ShiftItem[] = [
      {
        id: 'sh-kw53-1',
        company: 'catering',
        date: '2026-12-31',
        startTime: '06:00',
        endTimeApprox: '16:00',
        client: 'DO & CO · DMG (Dampfmühlgasse)',
        location: 'Dampfmühlgasse 5, 1110 Wien',
        mapsUrl: 'https://www.google.com/maps',
        contactPerson: 'Maximillian Assmann',
        contactPhone: '+43 676 9781869',
        dressCode: 'Schwarze Hose, Kochjacke',
        department: 'Warme Küche',
        assignedStaffIds: [TEST_WORKER.id],
        updatedAt: '2026-12-27T18:00:00Z',
      },
      {
        id: 'sh-kw53-2',
        company: 'management',
        date: '2026-12-29',
        startTime: '17:00',
        endTimeApprox: '21:00',
        client: 'Rainer Hotel Management GmbH · RHM 1170',
        location: 'RHM 1170, Wien 1170',
        mapsUrl: 'https://www.google.com/maps',
        contactPerson: 'BACKOFFICE M&M',
        contactPhone: '+43 664 461 3282',
        dressCode: 'Schwarze Stoffhose, weißes Hemd',
        department: 'Service',
        assignedStaffIds: [TEST_WORKER.id],
        updatedAt: '2026-12-27T18:00:00Z',
      },
      {
        id: 'sh-kw01-1',
        company: 'foodworks',
        date: '2027-01-08',
        startTime: '10:00',
        endTimeApprox: '00:00',
        client: "Walter's Restaurant · DON Catering",
        location: "Walter's Restaurant, Wien",
        mapsUrl: 'https://www.google.com/maps',
        contactPerson: 'BACKOFFICE M&M',
        contactPhone: '+43 664 461 3282',
        dressCode: 'Schwarze Stoffhose, weißes Hemd',
        department: 'Service',
        assignedStaffIds: [TEST_WORKER.id],
        updatedAt: '2026-12-27T18:00:00Z',
      },
    ];

    const bytes = openPersonalShiftsPdf({
      worker: TEST_WORKER,
      shifts: multiKwShifts,
      settings: TEST_SETTINGS,
      lang: 'de',
      periodLabel: 'KW 53 – KW 01',
    });

    expect(bytes.length).toBeGreaterThan(3000);
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe('%PDF-');
  });

  it('generates valid real PDF bytes for a Catering Day roster with special tasks and warning box', () => {
    const bytes = openCateringDayPdf({
      date: '2027-01-02',
      company: 'catering',
      client: 'DON Catering',
      location: 'Marktstraße 5, 2331 Vösendorf',
      contactPerson: 'Maximillian Assmann',
      contactPhone: '+43 676 9781869',
      dressCode: 'Schwarze Stoffhose, weißes Hemd',
      notes: 'Haupteingang nutzen',
      rows: [
        {
          staffName: 'Lukas Steindl',
          username: 'lukas',
          department: 'Service',
          specialTask: 'Fahrer',
          startTime: '14:00',
          endTimeApprox: '00:30',
          available: true,
        },
      ],
      warningNote: 'Bitte nach Event-Ende beim Abbau helfen!',
      settings: TEST_SETTINGS,
      lang: 'de',
    });

    expect(bytes.length).toBeGreaterThan(2000);
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe('%PDF-');
  });

  it('generates Admin KW Dienstplan PDF with stacked workers and distinct shift colors', () => {
    const worker2: StaffUser = {
      ...TEST_WORKER,
      id: '33333333-3333-4333-8333-333333333333',
      username: 'berrin',
      email: 'berrin.erpolat@m-m.co.at',
      firstName: 'Berrin',
      lastName: 'Erpolat',
    };
    const shifts: ShiftItem[] = [
      {
        id: 'sh-adm-1',
        company: 'management',
        date: '2027-01-08',
        startTime: '10:00',
        endTimeApprox: '00:00',
        client: "Walter's Restaurant · DON Catering",
        location: "Walter's Restaurant, Wien",
        mapsUrl: 'https://www.google.com/maps',
        contactPerson: 'BACKOFFICE M&M',
        contactPhone: '+43 664 461 3282',
        dressCode: 'Schwarze Stoffhose, weißes Hemd',
        department: 'Service',
        assignedStaffIds: [TEST_WORKER.id, worker2.id],
        updatedAt: '2026-12-31T10:00:00Z',
      },
      {
        id: 'sh-adm-2',
        company: 'management',
        date: '2027-01-08',
        startTime: '14:00',
        endTimeApprox: '22:00',
        client: "Walter's Restaurant · DON Catering",
        location: "Walter's Restaurant, Wien",
        mapsUrl: 'https://www.google.com/maps',
        contactPerson: 'BACKOFFICE M&M',
        contactPhone: '+43 664 461 3282',
        dressCode: 'Kochjacke, schwarze Hose',
        department: 'Koch',
        assignedStaffIds: [TEST_WORKER.id],
        updatedAt: '2026-12-31T10:00:00Z',
      },
    ];

    const bytes = openAdminKwSchedulePdf({
      shifts,
      staff: [TEST_WORKER, worker2],
      settings: TEST_SETTINGS,
      lang: 'de',
      kwYear: 2027,
      kwNum: 1,
    });

    expect(bytes.length).toBeGreaterThan(3000);
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe('%PDF-');
  });
});
