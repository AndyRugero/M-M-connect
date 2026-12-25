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

const STORE_KEY = 'mm_connect_workspace_v7';
const LEGACY_STORE_KEY = 'mm_connect_workspace_v6';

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

export const DEMO_ADMIN: StaffUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'andruge70@gmail.com',
  username: 'andy',
  firstName: 'Andy',
  lastName: 'Rugero',
  phone: '+43 676 9781869',
  role: 'admin',
  departments: ['Büro', 'Service', 'Logistik'],
  preferredLanguage: 'de',
  isActive: true,
  twoFactorEnabled: false,
  localPin: '123456',
};

export const DEMO_STAFF: StaffUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'lukas.berger@m-m.co.at',
  username: 'lukas',
  firstName: 'Lukas',
  lastName: 'Berger',
  phone: '+43 660 7654321',
  role: 'staff',
  departments: ['Service', 'Koch', 'Küchenhilfe'],
  preferredLanguage: 'de',
  isActive: true,
  twoFactorEnabled: false,
  localPin: '123456',
};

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
      id: `avail-seed-sophie-${win.weekStartIso}`,
      userId: '33333333-3333-4333-8333-333333333333',
      weekStart: win.weekStartIso,
      availableDates: [d[0], d[1], d[2], d[4], d[5]],
      notes: 'Frühschicht bevorzugt (06:00)',
      updatedAt: nowIso,
    },
    {
      id: `avail-seed-elena-${win.weekStartIso}`,
      userId: '44444444-4444-4444-8444-444444444444',
      weekStart: win.weekStartIso,
      availableDates: [d[2], d[3], d[4], d[5]],
      notes: 'Abend-Events bevorzugt',
      updatedAt: nowIso,
    },
    {
      id: `avail-seed-marko-${win.weekStartIso}`,
      userId: '55555555-5555-4555-8555-555555555555',
      weekStart: win.weekStartIso,
      availableDates: [d[0], d[2], d[4], d[5], d[6]],
      notes: 'Als Fahrer & Aufbau verfügbar',
      updatedAt: nowIso,
    },
  ];
}

const INITIAL_STATE: WorkspaceState = {
  staff: [
    DEMO_ADMIN,
    DEMO_STAFF,
    {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'sophie.gruber@m-m.co.at',
      username: 'sophie',
      firstName: 'Sophie',
      lastName: 'Gruber',
      phone: '+43 660 4829130',
      role: 'staff',
      departments: ['Service', 'Garderobe'],
      preferredLanguage: 'de',
      isActive: true,
      twoFactorEnabled: true,
      localPin: '123456',
    },
    {
      id: '44444444-4444-4444-8444-444444444444',
      email: 'elena.service@m-m.co.at',
      username: 'elena',
      firstName: 'Elena',
      lastName: 'Novak',
      phone: '+43 664 9812233',
      role: 'staff',
      departments: ['Garderobe', 'Service'],
      preferredLanguage: 'de',
      isActive: true,
      twoFactorEnabled: false,
      localPin: '123456',
    },
    {
      id: '55555555-5555-4555-8555-555555555555',
      email: 'marko.logistik@m-m.co.at',
      username: 'marko',
      firstName: 'Marko',
      lastName: 'Kovac',
      phone: '+43 676 4451120',
      role: 'staff',
      departments: ['Logistik', 'Abwasch'],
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
      startTime: '06:00',
      endTimeApprox: '16:00',
      client: 'DO&CO · Abteilung Bäckerei',
      location: 'Dampfmühlgasse 5, 1110 Wien',
      mapsUrl: 'https://maps.google.com/?q=Dampfm%C3%BChlgasse+5,+1110+Wien',
      contactPerson: '',
      contactPhone: '',
      dressCode: 'Kochjacke weiß, Sicherheitsschuhe, Schürze',
      department: 'Küchenhilfe',
      assignedStaffIds: [DEMO_ADMIN.id, DEMO_STAFF.id, '33333333-3333-4333-8333-333333333333'],
      notes: 'Abteilung Bäckerei',
      updatedAt: '2026-12-23T19:00:00Z',
    },
    {
      id: 'sh-3',
      company: 'management',
      date: '2027-01-08',
      startTime: '10:00',
      endTimeApprox: '00:00',
      client: "Walter's Restaurant · DON Catering",
      location: "Walter's Restaurant, Wien",
      mapsUrl: 'https://maps.google.com/?q=Walters+Restaurant+Wien',
      contactPerson: 'Maximilian A.',
      contactPhone: '+43 676 607 51 56',
      contactEmail: 'office@m-m.co.at',
      dressCode: 'Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe',
      department: 'Service',
      assignedStaffIds: [DEMO_ADMIN.id, DEMO_STAFF.id, '44444444-4444-4444-8444-444444444444'],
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
      staffName: 'Andy Rugero',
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
      staffName: 'Lukas Berger',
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
      userId: '33333333-3333-4333-8333-333333333333',
      staffName: 'Sophie Gruber',
      department: 'Service',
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
      staffName: 'Lukas Berger',
      startDate: '2027-01-08',
      endDate: '2027-01-12',
      days: 5,
      reason: 'Winterurlaub im Jänner',
      status: 'pending',
      createdAt: '2026-12-20T10:30:00Z',
    },
    {
      id: 'vac-2',
      userId: '33333333-3333-4333-8333-333333333333',
      staffName: 'Sophie Gruber',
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
      body: 'Kurze Info für dich: Dein Service-Dienst bei M&M Catering GmbH am Samstag, 26.12.2026 startet ab 14:30 Uhr in der Marktstraße 5, 2331 Vösendorf. Ansprechpartner: Maximilian A. (+43 676 607 51 56, office@m-m.co.at).',
      type: 'shift_change',
      mandatoryPopup: true,
      createdAt: '2026-12-23T18:15:00Z',
      createdBy: 'Maximilian A.',
      acknowledgedByIds: ['33333333-3333-4333-8333-333333333333', DEMO_ADMIN.id],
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
  availabilityPlans: buildDefaultAvailabilityPlans(),
  workerMessages: [
    {
      id: 'wmsg-1',
      userId: DEMO_STAFF.id,
      staffName: 'Lukas Berger',
      username: 'lukas',
      category: 'shift_question',
      subject: 'Dienst am Samstag 26.12.',
      body: 'Hallo Büro, ich kann am Samstag auch beim Aufbau um 13:30 Uhr helfen falls noch jemand gebraucht wird.',
      readByAdmin: false,
      createdAt: '2026-12-25T10:15:00Z',
    },
    {
      id: 'wmsg-2',
      userId: '55555555-5555-4555-8555-555555555555',
      staffName: 'Marko Kovac',
      username: 'marko',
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
      details: 'Firmen-Optionen gespeichert (stunden@m-m.co.at · Admin-Only aktiv)',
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
    hoursReportEmail: 'stunden@m-m.co.at',
    logoUrl: '/brand/MM_Connect_Logo_weiss.svg',
    departments: [...DEFAULT_DEPARTMENTS],
    dressCodeTemplates: [...DEFAULT_DRESS_CODES],
    autoSendMonthlyHours: true,
    allowSelfRegistration: false,
    availabilityCutoffDay: 4,
    availabilityCutoffTime: '14:30',
  },
};

export function loadWorkspace(): WorkspaceState {
  const defaultAvail = buildDefaultAvailabilityPlans();
  const currentWeekStart = defaultAvail[0]?.weekStart;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
      const mergedSettings = { ...INITIAL_STATE.settings, ...(parsed.settings || {}) };
      mergedSettings.departments = mergedSettings.departments.filter((d) => d.toLowerCase() !== 'hostess');
      if (mergedSettings.departments.length === 0) mergedSettings.departments = [...DEFAULT_DEPARTMENTS];
      const cleanedStaff = (Array.isArray(parsed.staff) ? parsed.staff : INITIAL_STATE.staff).map((u) => {
        const nextDepts = u.departments.filter((d) => d.toLowerCase() !== 'hostess');
        return { ...u, departments: nextDepts.length ? nextDepts : ['Service'] };
      });
      const existingPlans = Array.isArray(parsed.availabilityPlans) ? parsed.availabilityPlans : [];
      const hasCurrentWeekPlans =
        Boolean(currentWeekStart) && existingPlans.some((p) => p.weekStart === currentWeekStart);
      const mergedPlans = hasCurrentWeekPlans ? existingPlans : [...defaultAvail, ...existingPlans];

      return {
        ...INITIAL_STATE,
        ...parsed,
        staff: cleanedStaff,
        availabilityPlans: mergedPlans,
        workerMessages: Array.isArray(parsed.workerMessages)
          ? parsed.workerMessages
          : INITIAL_STATE.workerMessages,
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : INITIAL_STATE.auditLogs,
        checkIns: Array.isArray(parsed.checkIns) ? parsed.checkIns : INITIAL_STATE.checkIns,
        settings: mergedSettings,
      };
    }

    const legacyRaw = localStorage.getItem(LEGACY_STORE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<WorkspaceState>;
      const existingPlans = Array.isArray(legacy.availabilityPlans) ? legacy.availabilityPlans : [];
      const hasCurrentWeekPlans =
        Boolean(currentWeekStart) && existingPlans.some((p) => p.weekStart === currentWeekStart);
      return {
        ...INITIAL_STATE,
        availabilityPlans: hasCurrentWeekPlans ? existingPlans : [...defaultAvail, ...existingPlans],
        settings: { ...INITIAL_STATE.settings, ...(legacy.settings || {}) },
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
