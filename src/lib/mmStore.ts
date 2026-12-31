import { DEFAULT_DEPARTMENTS, DEFAULT_DRESS_CODES } from '@mm/shared';
import { getNextWeekPlanningWindow } from '../features/Availability/availabilityUtils';
import type {
  AuditLogItem,
  CompanySettings,
  HoursEntry,
  MandatoryNotice,
  QrCheckInRecord,
  ShiftItem,
  StaffUser,
  VacationRequest,
  WeeklyAvailabilityPlan,
  WorkerMessage,
} from '../types/mmTypes';

export const STORE_KEY = 'mm_connect_workspace_v10';

export interface WorkspaceState {
  staff: StaffUser[];
  shifts: ShiftItem[];
  hours: HoursEntry[];
  vacations: VacationRequest[];
  notices: MandatoryNotice[];
  availabilityPlans: WeeklyAvailabilityPlan[];
  workerMessages: WorkerMessage[];
  auditLogs: AuditLogItem[];
  checkIns: QrCheckInRecord[];
  settings: CompanySettings;
}

export const DEMO_CEO: StaffUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'maximillian.assmann@m-m.co.at',
  username: 'maximillian',
  firstName: 'Maximillian',
  lastName: 'Assmann',
  phone: '+43 676 9781869',
  role: 'admin',
  title: 'Geschäftsführer',
  roleLocked: true,
  departments: ['Büro', 'Service', 'Logistik'],
  preferredLanguage: 'de',
  isActive: true,
  twoFactorEnabled: false,
  localPin: '123456',
};

export const DEMO_ADMIN: StaffUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'admin@m-m.co.at',
  username: 'backoffice',
  firstName: 'BACKOFFICE',
  lastName: 'M&M',
  phone: '+43 664 461 3282',
  role: 'admin',
  departments: ['Büro', 'Service', 'Logistik'],
  preferredLanguage: 'de',
  isActive: true,
  twoFactorEnabled: false,
  localPin: '123456',
};

export const DEMO_STAFF: StaffUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'lukas.steindl@m-m.co.at',
  username: 'lukas',
  firstName: 'Lukas',
  lastName: 'Steindl',
  phone: '+43 660 7654321',
  role: 'staff',
  departments: ['Service', 'Koch', 'Küchenhilfe'],
  preferredLanguage: 'de',
  isActive: true,
  twoFactorEnabled: false,
  localPin: '123456',
};

const OSMAN_ID = '33333333-3333-4333-8333-333333333333';
const YOSEF_ID = '44444444-4444-4444-8444-444444444444';
const BERRIN_ID = '55555555-5555-4555-8555-555555555555';

function buildDefaultAvailabilityPlans(): WeeklyAvailabilityPlan[] {
  const win = getNextWeekPlanningWindow(new Date());
  const d = win.weekDates; // [Mon, Tue, Wed, Thu, Fri, Sat, Sun]
  const nowIso = new Date().toISOString();
  return [
    {
      id: `avail-seed-lukas-${win.weekStartIso}`,
      userId: DEMO_STAFF.id,
      weekStart: win.weekStartIso,
      availableDates: [d[0], d[1], d[3], d[5], d[6]],
      notes: 'Montag erst ab 15:00 Uhr verfügbar',
      updatedAt: nowIso,
    },
    {
      id: `avail-seed-osman-${win.weekStartIso}`,
      userId: OSMAN_ID,
      weekStart: win.weekStartIso,
      availableDates: [d[0], d[1], d[2], d[4], d[5]],
      notes: 'Frühschicht & Koch-Dienste bevorzugt',
      updatedAt: nowIso,
    },
    {
      id: `avail-seed-yosef-${win.weekStartIso}`,
      userId: YOSEF_ID,
      weekStart: win.weekStartIso,
      availableDates: [d[0], d[2], d[4], d[5], d[6]],
      notes: 'Als Fahrer & Aufbau verfügbar',
      updatedAt: nowIso,
    },
    {
      id: `avail-seed-berrin-${win.weekStartIso}`,
      userId: BERRIN_ID,
      weekStart: win.weekStartIso,
      availableDates: [d[2], d[3], d[4], d[5]],
      notes: 'Abend-Events bevorzugt',
      updatedAt: nowIso,
    },
  ];
}

const INITIAL_STATE: WorkspaceState = {
  staff: [
    DEMO_CEO,
    DEMO_ADMIN,
    DEMO_STAFF,
    {
      id: OSMAN_ID,
      email: 'osman.maulid@m-m.co.at',
      username: 'osman',
      firstName: 'Osman',
      lastName: 'Maulid',
      phone: '+43 660 4829130',
      role: 'staff',
      departments: ['Koch', 'Küchenhilfe', 'Service'],
      preferredLanguage: 'de',
      isActive: true,
      twoFactorEnabled: false,
      localPin: '123456',
    },
    {
      id: YOSEF_ID,
      email: 'yosef.nigevan@m-m.co.at',
      username: 'yosef',
      firstName: 'Yosef',
      lastName: 'Nigevan',
      phone: '+43 664 9812233',
      role: 'staff',
      departments: ['Logistik', 'Service', 'Abwasch'],
      preferredLanguage: 'de',
      isActive: true,
      twoFactorEnabled: false,
      localPin: '123456',
    },
    {
      id: BERRIN_ID,
      email: 'berrin.erpolat@m-m.co.at',
      username: 'berrin',
      firstName: 'Berrin',
      lastName: 'Erpolat',
      phone: '+43 676 4451120',
      role: 'staff',
      departments: ['Service', 'Garderobe'],
      preferredLanguage: 'de',
      isActive: true,
      twoFactorEnabled: false,
      localPin: '123456',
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
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Marktstra%C3%9Fe%205%2C%202331%20V%C3%B6sendorf',
      contactPerson: 'BACKOFFICE M&M',
      contactPhone: '+43 664 461 3282',
      contactEmail: 'office@m-m.co.at',
      dressCode: 'Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe',
      department: 'Service',
      assignedStaffIds: [DEMO_STAFF.id, BERRIN_ID],
      notes: 'Treffpunkt 15 Min. vor Beginn in der Marktstraße 5, 2331 Vösendorf.',
      updatedAt: '2026-12-23T18:00:00Z',
    },
    {
      id: 'sh-2a',
      company: 'catering',
      date: '2026-12-28',
      startTime: '06:00',
      endTimeApprox: '16:00',
      client: 'DO & CO · DMG (Dampfmühlgasse)',
      location: 'Dampfmühlgasse 5, 1110 Wien',
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Dampfm%C3%BChlgasse%205%2C%201110%20Wien',
      contactPerson: 'BACKOFFICE M&M',
      contactPhone: '+43 664 461 3282',
      contactEmail: 'office@m-m.co.at',
      dressCode: 'Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe',
      department: 'FMA Rezeption',
      assignedStaffIds: [BERRIN_ID],
      notes: 'KW 53 · FMA Rezeption',
      updatedAt: '2026-12-27T18:00:00Z',
    },
    {
      id: 'sh-2b',
      company: 'catering',
      date: '2026-12-28',
      startTime: '07:00',
      endTimeApprox: '17:00',
      client: 'DO & CO · DMG (Dampfmühlgasse)',
      location: 'Dampfmühlgasse 5, 1110 Wien',
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Dampfm%C3%BChlgasse%205%2C%201110%20Wien',
      contactPerson: 'BACKOFFICE M&M',
      contactPhone: '+43 664 461 3282',
      contactEmail: 'office@m-m.co.at',
      dressCode: 'Kochjacke weiß, Sicherheitsschuhe, Schürze',
      department: 'Warme Küche',
      assignedStaffIds: [OSMAN_ID],
      notes: 'KW 53 · Warme Küche',
      updatedAt: '2026-12-27T18:00:00Z',
    },
    {
      id: 'sh-2c',
      company: 'management',
      date: '2026-12-29',
      startTime: '06:00',
      endTimeApprox: '11:00',
      client: 'Rainer Hotel Management GmbH · RHM 1170',
      location: 'RHM 1170, Wien 1170',
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=RHM%201170%2C%20Wien%201170',
      contactPerson: 'BACKOFFICE M&M',
      contactPhone: '+43 664 461 3282',
      contactEmail: 'office@m-m.co.at',
      dressCode: 'Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe',
      department: 'Service',
      assignedStaffIds: [BERRIN_ID],
      notes: 'KW 53 · Service',
      updatedAt: '2026-12-27T18:00:00Z',
    },
    {
      id: 'sh-2d',
      company: 'management',
      date: '2026-12-29',
      startTime: '17:00',
      endTimeApprox: '21:00',
      client: 'Rainer Hotel Management GmbH · RHM 1170',
      location: 'RHM 1170, Wien 1170',
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=RHM%201170%2C%20Wien%201170',
      contactPerson: 'BACKOFFICE M&M',
      contactPhone: '+43 664 461 3282',
      contactEmail: 'office@m-m.co.at',
      dressCode: 'Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe',
      department: 'Service',
      assignedStaffIds: [DEMO_STAFF.id],
      notes: 'KW 53 · Service',
      updatedAt: '2026-12-27T18:00:00Z',
    },
    {
      id: 'sh-3',
      company: 'management',
      date: '2027-01-08',
      startTime: '10:00',
      endTimeApprox: '00:00',
      client: "Walter's Restaurant · DON Catering",
      location: "Walter's Restaurant, Wien",
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Walters%20Restaurant%2C%20Wien',
      contactPerson: 'BACKOFFICE M&M',
      contactPhone: '+43 664 461 3282',
      contactEmail: 'office@m-m.co.at',
      dressCode: 'Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe',
      department: 'Service',
      assignedStaffIds: [DEMO_STAFF.id, YOSEF_ID, BERRIN_ID],
      notes: "DON Catering, Walter's Restaurant",
      updatedAt: '2026-12-23T20:00:00Z',
    },
  ],
  hours: [
    {
      id: 'hr-1',
      company: 'catering',
      companyName: 'M&M Catering GmbH',
      userId: DEMO_ADMIN.id,
      staffName: 'BACKOFFICE M&M',
      department: 'Service',
      date: '2026-12-14',
      startTime: '15:00',
      breakMinutes: 30,
      endTime: '23:30',
      location: 'Marktstraße 5, 2331 Vösendorf',
      notes: 'DON Catering Event',
      status: 'approved',
      sentToCompany: true,
      sentAt: '2026-12-15T09:10:00Z',
      approvedAt: '2026-12-15T12:00:00Z',
    },
    {
      id: 'hr-2',
      company: 'foodworks',
      companyName: 'M&M Foodworks',
      userId: DEMO_STAFF.id,
      staffName: 'Lukas Steindl',
      department: 'Service',
      date: '2026-12-18',
      startTime: '11:00',
      breakMinutes: 30,
      endTime: '19:30',
      location: 'Marktstraße 5, 2331 Vösendorf',
      notes: 'Mittagsservice & Event-Vorbereitung',
      status: 'submitted',
      sentToCompany: true,
      sentAt: '2026-12-19T08:30:00Z',
    },
    {
      id: 'hr-3',
      company: 'catering',
      companyName: 'M&M Catering GmbH',
      userId: OSMAN_ID,
      staffName: 'Osman Maulid',
      department: 'Koch',
      date: '2026-12-19',
      startTime: '08:00',
      breakMinutes: 45,
      endTime: '17:15',
      location: 'M&M Zentralküche, Vösendorf / Wien',
      notes: 'Mise en place & Warmküche',
      status: 'submitted',
      sentToCompany: true,
      sentAt: '2026-12-20T08:00:00Z',
    },
  ],
  vacations: [
    {
      id: 'vac-1',
      userId: DEMO_STAFF.id,
      staffName: 'Lukas Steindl',
      startDate: '2027-01-08',
      endDate: '2027-01-12',
      days: 5,
      reason: 'Winterurlaub im Jänner',
      status: 'pending',
      createdAt: '2026-12-20T10:30:00Z',
    },
    {
      id: 'vac-2',
      userId: BERRIN_ID,
      staffName: 'Berrin Erpolat',
      startDate: '2027-02-02',
      endDate: '2027-02-05',
      days: 4,
      reason: 'Zeitausgleich nach Jänner-Events',
      status: 'approved',
      decisionNote: 'Genehmigt, schönen Ausgleich!',
      createdAt: '2026-12-18T14:00:00Z',
    },
  ],
  notices: [
    {
      id: 'not-1',
      company: 'catering',
      title: 'Dienstplan-Update: M&M Catering GmbH am Sa., 26.12.2026 ab 14:30 Uhr',
      body: 'Kurze Info für dich: Dein Service-Dienst bei M&M Catering GmbH am Samstag, 26.12.2026 startet ab 14:30 Uhr in der Marktstraße 5, 2331 Vösendorf.',
      type: 'shift_change',
      mandatoryPopup: true,
      createdAt: '2026-12-23T18:15:00Z',
      createdBy: 'BACKOFFICE M&M',
      acknowledgedByIds: [OSMAN_ID, DEMO_ADMIN.id],
    },
    {
      id: 'not-2',
      company: 'management',
      title: 'Stundenabgabe für Dezember & Jänner-Vorschau',
      body: 'Schick deine offenen Stunden jederzeit bequem per Knopfdruck ab. Am Monatsende gehen alle Einträge zusätzlich automatisch an personal@m-m.co.at.',
      type: 'announcement',
      mandatoryPopup: false,
      createdAt: '2026-12-19T09:00:00Z',
      createdBy: 'M&M Management GmbH',
      acknowledgedByIds: [DEMO_ADMIN.id, DEMO_STAFF.id],
    },
  ],
  availabilityPlans: buildDefaultAvailabilityPlans(),
  workerMessages: [
    {
      id: 'wmsg-1',
      userId: DEMO_STAFF.id,
      staffName: 'Lukas Steindl',
      username: 'lukas',
      category: 'shift_question',
      subject: 'Dienst am Samstag 26.12.',
      body: 'Hallo Büro, ich kann am Samstag auch beim Aufbau um 13:30 Uhr helfen falls noch jemand gebraucht wird.',
      readByAdmin: false,
      createdAt: '2026-12-25T10:15:00Z',
    },
    {
      id: 'wmsg-2',
      userId: YOSEF_ID,
      staffName: 'Yosef Nigevan',
      username: 'yosef',
      category: 'note',
      subject: 'Führerschein / Fahrer',
      body: 'Kurze Info: Ich bin nächste Woche wieder als Fahrer für Vösendorf & Wien einsatzbereit.',
      readByAdmin: false,
      createdAt: '2026-12-25T11:40:00Z',
    },
  ],
  auditLogs: [
    {
      id: 'aud-1',
      userId: DEMO_ADMIN.id,
      action: 'SETTINGS_UPDATED',
      details: 'Firmen-Optionen gespeichert (personal@m-m.co.at · Admin-Only aktiv)',
      ipAddress: '127.0.0.1',
      timestamp: '2026-12-24T13:40:00Z',
    },
    {
      id: 'aud-2',
      userId: DEMO_ADMIN.id,
      action: 'SHIFT_CREATED',
      details: 'Dienst erstellt: M&M Catering GmbH am 26.12.2026 (3 Mitarbeiter)',
      ipAddress: '127.0.0.1',
      timestamp: '2026-12-23T18:00:00Z',
    },
  ],
  checkIns: [],
  settings: {
    companyName: 'M&M Connect',
    hoursReportEmail: 'personal@m-m.co.at',
    logoUrl: '/brand/MM_Connect_Logo_weiss.svg',
    departments: [...DEFAULT_DEPARTMENTS],
    dressCodeTemplates: [...DEFAULT_DRESS_CODES],
    autoSendMonthlyHours: true,
    allowSelfRegistration: false,
    availabilityLocked: false,
    availabilityCutoffDay: 4,
    availabilityCutoffTime: '14:30',
  },
};

export function ensurePinnedCeo(list: StaffUser[]): StaffUser[] {
  const normalized = list.map((u) => {
    const isCeo =
      u.id === DEMO_CEO.id ||
      (u.firstName.toLowerCase() === 'maximillian' && u.lastName.toLowerCase() === 'assmann');
    return isCeo
      ? {
          ...u,
          role: 'admin' as const,
          title: 'Geschäftsführer',
          roleLocked: true,
          isActive: true,
        }
      : u;
  });
  const ceo = normalized.find((u) => u.roleLocked) ?? DEMO_CEO;
  return [ceo, ...normalized.filter((u) => u.id !== ceo.id)];
}

export function loadWorkspace(): WorkspaceState {
  const defaultAvail = buildDefaultAvailabilityPlans();
  const currentWeekStart = defaultAvail[0]?.weekStart;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
      const mergedSettings = { ...INITIAL_STATE.settings, ...(parsed.settings || {}) };
      if (mergedSettings.hoursReportEmail.trim().toLowerCase() === 'stunden@m-m.co.at') {
        mergedSettings.hoursReportEmail = 'personal@m-m.co.at';
      }
      mergedSettings.departments = mergedSettings.departments.filter((d) => d.toLowerCase() !== 'hostess');
      if (mergedSettings.departments.length === 0) mergedSettings.departments = [...DEFAULT_DEPARTMENTS];
      const rawStaff = Array.isArray(parsed.staff) ? parsed.staff : INITIAL_STATE.staff;
      const cleanedStaff = ensurePinnedCeo(
        rawStaff.map((u) => {
          const nextDepts = u.departments.filter((d) => d.toLowerCase() !== 'hostess');
          return {
            ...u,
            departments: nextDepts.length ? nextDepts : ['Service'],
          };
        })
      );
      const existingPlans = Array.isArray(parsed.availabilityPlans) ? parsed.availabilityPlans : [];
      const hasCurrentWeekPlans =
        Boolean(currentWeekStart) && existingPlans.some((p) => p.weekStart === currentWeekStart);
      const mergedPlans = hasCurrentWeekPlans ? existingPlans : [...defaultAvail, ...existingPlans];
      const cleanedNotices = Array.isArray(parsed.notices)
        ? parsed.notices.map((n) =>
            n.body.includes('stunden@m-m.co.at')
              ? { ...n, body: n.body.replace(/stunden@m-m\.co\.at/gi, 'personal@m-m.co.at') }
              : n
          )
        : INITIAL_STATE.notices;
      const cleanedAuditLogs = Array.isArray(parsed.auditLogs)
        ? parsed.auditLogs.map((a) =>
            a.details.includes('stunden@m-m.co.at')
              ? { ...a, details: a.details.replace(/stunden@m-m\.co\.at/gi, 'personal@m-m.co.at') }
              : a
          )
        : INITIAL_STATE.auditLogs;

      return {
        ...INITIAL_STATE,
        ...parsed,
        staff: cleanedStaff,
        notices: cleanedNotices,
        availabilityPlans: mergedPlans,
        workerMessages: Array.isArray(parsed.workerMessages)
          ? parsed.workerMessages
          : INITIAL_STATE.workerMessages,
        auditLogs: cleanedAuditLogs,
        checkIns: Array.isArray(parsed.checkIns) ? parsed.checkIns : INITIAL_STATE.checkIns,
        settings: mergedSettings,
      };
    }
  } catch {
    // ignore corrupted local storage
  }
  return { ...INITIAL_STATE, availabilityPlans: defaultAvail };
}

export function saveWorkspace(state: WorkspaceState): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota
  }
}
