import { DEFAULT_DEPARTMENTS, DEFAULT_DRESS_CODES } from '@mm/shared';
import type {
  CompanySettings,
  HoursEntry,
  MandatoryNotice,
  ShiftItem,
  StaffUser,
  VacationRequest,
  WeeklyAvailabilityPlan,
} from '../types/mmTypes';

const STORE_KEY = 'mm_connect_workspace_v4';
const LEGACY_STORE_KEY = 'mm_connect_workspace_v3';

export interface WorkspaceState {
  staff: StaffUser[];
  shifts: ShiftItem[];
  hours: HoursEntry[];
  vacations: VacationRequest[];
  notices: MandatoryNotice[];
  availabilityPlans: WeeklyAvailabilityPlan[];
  settings: CompanySettings;
}

export const DEMO_ADMIN: StaffUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'andruge70@gmail.com',
  username: 'andy.admin',
  firstName: 'Andy',
  lastName: 'Rugero',
  phone: '+43 676 9781869',
  role: 'admin',
  departments: ['Büro', 'Service', 'Logistik'],
  preferredLanguage: 'de',
  isActive: true,
  twoFactorEnabled: false,
};

export const DEMO_STAFF: StaffUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'andy.rugero26@m-m.co.at',
  username: 'andy.rugero',
  firstName: 'Andy',
  lastName: 'Rugero',
  phone: '+43 660 4829130',
  role: 'staff',
  departments: ['Service', 'Hostess'],
  preferredLanguage: 'de',
  isActive: true,
  twoFactorEnabled: false,
};

const INITIAL_STATE: WorkspaceState = {
  staff: [
    DEMO_ADMIN,
    DEMO_STAFF,
    {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'lukas.koch@m-m.co.at',
      username: 'lukas.berger',
      firstName: 'Lukas',
      lastName: 'Berger',
      phone: '+43 660 7654321',
      role: 'staff',
      departments: ['Koch', 'Küchenhilfe'],
      preferredLanguage: 'en',
      isActive: true,
      twoFactorEnabled: true,
    },
    {
      id: '44444444-4444-4444-8444-444444444444',
      email: 'elena.hostess@m-m.co.at',
      username: 'elena.novak',
      firstName: 'Elena',
      lastName: 'Novak',
      phone: '+43 664 9812233',
      role: 'staff',
      departments: ['Hostess', 'Garderobe', 'Service'],
      preferredLanguage: 'de',
      isActive: true,
      twoFactorEnabled: false,
    },
    {
      id: '55555555-5555-4555-8555-555555555555',
      email: 'marko.logistik@m-m.co.at',
      username: 'marko.kovac',
      firstName: 'Marko',
      lastName: 'Kovac',
      phone: '+43 676 4451120',
      role: 'staff',
      departments: ['Logistik', 'Abwasch'],
      preferredLanguage: 'de',
      isActive: true,
      twoFactorEnabled: false,
    },
  ],
  shifts: [
    {
      id: 'sh-1',
      company: 'catering',
      date: '2026-12-26',
      startTime: '14:30',
      endTimeApprox: '23:30',
      client: 'M&M Catering GmbH',
      location: 'Marktstraße 5, 2331 Vösendorf',
      mapsUrl: 'https://maps.google.com/?q=Marktstra%C3%9Fe+5,+2331+V%C3%B6sendorf',
      contactPerson: 'Maximilian A.',
      contactPhone: '+43 676 607 51 56',
      contactEmail: 'office@m-m.co.at',
      dressCode: 'Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe',
      department: 'Service',
      assignedStaffIds: [DEMO_ADMIN.id, DEMO_STAFF.id, '44444444-4444-4444-8444-444444444444'],
      notes: 'Treffpunkt 15 Min. vor Beginn in der Marktstraße 5, 2331 Vösendorf.',
      updatedAt: '2026-12-23T18:00:00Z',
    },
    {
      id: 'sh-2',
      company: 'foodworks',
      date: '2026-12-28',
      startTime: '07:30',
      endTimeApprox: '15:30',
      client: 'Business Campus Tagesbetrieb & Frischeküche',
      location: 'Europaring, 2345 Brunn am Gebirge / Vösendorf',
      mapsUrl: 'https://maps.google.com/?q=Voesendorf+Oesterreich',
      contactPerson: 'Lukas Berger',
      contactPhone: '+43 660 7654321',
      contactEmail: 'office@m-m.co.at',
      dressCode: 'Kochjacke weiß, Sicherheitsschuhe, Schürze',
      department: 'Koch',
      assignedStaffIds: [DEMO_ADMIN.id, DEMO_STAFF.id, '33333333-3333-4333-8333-333333333333'],
      notes: 'Good Food, Better Workdays — Frischeausgabe & Frontcooking.',
      updatedAt: '2026-12-21T19:00:00Z',
    },
    {
      id: 'sh-3',
      company: 'management',
      date: '2027-01-08',
      startTime: '09:00',
      endTimeApprox: '17:00',
      client: 'Jahresauftakt & Team-Koordination Jänner',
      location: 'Marktstraße 5, 2331 Vösendorf',
      mapsUrl: 'https://maps.google.com/?q=Marktstra%C3%9Fe+5,+2331+V%C3%B6sendorf',
      contactPerson: 'Maximilian A.',
      contactPhone: '+43 676 607 51 56',
      contactEmail: 'office@m-m.co.at',
      dressCode: 'Business Elegant (Anzug / Kostüm, Hostess)',
      department: 'Büro',
      assignedStaffIds: [DEMO_ADMIN.id, DEMO_STAFF.id, '44444444-4444-4444-8444-444444444444'],
      notes: 'Empfang & Ablaufplanung für Jänner-Events.',
      updatedAt: '2026-12-21T20:00:00Z',
    },
  ],
  hours: [
    {
      id: 'hr-1',
      company: 'catering',
      userId: DEMO_ADMIN.id,
      staffName: 'Andy Rugero',
      department: 'Service',
      date: '2026-12-14',
      startTime: '15:00',
      breakMinutes: 30,
      endTime: '23:30',
      location: 'Palais Coburg, 1010 Wien',
      notes: 'Weihnachtsfeier VIP-Bankett',
      sentToCompany: true,
      sentAt: '2026-12-15T09:10:00Z',
    },
    {
      id: 'hr-2',
      company: 'foodworks',
      companyName: 'M&M Foodworks',
      userId: DEMO_STAFF.id,
      staffName: 'Andy Rugero',
      department: 'Service',
      date: '2026-12-18',
      startTime: '11:00',
      breakMinutes: 30,
      endTime: '19:30',
      location: 'Marktstraße 5, 2331 Vösendorf',
      notes: 'Mittagsservice & Event-Vorbereitung',
      sentToCompany: false,
    },
    {
      id: 'hr-3',
      company: 'catering',
      userId: '33333333-3333-4333-8333-333333333333',
      staffName: 'Lukas Berger',
      department: 'Koch',
      date: '2026-12-19',
      startTime: '08:00',
      breakMinutes: 45,
      endTime: '17:15',
      location: 'M&M Zentralküche, Vösendorf / Wien',
      notes: 'Mise en place & Warmküche',
      sentToCompany: true,
      sentAt: '2026-12-20T08:00:00Z',
    },
  ],
  vacations: [
    {
      id: 'vac-1',
      userId: DEMO_STAFF.id,
      staffName: 'Andy Rugero',
      startDate: '2027-01-12',
      endDate: '2027-01-16',
      days: 5,
      reason: 'Winterurlaub im Jänner',
      status: 'pending',
      createdAt: '2026-12-20T10:30:00Z',
    },
    {
      id: 'vac-2',
      userId: '33333333-3333-4333-8333-333333333333',
      staffName: 'Lukas Berger',
      startDate: '2027-02-02',
      endDate: '2027-02-05',
      days: 4,
      reason: 'Zeitausgleich nach Jänner-Events',
      status: 'approved',
      createdAt: '2026-12-18T14:00:00Z',
    },
  ],
  notices: [
    {
      id: 'not-1',
      company: 'catering',
      title: 'Dienstplan-Update: M&M Catering GmbH am Sa., 26.12.2026 ab 14:30 Uhr',
      body: 'Kurze Info für dich: Dein Service-Dienst bei M&M Catering GmbH am Samstag, 26.12.2026 startet ab 14:30 Uhr in der Marktstraße 5, 2331 Vösendorf. Ansprechpartner: Maximilian A. (+43 676 607 51 56, office@m-m.co.at).',
      type: 'shift_change',
      mandatoryPopup: true,
      createdAt: '2026-12-23T18:15:00Z',
      createdBy: 'Maximilian A.',
      acknowledgedByIds: ['33333333-3333-4333-8333-333333333333'],
    },
    {
      id: 'not-2',
      company: 'management',
      title: 'Stundenabgabe für Dezember & Jänner-Vorschau',
      body: 'Schick deine offenen Stunden jederzeit bequem per Knopfdruck ab. Am Monatsende gehen alle Einträge zusätzlich automatisch an stunden@m-m.co.at.',
      type: 'announcement',
      mandatoryPopup: false,
      createdAt: '2026-12-19T09:00:00Z',
      createdBy: 'M&M Management GmbH',
      acknowledgedByIds: [DEMO_ADMIN.id, DEMO_STAFF.id],
    },
  ],
  availabilityPlans: [],
  settings: {
    companyName: 'M&M Connect',
    hoursReportEmail: 'stunden@m-m.co.at',
    logoUrl: '/brand/MM_Connect_Logo_weiss.svg',
    departments: [...DEFAULT_DEPARTMENTS],
    dressCodeTemplates: [...DEFAULT_DRESS_CODES],
    autoSendMonthlyHours: true,
  },
};

export function loadWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
      return {
        ...INITIAL_STATE,
        ...parsed,
        availabilityPlans: Array.isArray(parsed.availabilityPlans) ? parsed.availabilityPlans : INITIAL_STATE.availabilityPlans,
        settings: { ...INITIAL_STATE.settings, ...(parsed.settings || {}) },
      };
    }

    // Preserve user availability plans from previous store version while refreshing default sample shifts
    const legacyRaw = localStorage.getItem(LEGACY_STORE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<WorkspaceState>;
      if (Array.isArray(legacy.availabilityPlans) && legacy.availabilityPlans.length > 0) {
        return { ...INITIAL_STATE, availabilityPlans: legacy.availabilityPlans };
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  return INITIAL_STATE;
}

export function saveWorkspace(state: WorkspaceState): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota
  }
}
