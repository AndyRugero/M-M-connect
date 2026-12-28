import type { AppLanguage, UserRole } from '@mm/shared';

/**
 * Active companies in M&M Connect per Design-Handbuch (Stand Dez. 2026):
 * - M&M Management GmbH (#2F5D6B, white text)
 * - M&M Catering GmbH   (#B8553A, bold white text)
 * - M&M Foodworks       (#FC6A22, dark #202328 text, never white)
 * Note: M&M Vitalis belongs to the group bar in the logo, not to the app itself.
 */
export type MmCompanyId = 'management' | 'catering' | 'foodworks';

export interface MmCompanyMeta {
  id: MmCompanyId;
  name: string;
  shortName: string;
  color: string;
  textColor: string;
  logoUrl: string;
}

export const MM_COMPANIES: Record<MmCompanyId, MmCompanyMeta> = {
  management: {
    id: 'management',
    name: 'M&M Management GmbH',
    shortName: 'M&M Management',
    color: '#2F5D6B',
    textColor: '#FFFFFF',
    logoUrl: '/brand/firmenlogos/Logo_MM_Management.svg',
  },
  catering: {
    id: 'catering',
    name: 'M&M Catering GmbH',
    shortName: 'M&M Catering',
    color: '#B8553A',
    textColor: '#FFFFFF',
    logoUrl: '/brand/firmenlogos/Logo_MM_Catering.svg',
  },
  foodworks: {
    id: 'foodworks',
    name: 'M&M Foodworks',
    shortName: 'M&M Foodworks',
    color: '#FC6A22',
    textColor: '#202328',
    logoUrl: '/brand/firmenlogos/Logo_MM_Foodworks.svg',
  },
};

export const MM_COMPANY_LIST: MmCompanyMeta[] = [
  MM_COMPANIES.management,
  MM_COMPANIES.catering,
  MM_COMPANIES.foodworks,
];

export interface StaffUser {
  id: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: UserRole;
  /** Optional fixed leadership title (e.g. "Geschäftsführer") */
  title?: string;
  /** When true, the role/title is permanently locked and cannot be edited or deleted */
  roleLocked?: boolean;
  departments: string[];
  preferredLanguage: AppLanguage;
  isActive: boolean;
  twoFactorEnabled: boolean;
  createdAt?: string | null;
  /** Demo/offline numeric PIN stored locally only when backend is offline */
  localPin?: string;
}

export interface ShiftItem {
  id: string;
  company?: MmCompanyId;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTimeApprox: string; // HH:mm
  client: string; // Kunde
  location: string; // Standort / Adresse
  mapsUrl: string;
  contactPerson: string; // Ansprechpartner
  contactPhone: string;
  contactEmail?: string;
  dressCode: string; // Arbeitskleidung
  department: string; // Bereich
  specialTask?: string; // e.g. Fahrer, Aufbau, Abbau
  warningNote?: string; // Important Admin warning notice (⚠️)
  assignedStaffIds: string[];
  notes?: string;
  updatedAt: string;
}

export function resolveMmCompanyId(input: string): MmCompanyId | undefined {
  const norm = input.trim().toLowerCase();
  if (!norm) return undefined;
  for (const c of MM_COMPANY_LIST) {
    if (norm === c.name.toLowerCase() || norm === c.shortName.toLowerCase() || norm === c.id) {
      return c.id;
    }
  }
  return undefined;
}

export type HoursStatus = 'draft' | 'submitted' | 'approved';

export interface HoursEntry {
  id: string;
  company?: MmCompanyId;
  companyName?: string;
  userId: string;
  staffName: string;
  department: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  breakMinutes: number;
  endTime: string; // HH:mm
  location: string;
  notes: string;
  status?: HoursStatus;
  sentToCompany: boolean;
  sentAt?: string;
  approvedAt?: string;
}

export type VacationStatus = 'pending' | 'approved' | 'rejected';

export interface VacationRequest {
  id: string;
  userId: string;
  staffName: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: VacationStatus;
  decisionNote?: string;
  createdAt: string;
}

export type NoticeType = 'shift_change' | 'announcement' | 'warning' | 'reminder';
export type NoticeTargetScope = 'all' | 'staff' | 'department';

export interface MandatoryNotice {
  id: string;
  company?: MmCompanyId;
  title: string;
  body: string;
  type: NoticeType;
  mandatoryPopup: boolean;
  targetScope?: NoticeTargetScope;
  targetUserIds?: string[];
  targetDepartments?: string[];
  createdAt: string;
  createdBy: string;
  acknowledgedByIds: string[];
}

export function isNoticeForUser(
  notice: MandatoryNotice,
  user: Pick<StaffUser, 'id' | 'role' | 'departments'>
): boolean {
  if (user.role === 'admin') return true;
  const scope = notice.targetScope || 'all';
  if (scope === 'staff') {
    const ids = notice.targetUserIds || [];
    return ids.length === 0 || ids.includes(user.id);
  }
  if (scope === 'department') {
    const depts = notice.targetDepartments || [];
    return depts.length === 0 || user.departments.some((d) => depts.includes(d));
  }
  return true;
}

export function getTargetedStaff(notice: MandatoryNotice, activeStaff: StaffUser[]): StaffUser[] {
  const scope = notice.targetScope || 'all';
  if (scope === 'staff') {
    const ids = notice.targetUserIds || [];
    return ids.length ? activeStaff.filter((u) => ids.includes(u.id)) : activeStaff;
  }
  if (scope === 'department') {
    const depts = notice.targetDepartments || [];
    return depts.length
      ? activeStaff.filter((u) => u.departments.some((d) => depts.includes(d)))
      : activeStaff;
  }
  return activeStaff;
}

export interface WeeklyAvailabilityPlan {
  id: string;
  userId: string;
  weekStart: string; // YYYY-MM-DD (Monday of next week)
  availableDates: string[]; // YYYY-MM-DD[]
  notes: string;
  adminUnlocked?: boolean;
  updatedAt: string;
}

export type WorkerMessageCategory = 'note' | 'late_or_sick' | 'shift_question' | 'reminder';

export interface WorkerMessage {
  id: string;
  userId: string;
  staffName: string;
  username: string;
  category: WorkerMessageCategory;
  subject: string;
  body: string;
  readByAdmin: boolean;
  readAt?: string;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  userId?: string | null;
  action: string;
  details: string;
  ipAddress?: string | null;
  timestamp: string;
}

export interface QrCheckInRecord {
  id: string;
  userId: string;
  staffName: string;
  username: string;
  departments: string[];
  shiftLabel?: string;
  verifiedAt: string;
}

export interface CompanySettings {
  companyName: string;
  hoursReportEmail: string;
  logoUrl: string;
  departments: string[];
  dressCodeTemplates: string[];
  autoSendMonthlyHours: boolean;
  allowSelfRegistration: boolean;
  availabilityLocked?: boolean; // Only Admin can close/open next-week availability
  availabilityCutoffDay: number; // 4 = Thursday
  availabilityCutoffTime: string; // '14:30'
}

export function fullName(u: Pick<StaffUser, 'firstName' | 'lastName' | 'username'>): string {
  const n = `${u.firstName} ${u.lastName}`.trim();
  return n || u.username;
}

export function initialsOf(u: Pick<StaffUser, 'firstName' | 'lastName' | 'username'>): string {
  const name = fullName(u);
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}
