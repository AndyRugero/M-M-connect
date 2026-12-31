import { useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  BellRing,
  CalendarCheck2,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  FileText,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  Palmtree,
  Plus,
  QrCode,
  Reply,
  ScanLine,
  ScrollText,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  calculateNetMinutes,
  formatShortDate,
  formatWorkedHours,
  minutesToDecimalHours,
  type AppLanguage,
} from '@mm/shared';
import {
  MM_COMPANIES,
  MM_COMPANY_LIST,
  fullName,
  getTargetedStaff,
  type AuditLogItem,
  type CompanySettings,
  type HoursEntry,
  type MandatoryNotice,
  type MmCompanyId,
  type NoticeTargetScope,
  type NoticeType,
  type QrCheckInRecord,
  type ShiftItem,
  type StaffUser,
  type VacationRequest,
  type WeeklyAvailabilityPlan,
  type WorkerMessage,
} from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import TimePicker24, { isNextDayTime } from '../../components/TimePicker24';
import { localizeDepartment, t } from '../../lib/i18n';
import { openHoursPdfReport, openStaffRosterPdf } from '../../lib/pdfExport';
import { getNextWeekPlanningWindow } from '../Availability/availabilityUtils';
import type { AdminSection, View } from '../Layout/navigation';
import PageHero from '../Layout/PageHero';
import ShiftPlannerSection from './ShiftPlannerSection';
import './AdminView.css';

interface AdminViewProps {
  section: AdminSection;
  me: StaffUser;
  lang: AppLanguage;
  staff: StaffUser[];
  shifts: ShiftItem[];
  hours: HoursEntry[];
  vacations: VacationRequest[];
  notices: MandatoryNotice[];
  workerMessages: WorkerMessage[];
  availabilityPlans: WeeklyAvailabilityPlan[];
  auditLogs: AuditLogItem[];
  checkIns: QrCheckInRecord[];
  settings: CompanySettings;
  onNavigate: (view: View) => void;
  onAddStaff: (input: {
    username: string;
    password?: string;
    email?: string;
    firstName: string;
    lastName: string;
    phone: string;
    role: 'staff' | 'admin';
    departments: string[];
    preferredLanguage: AppLanguage;
  }) => Promise<{ staff: StaffUser; temporaryPassword: string } | { error: string }>;
  onUpdateStaff: (
    staffId: string,
    patch: {
      firstName: string;
      lastName: string;
      username: string;
      email: string;
      phone: string;
      role: 'staff' | 'admin';
      departments: string[];
      isActive: boolean;
    }
  ) => Promise<{ staff: StaffUser } | { error: string }>;
  onToggleStaffDept: (staffId: string, dept: string) => void;
  onToggleStaffActive: (staffId: string) => void;
  onResetStaffPassword: (staffId: string, customPin?: string) => Promise<{ temporaryPassword: string } | { error: string }>;
  onRemoveStaff: (staffId: string) => void;
  onToggleAvailabilityLock: (locked: boolean) => void;
  onOverrideAvailability: (plan: {
    userId: string;
    weekStart: string;
    availableDates: string[];
    notes: string;
    adminUnlocked: boolean;
  }) => void;
  onCreateShift: (shift: Omit<ShiftItem, 'id' | 'updatedAt'>, notifyTeam: boolean) => string | void;
  onUpdateShift: (shiftId: string, patch: Partial<ShiftItem>) => void;
  onDeleteShift: (shiftId: string) => void;
  onUpdateHours: (entryId: string, patch: Partial<HoursEntry>) => void;
  onSendHoursEmail: () => Promise<{ ok: boolean; message: string }>;
  onDecideVacation: (vacationId: string, status: 'approved' | 'rejected', decisionNote?: string) => void;
  onSendNotice: (notice: {
    company?: MmCompanyId;
    title: string;
    body: string;
    type: NoticeType;
    mandatoryPopup: boolean;
    targetScope?: NoticeTargetScope;
    targetUserIds?: string[];
    targetDepartments?: string[];
  }) => void;
  onDeleteNotice: (noticeId: string) => void;
  onMarkWorkerMessageRead: (messageId: string) => void;
  onDeleteWorkerMessage: (messageId: string) => void;
  onVerifyQrToken: (token: string) => Promise<{ valid: boolean; staff?: StaffUser; error?: string }>;
}

export default function AdminView({
  section,
  me,
  lang,
  staff,
  shifts,
  hours,
  vacations,
  notices,
  workerMessages,
  availabilityPlans,
  auditLogs,
  checkIns,
  settings,
  onNavigate,
  onAddStaff,
  onUpdateStaff,
  onToggleStaffDept,
  onToggleStaffActive,
  onResetStaffPassword,
  onRemoveStaff,
  onToggleAvailabilityLock,
  onOverrideAvailability,
  onCreateShift,
  onUpdateShift,
  onDeleteShift,
  onUpdateHours,
  onSendHoursEmail,
  onDecideVacation,
  onSendNotice,
  onDeleteNotice,
  onMarkWorkerMessageRead,
  onDeleteWorkerMessage,
  onVerifyQrToken,
}: AdminViewProps) {
  const planningWindow = useMemo(() => getNextWeekPlanningWindow(new Date()), []);

  // ===== STAFF STATE =====
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPin, setNewPin] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [newRole, setNewRole] = useState<'staff' | 'admin'>('staff');
  const [newDepts, setNewDepts] = useState<string[]>([
    settings.departments[1] || settings.departments[0] || 'Service',
  ]);
  const [staffSearch, setStaffSearch] = useState('');
  const [staffDeptFilter, setStaffDeptFilter] = useState('all');
  const [credentialToast, setCredentialToast] = useState<{ username: string; pin: string; label: string } | null>(null);
  const [staffSuccessToast, setStaffSuccessToast] = useState<string | null>(null);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [qrModalUser, setQrModalUser] = useState<{ user: StaffUser; dataUrl: string } | null>(null);

  // Full Edit Staff Modal state (Name, Username, Email, Phone, Role [locked for Geschäftsführer], Departments, Status)
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<'staff' | 'admin'>('staff');
  const [editDepts, setEditDepts] = useState<string[]>([]);
  const [editActive, setEditActive] = useState(true);
  const [editStaffError, setEditStaffError] = useState<string | null>(null);

  // Mandatory Yes / No Confirmation Modal for PIN change & Delete Mitarbeiter
  const [confirmStaffAction, setConfirmStaffAction] = useState<
    | { type: 'pin'; user: StaffUser }
    | { type: 'delete'; user: StaffUser }
    | null
  >(null);
  const [confirmCustomPin, setConfirmCustomPin] = useState('');
  const [confirmPinError, setConfirmPinError] = useState<string | null>(null);

  // ===== AVAILABILITY OVERRIDE STATE =====
  const [overrideUserId, setOverrideUserId] = useState<string | null>(null);
  const [overrideDates, setOverrideDates] = useState<string[]>([]);
  const [overrideNotes, setOverrideNotes] = useState('');
  const [availToast, setAvailToast] = useState<string | null>(null);

  // ===== HOURS FILTER & EDIT STATE =====
  const [searchQ, setSearchQ] = useState('');
  const [filterDept, setFilterDept] = useState('all');
  const [filterCompany, setFilterCompany] = useState<'all' | MmCompanyId>('all');
  const [filterMonth, setFilterMonth] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'draft' | 'submitted' | 'approved'>('all');
  const [editingHourId, setEditingHourId] = useState<string | null>(null);
  const [editHourStart, setEditHourStart] = useState('');
  const [editHourEnd, setEditHourEnd] = useState('');
  const [editHourBreak, setEditHourBreak] = useState(30);
  const [hoursToast, setHoursToast] = useState<string | null>(null);

  // ===== VACATION DECISION NOTES =====
  const [vacNotes, setVacNotes] = useState<Record<string, string>>({});

  // ===== NOTICES COMPOSER =====
  const [noticeCompany, setNoticeCompany] = useState<'all' | MmCompanyId>('all');
  const [noticeType, setNoticeType] = useState<NoticeType>('announcement');
  const [noticeScope, setNoticeScope] = useState<NoticeTargetScope>('all');
  const [noticeTargetUserIds, setNoticeTargetUserIds] = useState<string[]>([]);
  const [noticeTargetDepts, setNoticeTargetDepts] = useState<string[]>([]);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeMandatory, setNoticeMandatory] = useState(true);
  const [noticeError, setNoticeError] = useState<string | null>(null);

  // ===== QR VERIFIER =====
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState<{ ok: boolean; message: string; staff?: StaffUser } | null>(null);

  // ===== AUDIT SEARCH =====
  const [auditSearch, setAuditSearch] = useState('');

  // ===== COMPUTED DATA =====
  const activeStaff = useMemo(() => staff.filter((u) => u.isActive), [staff]);
  const pendingVacations = useMemo(() => vacations.filter((v) => v.status === 'pending'), [vacations]);

  const weekPlansByUser = useMemo(() => {
    const map = new Map<string, WeeklyAvailabilityPlan>();
    for (const p of availabilityPlans) {
      if (p.weekStart === planningWindow.weekStartIso) map.set(p.userId, p);
    }
    return map;
  }, [availabilityPlans, planningWindow.weekStartIso]);

  const missingAvailStaff = useMemo(
    () => activeStaff.filter((u) => u.role !== 'admin' && !weekPlansByUser.has(u.id)),
    [activeStaff, weekPlansByUser]
  );

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staff.filter((u) => {
      if (staffDeptFilter !== 'all' && !u.departments.includes(staffDeptFilter)) return false;
      if (!q) return true;
      return (
        fullName(u).toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [staff, staffSearch, staffDeptFilter]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const h of hours) {
      if (h.date && h.date.length >= 7) set.add(h.date.slice(0, 7));
    }
    return Array.from(set).sort().reverse();
  }, [hours]);

  const filteredHours = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return hours.filter((h) => {
      if (filterDept !== 'all' && h.department !== filterDept) return false;
      if (filterCompany !== 'all' && h.company !== filterCompany) return false;
      if (filterMonth !== 'all' && !h.date.startsWith(filterMonth)) return false;
      const entryStatus = h.status || (h.sentToCompany ? 'submitted' : 'draft');
      if (filterStatus !== 'all' && entryStatus !== filterStatus) return false;
      if (!q) return true;
      const companyText = (h.companyName || (h.company ? MM_COMPANIES[h.company].name : '')).toLowerCase();
      return (
        h.staffName.toLowerCase().includes(q) ||
        companyText.includes(q) ||
        h.location.toLowerCase().includes(q) ||
        h.date.includes(q) ||
        h.department.toLowerCase().includes(q)
      );
    });
  }, [hours, searchQ, filterDept, filterCompany, filterMonth, filterStatus]);

  const totalFilteredMinutes = filteredHours.reduce(
    (sum, h) => sum + calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes),
    0
  );

  const isOnApprovedVacation = (userId: string, isoDate: string): boolean =>
    vacations.some(
      (v) => v.userId === userId && v.status === 'approved' && isoDate >= v.startDate && isoDate <= v.endDate
    );

  const countVacationShiftConflicts = (v: VacationRequest): number =>
    shifts.filter(
      (s) => s.assignedStaffIds.includes(v.userId) && s.date >= v.startDate && s.date <= v.endDate
    ).length;

  // ===== HANDLERS =====
  const handleCreateStaff = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setStaffError(null);
    let cleanedUsername = newUsername
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 24);
    if (!cleanedUsername) {
      const baseFirst = firstName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 14);
      const baseLast = lastName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 10);
      const base = baseFirst.length >= 2 ? baseFirst : `${baseFirst}${baseLast}`.slice(0, 14) || 'user';
      const taken = new Set(staff.map((u) => u.username.toLowerCase()));
      cleanedUsername = base;
      if (taken.has(cleanedUsername) && baseLast) {
        cleanedUsername = `${base}.${baseLast[0]}`;
      }
      let n = 2;
      while (taken.has(cleanedUsername)) {
        cleanedUsername = `${base}${n}`;
        n += 1;
      }
    }
    const cleanedPin = newPin.replace(/\D/g, '').slice(0, 12);
    if (cleanedPin && cleanedPin.length < 4) {
      setStaffError(lang === 'de' ? 'Zahlen-Passwort muss mindestens 4 Ziffern haben.' : 'Numeric password must be at least 4 digits.');
      return;
    }

    const uniqueDepts = Array.from(new Set(newDepts.filter(Boolean)));
    const finalDepts = uniqueDepts.length > 0 ? uniqueDepts : [settings.departments[0] || 'Service'];

    const res = await onAddStaff({
      username: cleanedUsername,
      password: cleanedPin || undefined,
      email: email.trim() ? email.trim().toLowerCase() : undefined,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      phone: phone.trim(),
      role: newRole,
      departments: finalDepts,
      preferredLanguage: 'de',
    });

    if ('error' in res) {
      setStaffError(res.error);
      return;
    }

    setCredentialToast({
      username: res.staff.username,
      pin: res.temporaryPassword,
      label: lang === 'de' ? 'Konto erstellt' : 'Account created',
    });
    setFirstName('');
    setLastName('');
    setNewUsername('');
    setNewPin('');
    setEmail('');
    setPhone('');
    setNewDepts([settings.departments[1] || settings.departments[0] || 'Service']);
  };

  const openEditStaffModal = (u: StaffUser) => {
    setEditingStaff(u);
    setEditFirstName(u.firstName);
    setEditLastName(u.lastName);
    setEditUsername(u.username);
    setEditEmail(u.email);
    setEditPhone(u.phone || '');
    setEditRole(u.role);
    setEditDepts([...u.departments]);
    setEditActive(u.isActive);
    setEditStaffError(null);
  };

  const handleSaveStaffEdit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingStaff) return;
    setEditStaffError(null);

    if (!editFirstName.trim() || !editLastName.trim()) {
      setEditStaffError(
        lang === 'de' ? 'Bitte Vorname und Nachname eingeben.' : 'Please enter first and last name.'
      );
      return;
    }

    const res = await onUpdateStaff(editingStaff.id, {
      firstName: editFirstName.trim(),
      lastName: editLastName.trim(),
      username: editUsername.trim(),
      email: editEmail.trim(),
      phone: editPhone.trim(),
      role: editingStaff.roleLocked ? editingStaff.role : editRole,
      departments: editDepts.length > 0 ? editDepts : editingStaff.departments,
      isActive: editingStaff.roleLocked ? true : editActive,
    });

    if ('error' in res) {
      setEditStaffError(res.error);
      return;
    }

    setEditingStaff(null);
    setStaffSuccessToast(
      lang === 'de'
        ? `Änderungen für ${fullName(res.staff)} gespeichert.`
        : `Saved changes for ${fullName(res.staff)}.`
    );
    window.setTimeout(() => setStaffSuccessToast(null), 3500);
  };

  const requestResetPinConfirm = (u: StaffUser) => {
    setConfirmCustomPin('');
    setConfirmPinError(null);
    setConfirmStaffAction({ type: 'pin', user: u });
  };

  const requestDeleteStaffConfirm = (u: StaffUser) => {
    if (u.roleLocked || u.id === me.id) return;
    setConfirmStaffAction({ type: 'delete', user: u });
  };

  const handleConfirmYes = async () => {
    if (!confirmStaffAction) return;

    if (confirmStaffAction.type === 'pin') {
      const cleanedPin = confirmCustomPin.replace(/\D/g, '').slice(0, 12);
      if (cleanedPin && cleanedPin.length < 4) {
        setConfirmPinError(
          lang === 'de'
            ? 'Zahlen-PIN muss mindestens 4 Ziffern haben (oder leer lassen für Zufalls-PIN).'
            : 'Numeric PIN must be at least 4 digits (or leave blank to auto-generate).'
        );
        return;
      }
      const targetUser = confirmStaffAction.user;
      const res = await onResetStaffPassword(targetUser.id, cleanedPin || undefined);
      setConfirmStaffAction(null);
      setConfirmCustomPin('');
      setConfirmPinError(null);
      if ('error' in res) {
        setStaffError(res.error);
        return;
      }
      setCredentialToast({
        username: targetUser.username,
        pin: res.temporaryPassword,
        label: lang === 'de' ? 'Neues Zahlen-Passwort' : 'New Numeric Password',
      });
      return;
    }

    if (confirmStaffAction.type === 'delete') {
      const targetUser = confirmStaffAction.user;
      onRemoveStaff(targetUser.id);
      setConfirmStaffAction(null);
      setStaffSuccessToast(
        lang === 'de'
          ? `${fullName(targetUser)} wurde entfernt.`
          : `${fullName(targetUser)} has been deleted.`
      );
      window.setTimeout(() => setStaffSuccessToast(null), 3500);
    }
  };

  const openQrBadge = async (u: StaffUser) => {
    const payload = JSON.stringify({
      type: 'mm_staff_qr',
      userId: u.id,
      username: u.username,
      email: u.email,
      role: u.role,
      departments: u.departments,
      issuedAt: new Date().toISOString(),
    });
    const dataUrl = await QRCode.toDataURL(payload, {
      width: 240,
      margin: 2,
      color: { dark: '#202328', light: '#FFFFFF' },
    });
    setQrModalUser({ user: u, dataUrl });
  };

  const openOverrideEditor = (u: StaffUser) => {
    const existing = weekPlansByUser.get(u.id);
    setOverrideUserId(u.id);
    setOverrideDates(existing ? [...existing.availableDates] : []);
    setOverrideNotes(existing ? existing.notes : '');
  };

  const handleSaveOverride = () => {
    if (!overrideUserId) return;
    onOverrideAvailability({
      userId: overrideUserId,
      weekStart: planningWindow.weekStartIso,
      availableDates: [...overrideDates].sort(),
      notes: overrideNotes.trim(),
      adminUnlocked: true,
    });
    setOverrideUserId(null);
    setAvailToast(lang === 'de' ? 'Verfügbarkeit per Admin-Override gespeichert.' : 'Availability updated via Admin override.');
    window.setTimeout(() => setAvailToast(null), 3000);
  };

  const handleSendAvailabilityReminder = () => {
    const missingIds = missingAvailStaff.map((u) => u.id);
    onSendNotice({
      title:
        lang === 'de'
          ? 'Erinnerung: Verfügbarkeit für nächste Woche bis Do. 14:30 eintragen'
          : 'Reminder: Submit next week availability by Thu 14:30',
      body:
        lang === 'de'
          ? `Bitte trag deine verfügbaren Tage für ${formatShortDate(planningWindow.weekStartIso, 'de')} – ${formatShortDate(planningWindow.weekEndIso, 'de')} spätestens bis Donnerstag ${settings.availabilityCutoffTime} Uhr ein.`
          : `Please submit your available days for ${formatShortDate(planningWindow.weekStartIso, 'en')} – ${formatShortDate(planningWindow.weekEndIso, 'en')} no later than Thursday ${settings.availabilityCutoffTime}.`,
      type: 'reminder',
      mandatoryPopup: true,
      targetScope: missingIds.length > 0 ? 'staff' : 'all',
      targetUserIds: missingIds,
    });
    setAvailToast(
      lang === 'de'
        ? `Erinnerung an ${missingIds.length || activeStaff.length} Mitarbeiter gesendet.`
        : `Reminder sent to ${missingIds.length || activeStaff.length} staff member(s).`
    );
    window.setTimeout(() => setAvailToast(null), 3000);
  };

  const handleExportCsv = () => {
    const header = [
      'Mitarbeiter',
      'Firma',
      'Datum',
      'Beginn',
      'Pause (Min)',
      'Ende',
      'Stunden (Dezimal)',
      'Bereich',
      'Standort',
      'Status',
      'Notizen',
    ];
    const rows = filteredHours.map((h) => {
      const mins = calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes);
      const companyName = h.companyName || (h.company ? MM_COMPANIES[h.company].name : '');
      const status = h.status || (h.sentToCompany ? 'submitted' : 'draft');
      return [
        h.staffName,
        companyName,
        h.date,
        h.startTime,
        String(h.breakMinutes),
        h.endTime,
        String(minutesToDecimalHours(mins)),
        h.department,
        h.location,
        status,
        h.notes,
      ]
        .map((cell) => `"${cell.replace(/"/g, '""')}"`)
        .join(';');
    });
    const csv = '\uFEFF' + [header.join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MM_Connect_Stunden_Export_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendNoticeSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setNoticeError(null);
    if (noticeScope === 'staff' && noticeTargetUserIds.length === 0) {
      setNoticeError(
        lang === 'de'
          ? 'Bitte wähle mindestens einen Mitarbeiter aus.'
          : 'Please select at least one worker.'
      );
      return;
    }
    if (noticeScope === 'department' && noticeTargetDepts.length === 0) {
      setNoticeError(
        lang === 'de'
          ? 'Bitte wähle mindestens ein Team / eine Abteilung aus.'
          : 'Please select at least one team / department.'
      );
      return;
    }
    onSendNotice({
      company: noticeCompany === 'all' ? undefined : noticeCompany,
      title: noticeTitle.trim(),
      body: noticeBody.trim(),
      type: noticeType,
      mandatoryPopup: noticeMandatory,
      targetScope: noticeScope,
      targetUserIds: noticeScope === 'staff' ? noticeTargetUserIds : [],
      targetDepartments: noticeScope === 'department' ? noticeTargetDepts : [],
    });
    setNoticeTitle('');
    setNoticeBody('');
    setNoticeTargetUserIds([]);
    setNoticeTargetDepts([]);
  };

  const handleQrVerifySubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!qrInput.trim()) return;
    const res = await onVerifyQrToken(qrInput.trim());
    if (res.valid && res.staff) {
      setQrResult({
        ok: true,
        staff: res.staff,
        message: lang === 'de' ? 'Ausweis gültig · Check-In erfasst' : 'Badge valid · Check-in recorded',
      });
      setQrInput('');
    } else {
      setQrResult({ ok: false, message: res.error || (lang === 'de' ? 'Ungültiger QR-Code' : 'Invalid QR code') });
    }
  };

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) => l.action.toLowerCase().includes(q) || l.details.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  // ==================== RENDER BY SECTION ====================
  return (
    <div className="mm-admin-stack">
      {/* ==================== 1. OVERVIEW ==================== */}
      {section === 'overview' && (
        <>
          <PageHero
            eyebrow="M&M Unternehmensgruppe · Büro & Leitung"
            title={lang === 'de' ? 'Admin-Übersicht' : 'Admin Overview'}
            context={
              <span>
                {lang === 'de'
                  ? 'Zentrale Steuerung für Team, Verfügbarkeit, Dienstplanung, Stunden-Exporte und Systemregeln.'
                  : 'Central control for team accounts, availability, shift scheduling, hours exports, and rules.'}
              </span>
            }
            stats={[
              { label: lang === 'de' ? 'Aktives Team' : 'Active Staff', value: activeStaff.length },
              { label: lang === 'de' ? 'Geplante Dienste' : 'Scheduled Shifts', value: shifts.length },
              { label: lang === 'de' ? 'Offene Urlaube' : 'Pending Vacations', value: pendingVacations.length },
              { label: lang === 'de' ? 'Fehlende Verfügb.' : 'Missing Avail.', value: missingAvailStaff.length },
            ]}
            actions={
              <button type="button" className="btn btn--orange btn--lg" onClick={() => onNavigate('admin-shifts')}>
                <CalendarPlus size={16} aria-hidden="true" /> {lang === 'de' ? 'Dienst planen' : 'Plan Shift'}
              </button>
            }
          />

          <div className="mm-admin-quick-grid">
            <button type="button" className="mm-admin-quick-card" onClick={() => onNavigate('admin-staff')}>
              <Users size={20} />
              <strong>{t(lang, 'adminStaffTab')}</strong>
              <span>
                {lang === 'de'
                  ? `${staff.length} Konten · Kurzer Benutzername & Zahlen-Passwort`
                  : `${staff.length} accounts · Short username & numeric PIN`}
              </span>
            </button>
            <button type="button" className="mm-admin-quick-card" onClick={() => onNavigate('admin-availability')}>
              <CalendarCheck2 size={20} />
              <strong>{t(lang, 'adminAvailability')}</strong>
              <span>
                {lang === 'de'
                  ? `${missingAvailStaff.length} noch offen · Frist Do. ${settings.availabilityCutoffTime}`
                  : `${missingAvailStaff.length} pending · Cutoff Thu ${settings.availabilityCutoffTime}`}
              </span>
            </button>
            <button type="button" className="mm-admin-quick-card" onClick={() => onNavigate('admin-hours')}>
              <FileText size={20} />
              <strong>{t(lang, 'adminStatsTab')}</strong>
              <span>
                {formatWorkedHours(totalFilteredMinutes)} · CSV &amp; PDF → {settings.hoursReportEmail}
              </span>
            </button>
            <button type="button" className="mm-admin-quick-card" onClick={() => onNavigate('admin-vacations')}>
              <Palmtree size={20} />
              <strong>{t(lang, 'adminVacationTab')}</strong>
              <span>
                {pendingVacations.length} {lang === 'de' ? 'offene Urlaubsanträge prüfen' : 'pending requests to review'}
              </span>
            </button>
            <button type="button" className="mm-admin-quick-card" onClick={() => onNavigate('admin-notices')}>
              <BellRing size={20} />
              <strong>{t(lang, 'adminNotices')}</strong>
              <span>
                {notices.length} {lang === 'de' ? 'Meldungen mit Lesebestätigung' : 'notices with read receipts'}
              </span>
            </button>
            <button type="button" className="mm-admin-quick-card" onClick={() => onNavigate('admin-qr')}>
              <ScanLine size={20} />
              <strong>{t(lang, 'adminQr')}</strong>
              <span>
                {lang === 'de' ? 'Mitarbeiter-Ausweise vor Ort prüfen' : 'Verify staff QR badges on-site'}
              </span>
            </button>
          </div>
        </>
      )}

      {/* ==================== 2. STAFF & ACCOUNTS ==================== */}
      {section === 'staff' && (
        <>
          <PageHero
            eyebrow="M&M Unternehmensgruppe · Admin-Only"
            title={t(lang, 'adminStaffTab')}
            context={
              <span>
                {lang === 'de'
                  ? 'Nur Admins erstellen Konten mit kurzem Benutzernamen & Zahlen-Passwort.'
                  : 'Only Admins create accounts with a short username and numeric password.'}
              </span>
            }
            stats={[
              { label: lang === 'de' ? 'Aktiv' : 'Active', value: activeStaff.length },
              { label: lang === 'de' ? 'Inaktiv' : 'Inactive', value: staff.length - activeStaff.length },
              { label: '2FA Aktiv', value: staff.filter((s) => s.twoFactorEnabled).length },
              { label: lang === 'de' ? 'Bereiche' : 'Departments', value: settings.departments.length },
            ]}
            actions={
              <button
                type="button"
                className="btn btn--secondary btn--lg"
                onClick={() => openStaffRosterPdf({ staff, settings, lang })}
              >
                <FileText size={15} aria-hidden="true" /> {lang === 'de' ? 'Team-Liste PDF' : 'Staff List PDF'}
              </button>
            }
          />

          {credentialToast && (
            <div className="ui-alert ui-alert--success" role="status" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={18} />
                <strong>{credentialToast.label}:</strong> {lang === 'de' ? 'Benutzername' : 'Username'}:{' '}
                <code>{credentialToast.username}</code> · {lang === 'de' ? 'Zahlen-Passwort' : 'Numeric PIN'}:{' '}
                <code style={{ letterSpacing: '0.15em', fontSize: 15 }}>{credentialToast.pin}</code>
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => navigator.clipboard?.writeText(`${credentialToast.username} / ${credentialToast.pin}`)}
                >
                  <Copy size={13} /> {lang === 'de' ? 'Kopieren' : 'Copy'}
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setCredentialToast(null)}>
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {staffSuccessToast && (
            <div className="ui-alert ui-alert--success" role="status" style={{ justifyContent: 'space-between', gap: 10 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} />
                <strong>{staffSuccessToast}</strong>
              </span>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setStaffSuccessToast(null)}>
                <X size={14} />
              </button>
            </div>
          )}

          {staffError && (
            <div className="ui-alert ui-alert--danger" role="alert">
              <span>{staffError}</span>
            </div>
          )}

          <section className="card">
            <div className="ui-card-head">
              <div>
                <h2 className="ui-section-title">
                  {lang === 'de' ? 'Neues Mitarbeiterkonto anlegen' : 'Create Employee Account'}
                </h2>
                <span className="ui-caption">
                  {lang === 'de'
                    ? 'Kurzer Benutzername + Zahlen-Passwort (leer lassen = automatische 6-stellige Zahl)'
                    : 'Short username + numeric password (leave blank to auto-generate 6-digit number)'}
                </span>
              </div>
              <span className="badge badge--ink">
                <Lock size={12} /> {settings.allowSelfRegistration ? 'Self-Reg AN' : 'Admin-Only'}
              </span>
            </div>
            <form
              onSubmit={handleCreateStaff}
              style={{
                padding: 'var(--space-5) var(--space-6)',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: 12,
                }}
              >
                <input
                  className="ui-input"
                  required
                  placeholder={lang === 'de' ? 'Vorname' : 'First name'}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
                <input
                  className="ui-input"
                  required
                  placeholder={lang === 'de' ? 'Nachname' : 'Last name'}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
                <input
                  className="ui-input"
                  maxLength={24}
                  placeholder={lang === 'de' ? 'Benutzername (optional)' : 'Username (optional)'}
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value.replace(/[^a-zA-Z0-9._-]/g, ''))}
                />
                <input
                  className="ui-input"
                  inputMode="numeric"
                  maxLength={12}
                  placeholder={lang === 'de' ? 'Zahlen-PIN (optional)' : 'Numeric PIN (optional)'}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 12))}
                />
                <input
                  className="ui-input"
                  type="email"
                  placeholder={lang === 'de' ? 'E-Mail (optional)' : 'Email (optional)'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <input
                  className="ui-input"
                  placeholder={lang === 'de' ? 'Telefon (optional)' : 'Phone (optional)'}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              {/* Multi-Role Picker (Role 1, Role 2, Role 3...) + Account Type + Create */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'flex-end',
                  gap: 12,
                }}
              >
                {newDepts.map((deptVal, idx) => (
                  <div
                    key={idx}
                    className="mm-auth-field"
                    style={{ minWidth: 190, flex: '0 1 220px' }}
                  >
                    <label>
                      {lang === 'de' ? `Rolle / Bereich ${idx + 1}` : `Role ${idx + 1}`}
                    </label>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <select
                        className="ui-select"
                        style={{ width: '100%' }}
                        value={deptVal}
                        onChange={(e) =>
                          setNewDepts((prev) =>
                            prev.map((item, i) => (i === idx ? e.target.value : item))
                          )
                        }
                      >
                        {settings.departments.map((d) => (
                          <option key={d} value={d}>
                            {localizeDepartment(d, lang)}
                          </option>
                        ))}
                      </select>
                      {idx > 0 && (
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          aria-label={lang === 'de' ? 'Rolle entfernen' : 'Remove role'}
                          onClick={() =>
                            setNewDepts((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {newDepts.length < settings.departments.length && (
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => {
                      const nextUnused =
                        settings.departments.find((d) => !newDepts.includes(d)) ||
                        settings.departments[0] ||
                        'Service';
                      setNewDepts((prev) => [...prev, nextUnused]);
                    }}
                  >
                    <Plus size={14} />{' '}
                    {lang === 'de' ? 'Weitere Rollen' : 'More role options'}
                  </button>
                )}

                <div className="mm-auth-field" style={{ minWidth: 170, flex: '0 1 200px' }}>
                  <label>{lang === 'de' ? 'Konto-Typ' : 'Account Type'}</label>
                  <select
                    className="ui-select"
                    style={{ width: '100%' }}
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as 'staff' | 'admin')}
                  >
                    <option value="staff">Mitarbeiter</option>
                    <option value="admin">Administration (Büro)</option>
                  </select>
                </div>

                <button type="submit" className="btn btn--primary" style={{ marginLeft: 'auto' }}>
                  <Plus size={15} /> {lang === 'de' ? 'Anlegen' : 'Create'}
                </button>
              </div>
            </form>
          </section>

          <section className="card">
            <div className="ui-card-head" style={{ flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 className="ui-section-title">{lang === 'de' ? 'Mitarbeiterverzeichnis' : 'Staff Directory'}</h2>
                <span className="ui-caption">
                  {filteredStaff.length} / {staff.length} {lang === 'de' ? 'Konten' : 'accounts'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={14}
                    style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                  />
                  <input
                    className="ui-input"
                    style={{ paddingLeft: 32, height: 34, width: 210 }}
                    placeholder={lang === 'de' ? 'Name oder Benutzername…' : 'Name or username…'}
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                  />
                </div>
                <select
                  className="ui-select"
                  style={{ height: 34 }}
                  value={staffDeptFilter}
                  onChange={(e) => setStaffDeptFilter(e.target.value)}
                >
                  <option value="all">{lang === 'de' ? 'Alle Bereiche' : 'All Departments'}</option>
                  {settings.departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ padding: 'var(--space-5) var(--space-6)', overflowX: 'auto' }}>
              <table className="ui-table ui-table--stack">
                <thead>
                  <tr>
                    <th>{lang === 'de' ? 'Mitarbeiter' : 'Employee'}</th>
                    <th>{lang === 'de' ? 'Rolle & Status' : 'Role & Status'}</th>
                    <th>{lang === 'de' ? 'Bereiche (Klick zum Umschalten)' : 'Departments (click to toggle)'}</th>
                    <th style={{ textAlign: 'right' }}>{lang === 'de' ? 'Aktionen' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStaff.map((u) => {
                    const isLockedCeo = Boolean(u.roleLocked);
                    return (
                      <tr key={u.id} className={isLockedCeo ? 'mm-staff-row-ceo' : ''}>
                        <td data-label="Mitarbeiter">
                          <button
                            type="button"
                            className="mm-staff-editable-cell"
                            onClick={() => openEditStaffModal(u)}
                            title={lang === 'de' ? 'Klicken zum Bearbeiten (Name, E-Mail, Tel.)' : 'Click to edit (Name, Email, Phone)'}
                          >
                            <div>
                              <strong>{fullName(u)}</strong>{' '}
                              <code style={{ fontSize: 11.5, opacity: 0.8 }}>@{u.username}</code>
                              <span className="mm-staff-edit-hint">
                                <Edit3 size={11} aria-hidden="true" />
                              </span>
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              {u.email} {u.phone ? `· ${u.phone}` : ''} {u.twoFactorEnabled ? '· 2FA ✓' : ''}
                            </div>
                          </button>
                        </td>
                        <td data-label="Status">
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                            {isLockedCeo ? (
                              <span
                                className="badge mm-ceo-role-badge"
                                title={
                                  lang === 'de'
                                    ? 'Feste Rolle · nicht änderbar'
                                    : 'Fixed role · cannot be edited'
                                }
                              >
                                <Lock size={11} aria-hidden="true" />
                                {u.title || 'Geschäftsführer'}
                              </span>
                            ) : (
                              <span className={`badge ${u.role === 'admin' ? 'badge--ink' : 'badge--neutral'}`}>
                                {u.role === 'admin' ? 'Admin' : 'Mitarbeiter'}
                              </span>
                            )}
                            <span className={`badge ${u.isActive ? 'badge--success' : 'badge--danger'}`}>
                              {u.isActive ? (lang === 'de' ? 'Aktiv' : 'Active') : lang === 'de' ? 'Gesperrt' : 'Inactive'}
                            </span>
                          </div>
                        </td>
                        <td data-label="Bereiche">
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                            {settings.departments.map((dept) => {
                              const active = u.departments.includes(dept);
                              return (
                                <button
                                  key={dept}
                                  type="button"
                                  onClick={() => onToggleStaffDept(u.id, dept)}
                                  className={`chip ${active ? 'is-active' : ''}`}
                                  aria-pressed={active}
                                  style={{ height: 26, padding: '0 9px', fontSize: 11.5 }}
                                >
                                  {dept}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td data-label="Aktionen">
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              title={lang === 'de' ? 'Bearbeiten (Name, E-Mail, Telefon)' : 'Edit (Name, Email, Phone)'}
                              onClick={() => openEditStaffModal(u)}
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              title="QR Badge"
                              onClick={() => openQrBadge(u)}
                            >
                              <QrCode size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              title={lang === 'de' ? 'Login-PIN ändern' : 'Change login PIN'}
                              onClick={() => requestResetPinConfirm(u)}
                            >
                              <KeyRound size={13} />
                            </button>
                            {u.id !== me.id && !isLockedCeo && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn--secondary btn--sm"
                                  title={u.isActive ? (lang === 'de' ? 'Sperren' : 'Deactivate') : lang === 'de' ? 'Aktivieren' : 'Activate'}
                                  onClick={() => onToggleStaffActive(u.id)}
                                >
                                  {u.isActive ? <UserX size={13} /> : <UserCheck size={13} />}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--secondary btn--sm mm-btn-danger-icon"
                                  title={lang === 'de' ? 'Mitarbeiter löschen' : 'Delete employee'}
                                  onClick={() => requestDeleteStaffConfirm(u)}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* ==================== 3. NEXT-WEEK AVAILABILITY MATRIX ==================== */}
      {section === 'availability' && (
        <>
          <PageHero
            eyebrow="M&M Unternehmensgruppe · Dienstplanung"
            title={lang === 'de' ? 'Verfügbarkeit nächste Woche' : 'Next-Week Availability'}
            context={
              <span>
                {formatShortDate(planningWindow.weekStartIso, lang)} – {formatShortDate(planningWindow.weekEndIso, lang)} ·{' '}
                {settings.availabilityLocked
                  ? lang === 'de'
                    ? 'Vom Büro geschlossen (nur Admin kann öffnen)'
                    : 'Closed by office (only Admin can open)'
                  : lang === 'de'
                    ? 'Offen für Mitarbeiter (nur Admin kann schließen)'
                    : 'Open for workers (only Admin can close)'}
              </span>
            }
            stats={[
              {
                label: lang === 'de' ? 'Eingetragen' : 'Submitted',
                value: `${activeStaff.length - missingAvailStaff.length} / ${activeStaff.length}`,
              },
              { label: lang === 'de' ? 'Noch offen' : 'Missing', value: missingAvailStaff.length },
              {
                label: lang === 'de' ? 'Eingabe-Status' : 'Submission Status',
                value: settings.availabilityLocked
                  ? lang === 'de'
                    ? 'Geschlossen'
                    : 'Closed'
                  : lang === 'de'
                    ? 'Offen'
                    : 'Open',
              },
            ]}
            actions={
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className={`btn ${settings.availabilityLocked ? 'btn--primary' : 'btn--ink'}`}
                  onClick={() => {
                    const nextLocked = !settings.availabilityLocked;
                    onToggleAvailabilityLock(nextLocked);
                    setAvailToast(
                      nextLocked
                        ? lang === 'de'
                          ? 'Verfügbarkeit für Mitarbeiter geschlossen.'
                          : 'Availability closed for workers.'
                        : lang === 'de'
                          ? 'Verfügbarkeit für Mitarbeiter geöffnet.'
                          : 'Availability opened for workers.'
                    );
                    window.setTimeout(() => setAvailToast(null), 3200);
                  }}
                >
                  {settings.availabilityLocked ? (
                    <>
                      <Unlock size={15} /> {lang === 'de' ? 'Verfügbarkeit öffnen' : 'Open Availability'}
                    </>
                  ) : (
                    <>
                      <Lock size={15} /> {lang === 'de' ? 'Verfügbarkeit schließen' : 'Close Availability'}
                    </>
                  )}
                </button>
                <button type="button" className="btn btn--orange" onClick={handleSendAvailabilityReminder}>
                  <BellRing size={15} /> {lang === 'de' ? `Erinnerung senden (${missingAvailStaff.length})` : `Send Reminder (${missingAvailStaff.length})`}
                </button>
              </div>
            }
          />

          {availToast && (
            <div className="ui-alert ui-alert--success" role="status">
              <CheckCircle2 size={16} /> <span>{availToast}</span>
            </div>
          )}

          <section className="card">
            <div className="ui-card-head">
              <div>
                <h2 className="ui-section-title">{lang === 'de' ? 'Team-Matrix (Mo–So)' : 'Team Matrix (Mon–Sun)'}</h2>
                <span className="ui-caption">
                  {lang === 'de'
                    ? 'Klicke auf "Override", um nach Donnerstag 14:30 Uhr Änderungen fürs Büro einzutragen.'
                    : 'Click "Override" to update availability after Thursday 14:30 on behalf of staff.'}
                </span>
              </div>
            </div>
            <div style={{ padding: 'var(--space-5) var(--space-6)', overflowX: 'auto' }}>
              <table className="ui-table ui-table--stack">
                <thead>
                  <tr>
                    <th>{lang === 'de' ? 'Mitarbeiter' : 'Employee'}</th>
                    {planningWindow.weekDates.map((iso) => (
                      <th key={iso} style={{ textAlign: 'center' }}>
                        {formatShortDate(iso, lang).replace(/ \d{4}$/, '')}
                      </th>
                    ))}
                    <th>{lang === 'de' ? 'Notiz' : 'Notes'}</th>
                    <th style={{ textAlign: 'right' }}>Admin</th>
                  </tr>
                </thead>
                <tbody>
                  {activeStaff.map((u) => {
                    const plan = weekPlansByUser.get(u.id);
                    return (
                      <tr key={u.id}>
                        <td data-label="Mitarbeiter">
                          <strong>{fullName(u)}</strong>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {u.departments.slice(0, 3).join(' · ')}
                          </div>
                        </td>
                        {planningWindow.weekDates.map((iso) => {
                          const vac = isOnApprovedVacation(u.id, iso);
                          const ok = plan?.availableDates.includes(iso);
                          return (
                            <td key={iso} data-label={iso} style={{ textAlign: 'center' }}>
                              {vac ? (
                                <span className="mm-avail-matrix-badge mm-avail-matrix-badge--vac">Urlaub</span>
                              ) : ok ? (
                                <span className="mm-avail-matrix-badge mm-avail-matrix-badge--ok">✓</span>
                              ) : (
                                <span className="mm-avail-matrix-badge mm-avail-matrix-badge--no">–</span>
                              )}
                            </td>
                          );
                        })}
                        <td data-label="Notiz">
                          {plan ? (
                            <span style={{ fontSize: 12.5 }}>{plan.notes || '—'}</span>
                          ) : (
                            <span className="badge badge--warning">
                              {lang === 'de' ? 'Noch nicht eingetragen' : 'Not submitted'}
                            </span>
                          )}
                        </td>
                        <td data-label="Admin" style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => openOverrideEditor(u)}
                          >
                            <Unlock size={13} /> Override
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Admin Override Editor Panel */}
          {overrideUserId && (
            <section className="card">
              <div className="ui-card-head">
                <div>
                  <h2 className="ui-section-title">
                    Admin-Override: {fullName(staff.find((s) => s.id === overrideUserId) || me)}
                  </h2>
                  <span className="ui-caption">
                    {formatShortDate(planningWindow.weekStartIso, lang)} – {formatShortDate(planningWindow.weekEndIso, lang)}
                  </span>
                </div>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setOverrideUserId(null)}>
                  <X size={15} />
                </button>
              </div>
              <div style={{ padding: 'var(--space-5) var(--space-6)', display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {planningWindow.weekDates.map((iso) => {
                    const selected = overrideDates.includes(iso);
                    return (
                      <button
                        key={iso}
                        type="button"
                        className={`btn btn--sm ${selected ? 'btn--primary' : 'btn--secondary'}`}
                        onClick={() =>
                          setOverrideDates((prev) =>
                            prev.includes(iso) ? prev.filter((d) => d !== iso) : [...prev, iso]
                          )
                        }
                      >
                        {selected && <Check size={13} />} {formatShortDate(iso, lang)}
                      </button>
                    );
                  })}
                </div>
                <input
                  className="ui-input"
                  placeholder={lang === 'de' ? 'Notiz fürs Büro…' : 'Office note…'}
                  value={overrideNotes}
                  onChange={(e) => setOverrideNotes(e.target.value)}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn--secondary" onClick={() => setOverrideUserId(null)}>
                    {lang === 'de' ? 'Abbrechen' : 'Cancel'}
                  </button>
                  <button type="button" className="btn btn--orange" onClick={handleSaveOverride}>
                    <Check size={14} /> {lang === 'de' ? 'Override speichern' : 'Save Override'}
                  </button>
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {/* ==================== 4. SHIFT PLANNING (2 MODES: SINGLE WORKER + CATERING DAY) ==================== */}
      {section === 'shifts' && (
        <ShiftPlannerSection
          me={me}
          lang={lang}
          staff={staff}
          shifts={shifts}
          vacations={vacations}
          availabilityPlans={availabilityPlans}
          settings={settings}
          onCreateShift={onCreateShift}
          onUpdateShift={onUpdateShift}
          onDeleteShift={onDeleteShift}
          onSendNotice={onSendNotice}
        />
      )}

      {/* ==================== 5. HOURS & EXPORTS ==================== */}
      {section === 'hours' && (
        <>
          <PageHero
            eyebrow="M&M Unternehmensgruppe · Abrechnung"
            title={t(lang, 'adminStatsTab')}
            context={
              <span>
                {lang === 'de' ? 'Gefilterte Summe:' : 'Filtered Total:'}{' '}
                <strong>
                  {formatWorkedHours(totalFilteredMinutes)} ({minutesToDecimalHours(totalFilteredMinutes)} h)
                </strong>{' '}
                · {settings.hoursReportEmail}
              </span>
            }
            actions={
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn--secondary" onClick={handleExportCsv}>
                  <Download size={14} /> {t(lang, 'exportCsv')}
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() =>
                    openHoursPdfReport({
                      hours: filteredHours,
                      settings,
                      lang,
                      periodLabel: filterMonth === 'all' ? (lang === 'de' ? 'Alle Monate' : 'All Months') : filterMonth,
                    })
                  }
                >
                  <FileText size={14} /> {t(lang, 'exportPdf')}
                </button>
                <button
                  type="button"
                  className="btn btn--orange"
                  onClick={async () => {
                    const res = await onSendHoursEmail();
                    setHoursToast(res.message);
                    window.setTimeout(() => setHoursToast(null), 3500);
                  }}
                >
                  <Mail size={14} /> {lang === 'de' ? 'An Büro mailen' : 'Email Office'}
                </button>
              </div>
            }
          />

          {hoursToast && (
            <div className="ui-alert ui-alert--success" role="status">
              <CheckCircle2 size={16} /> <span>{hoursToast}</span>
            </div>
          )}

          <section className="card">
            <div style={{ padding: 'var(--space-5) var(--space-6)', display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ position: 'relative', flex: '1 1 200px' }}>
                <Search
                  size={15}
                  style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                />
                <input
                  className="ui-input"
                  style={{ paddingLeft: 38, width: '100%' }}
                  placeholder={lang === 'de' ? 'Nach Name, Datum oder Ort suchen…' : 'Search by person, date, location…'}
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                />
              </div>
              <select
                className="ui-select"
                value={filterCompany}
                onChange={(e) => setFilterCompany(e.target.value as 'all' | MmCompanyId)}
              >
                <option value="all">{lang === 'de' ? 'Alle Firmen' : 'All Companies'}</option>
                {MM_COMPANY_LIST.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select className="ui-select" value={filterDept} onChange={(e) => setFilterDept(e.target.value)}>
                <option value="all">{lang === 'de' ? 'Alle Bereiche' : 'All Departments'}</option>
                {settings.departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select className="ui-select" value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)}>
                <option value="all">{lang === 'de' ? 'Alle Monate' : 'All Months'}</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                className="ui-select"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as 'all' | 'draft' | 'submitted' | 'approved')}
              >
                <option value="all">Status: {lang === 'de' ? 'Alle' : 'All'}</option>
                <option value="draft">{lang === 'de' ? 'Offen' : 'Draft'}</option>
                <option value="submitted">{lang === 'de' ? 'Gesendet' : 'Submitted'}</option>
                <option value="approved">{lang === 'de' ? 'Freigegeben' : 'Approved'}</option>
              </select>
            </div>

            <div style={{ padding: '0 var(--space-6) var(--space-6)', overflowX: 'auto' }}>
              <table className="ui-table ui-table--stack">
                <thead>
                  <tr>
                    <th>{lang === 'de' ? 'Person' : 'Person'}</th>
                    <th>{t(lang, 'company')}</th>
                    <th>{t(lang, 'date')}</th>
                    <th>{t(lang, 'time')}</th>
                    <th>{lang === 'de' ? 'Netto' : 'Net'}</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Admin</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHours.map((h) => {
                    const mins = calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes);
                    const status = h.status || (h.sentToCompany ? 'submitted' : 'draft');
                    const isEditing = editingHourId === h.id;
                    return (
                      <tr key={h.id}>
                        <td data-label="Person">
                          <strong>{h.staffName}</strong>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{h.department}</div>
                        </td>
                        <td data-label="Firma">
                          {h.company ? (
                            <CompanyBadge company={h.company} short />
                          ) : (
                            <span className="badge badge--neutral">{renderMmText(h.companyName || '—')}</span>
                          )}
                        </td>
                        <td data-label="Datum">{formatShortDate(h.date, lang)}</td>
                        <td data-label="Zeit">
                          {isEditing ? (
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                              <div style={{ width: 120 }}>
                                <TimePicker24
                                  compact
                                  value={editHourStart}
                                  onChange={setEditHourStart}
                                  lang={lang}
                                />
                              </div>
                              <div style={{ width: 146 }}>
                                <TimePicker24
                                  compact
                                  value={editHourEnd}
                                  onChange={setEditHourEnd}
                                  compareStartTime={editHourStart}
                                  lang={lang}
                                />
                              </div>
                              <input
                                className="ui-input"
                                type="number"
                                min={0}
                                max={240}
                                style={{ width: 64, height: 32, padding: '0 6px' }}
                                value={editHourBreak}
                                onChange={(e) => setEditHourBreak(Number(e.target.value))}
                              />
                            </div>
                          ) : (
                            <>
                              {h.startTime}–{h.endTime} Uhr ({h.breakMinutes}m)
                              {isNextDayTime(h.startTime, h.endTime) && (
                                <span className="mm-tp-nextday" style={{ marginLeft: 6 }}>
                                  {lang === 'de' ? '+1 Tag' : '+1 day'}
                                </span>
                              )}
                            </>
                          )}
                        </td>
                        <td data-label="Netto">
                          <strong>{formatWorkedHours(mins)}</strong> ({minutesToDecimalHours(mins)} h)
                        </td>
                        <td data-label="Status">
                          <span
                            className={`badge ${
                              status === 'approved'
                                ? 'badge--success'
                                : status === 'submitted'
                                  ? 'badge--warning'
                                  : 'badge--neutral'
                            }`}
                          >
                            {status === 'approved'
                              ? lang === 'de'
                                ? 'Freigegeben'
                                : 'Approved'
                              : status === 'submitted'
                                ? lang === 'de'
                                  ? 'Gesendet'
                                  : 'Submitted'
                                : lang === 'de'
                                  ? 'Offen'
                                  : 'Draft'}
                          </span>
                        </td>
                        <td data-label="Admin">
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  className="btn btn--primary btn--sm"
                                  onClick={() => {
                                    onUpdateHours(h.id, {
                                      startTime: editHourStart,
                                      endTime: editHourEnd,
                                      breakMinutes: editHourBreak,
                                    });
                                    setEditingHourId(null);
                                  }}
                                >
                                  <Check size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--sm"
                                  onClick={() => setEditingHourId(null)}
                                >
                                  <X size={13} />
                                </button>
                              </>
                            ) : (
                              <>
                                {status !== 'approved' && (
                                  <button
                                    type="button"
                                    className="btn btn--primary btn--sm"
                                    onClick={() => onUpdateHours(h.id, { status: 'approved', sentToCompany: true })}
                                  >
                                    <Check size={13} /> {t(lang, 'approve')}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="btn btn--secondary btn--sm"
                                  onClick={() => {
                                    setEditingHourId(h.id);
                                    setEditHourStart(h.startTime);
                                    setEditHourEnd(h.endTime);
                                    setEditHourBreak(h.breakMinutes);
                                  }}
                                >
                                  <Edit3 size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* ==================== 6. VACATIONS ==================== */}
      {section === 'vacations' && (
        <>
          <PageHero
            eyebrow="M&M Unternehmensgruppe · Urlaubsverwaltung"
            title={t(lang, 'adminVacationTab')}
            context={
              <span>
                {lang === 'de'
                  ? 'Urlaubsanträge mit automatischer Dienst-Konfliktprüfung freigeben oder ablehnen.'
                  : 'Approve or decline vacation requests with automatic shift overlap detection.'}
              </span>
            }
            stats={[
              { label: lang === 'de' ? 'Offen' : 'Pending', value: pendingVacations.length },
              {
                label: lang === 'de' ? 'Freigegeben' : 'Approved',
                value: vacations.filter((v) => v.status === 'approved').length,
              },
            ]}
          />

          <section className="card">
            <div className="ui-card-head">
              <div>
                <h2 className="ui-section-title">{lang === 'de' ? 'Urlaubsanträge' : 'Vacation Requests'}</h2>
                <span className="ui-caption">{vacations.length} {lang === 'de' ? 'Einträge' : 'requests'}</span>
              </div>
            </div>
            <div className="mm-list-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {vacations.map((v) => {
                const conflicts = countVacationShiftConflicts(v);
                return (
                  <div
                    key={v.id}
                    className="mm-detail-box"
                    style={{ gap: 10, padding: 'var(--space-4) var(--space-5)' }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <strong style={{ display: 'block', fontSize: 15, color: 'var(--text-strong)' }}>{v.staffName}</strong>
                        <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                          {formatShortDate(v.startDate, lang)} – {formatShortDate(v.endDate, lang)} ({v.days}d) · {v.reason}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        {conflicts > 0 && v.status === 'pending' && (
                          <span className="badge badge--danger">
                            <AlertTriangle size={12} /> {conflicts}{' '}
                            {lang === 'de' ? 'Dienst-Konflikt(e)' : 'shift conflict(s)'}
                          </span>
                        )}
                        {v.status !== 'pending' && (
                          <span className={`badge ${v.status === 'approved' ? 'badge--success' : 'badge--danger'}`}>
                            {v.status === 'approved' ? t(lang, 'statusApproved') : t(lang, 'statusRejected')}
                          </span>
                        )}
                      </div>
                    </div>

                    {v.decisionNote && v.status !== 'pending' && (
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                        <strong>Admin:</strong> {v.decisionNote}
                      </div>
                    )}

                    {v.status === 'pending' && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                        <input
                          className="ui-input"
                          style={{ flex: '1 1 220px', height: 36 }}
                          placeholder={lang === 'de' ? 'Optionale Admin-Notiz an Mitarbeiter…' : 'Optional Admin note…'}
                          value={vacNotes[v.id] || ''}
                          onChange={(e) => setVacNotes((prev) => ({ ...prev, [v.id]: e.target.value }))}
                        />
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => onDecideVacation(v.id, 'approved', vacNotes[v.id])}
                        >
                          <Check size={14} /> {t(lang, 'approve')}
                        </button>
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={() => onDecideVacation(v.id, 'rejected', vacNotes[v.id])}
                        >
                          <X size={14} /> {t(lang, 'reject')}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* ==================== 7. NOTICES & MANDATORY POP-UPS ==================== */}
      {section === 'notices' && (
        <>
          <PageHero
            eyebrow="M&M Unternehmensgruppe · Kommunikation"
            title={t(lang, 'adminNotices')}
            context={
              <span>
                {lang === 'de'
                  ? 'Meldungen & Warnungen gezielt senden sowie alle Notizen deiner Mitarbeiter direkt hier lesen.'
                  : 'Send targeted notices & warnings and read all notes sent by your workers right here.'}
              </span>
            }
            stats={[
              {
                label: lang === 'de' ? 'Ungelesene Mitarbeiter-Notizen' : 'Unread Worker Notes',
                value: workerMessages.filter((m) => !m.readByAdmin).length,
              },
              {
                label: lang === 'de' ? 'Mitarbeiter-Notizen' : 'Worker Notes',
                value: workerMessages.length,
              },
              {
                label: lang === 'de' ? 'Gesendete Meldungen' : 'Sent Notices',
                value: notices.length,
              },
            ]}
          />

          {/* INBOX: Notes sent by My Workers (Direct Messages + Availability Notes) */}
          <section className="card">
            <div className="ui-card-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <MessageSquare size={18} aria-hidden="true" />
                <div>
                  <h2 className="ui-section-title">
                    {lang === 'de' ? 'Notizen meiner Mitarbeiter (Posteingang)' : 'Notes from My Workers (Inbox)'}
                  </h2>
                  <span className="ui-caption">
                    {lang === 'de'
                      ? 'Alle direkten Nachrichten deiner Mitarbeiter — mit 1-Klick-Antwort als Pop-Up'
                      : 'All direct notes sent by your workers — click Reply to respond directly'}
                  </span>
                </div>
              </div>
              <span className={`badge ${workerMessages.some((m) => !m.readByAdmin) ? 'badge--warning' : 'badge--success'}`}>
                {workerMessages.filter((m) => !m.readByAdmin).length}{' '}
                {lang === 'de' ? 'ungelesen' : 'unread'}
              </span>
            </div>

            <div className="mm-list-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {workerMessages.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                  {lang === 'de'
                    ? 'Aktuell keine direkten Notizen von Mitarbeitern.'
                    : 'No direct notes from workers yet.'}
                </p>
              ) : (
                workerMessages.map((m) => {
                  const catLabel =
                    m.category === 'late_or_sick'
                      ? lang === 'de'
                        ? 'Verspätung / Krank'
                        : 'Late / Sick'
                      : m.category === 'shift_question'
                        ? lang === 'de'
                          ? 'Dienst-Frage'
                          : 'Shift Question'
                        : m.category === 'reminder'
                          ? lang === 'de'
                            ? 'Erinnerung'
                            : 'Reminder'
                          : lang === 'de'
                            ? 'Notiz'
                            : 'Note';
                  return (
                    <div
                      key={m.id}
                      className="mm-detail-box"
                      style={{
                        gap: 8,
                        padding: 'var(--space-4)',
                        borderColor: !m.readByAdmin ? 'var(--accent-600)' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                        <div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginBottom: 4 }}>
                            <strong style={{ fontSize: 14, color: 'var(--text-strong)' }}>{m.staffName}</strong>
                            <code style={{ fontSize: 11.5, opacity: 0.75 }}>@{m.username}</code>
                            <span className={`badge ${m.category === 'late_or_sick' ? 'badge--danger' : 'badge--neutral'}`}>
                              {catLabel}
                            </span>
                            {!m.readByAdmin && (
                              <span className="badge badge--warning">{lang === 'de' ? 'Neu' : 'New'}</span>
                            )}
                          </div>
                          {m.subject && (
                            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-strong)', marginBottom: 2 }}>
                              {m.subject}
                            </div>
                          )}
                          <div style={{ fontSize: 13, color: 'var(--text-body)', lineHeight: 1.5 }}>{m.body}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
                            {new Date(m.createdAt).toLocaleString(lang === 'de' ? 'de-AT' : 'en-GB')}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {!m.readByAdmin && (
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => onMarkWorkerMessageRead(m.id)}
                            >
                              <Check size={13} /> {lang === 'de' ? 'Gelesen' : 'Mark Read'}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => {
                              setNoticeScope('staff');
                              setNoticeTargetUserIds([m.userId]);
                              setNoticeType('announcement');
                              setNoticeTitle(
                                m.subject
                                  ? `Re: ${m.subject}`
                                  : lang === 'de'
                                    ? `Antwort an ${m.staffName}`
                                    : `Reply to ${m.staffName}`
                              );
                              onMarkWorkerMessageRead(m.id);
                            }}
                          >
                            <Reply size={13} /> {lang === 'de' ? 'Antworten' : 'Reply'}
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            aria-label="Delete"
                            onClick={() => onDeleteWorkerMessage(m.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {/* Also surface Availability Plan Notes from workers right here */}
              {availabilityPlans.some((p) => p.notes.trim().length > 0) && (
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <strong style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {lang === 'de' ? 'Verfügbarkeits-Notizen aus dem Kalender' : 'Calendar Availability Notes'}
                  </strong>
                  {availabilityPlans
                    .filter((p) => p.notes.trim().length > 0)
                    .map((p) => {
                      const u = staff.find((s) => s.id === p.userId);
                      return (
                        <div key={p.id} className="mm-mini-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                          <div style={{ fontSize: 13 }}>
                            <strong>{u ? fullName(u) : p.userId}</strong>{' '}
                            <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                              ({formatShortDate(p.weekStart, lang)}):
                            </span>{' '}
                            {p.notes}
                          </div>
                          {u && (
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() => {
                                setNoticeScope('staff');
                                setNoticeTargetUserIds([u.id]);
                                setNoticeTitle(
                                  lang === 'de'
                                    ? `Rückmeldung zu deiner Verfügbarkeit (${formatShortDate(p.weekStart, 'de')})`
                                    : `Regarding your availability (${formatShortDate(p.weekStart, 'en')})`
                                );
                              }}
                            >
                              <Reply size={12} /> {lang === 'de' ? 'Antworten' : 'Reply'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </section>

          <div className="mm-admin-grid-2">
            <section className="card">
              <div className="ui-card-head">
                <div>
                  <h2 className="ui-section-title">{lang === 'de' ? 'Neue Meldung senden' : 'Send New Notice'}</h2>
                  <span className="ui-caption">{lang === 'de' ? 'Sofort sichtbar beim Öffnen' : 'Visible immediately'}</span>
                </div>
                <BellRing size={18} />
              </div>
              <form
                onSubmit={handleSendNoticeSubmit}
                style={{ padding: 'var(--space-5) var(--space-6)', display: 'flex', flexDirection: 'column', gap: 14 }}
              >
                {/* Audience Selector: All Staff | Single / Selected Worker(s) | Specific Team */}
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Empfänger' : 'Recipients'}</label>
                  <div className="segmented" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={noticeScope === 'all'}
                      style={{ flex: 1 }}
                      onClick={() => {
                        setNoticeScope('all');
                        setNoticeError(null);
                      }}
                    >
                      {lang === 'de' ? 'Alle' : 'Everyone'}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={noticeScope === 'staff'}
                      style={{ flex: 1 }}
                      onClick={() => {
                        setNoticeScope('staff');
                        setNoticeError(null);
                      }}
                    >
                      {lang === 'de' ? 'Mitarbeiter' : 'Worker(s)'}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={noticeScope === 'department'}
                      style={{ flex: 1 }}
                      onClick={() => {
                        setNoticeScope('department');
                        setNoticeError(null);
                      }}
                    >
                      {lang === 'de' ? 'Team / Bereich' : 'Team / Dept'}
                    </button>
                  </div>
                </div>

                {noticeScope === 'staff' && (
                  <div className="mm-detail-box" style={{ gap: 8 }}>
                    <span className="mm-detail-label">
                      {lang === 'de'
                        ? `Einzelne oder mehrere Mitarbeiter wählen (${noticeTargetUserIds.length} gewählt):`
                        : `Pick a single worker or multiple workers (${noticeTargetUserIds.length} selected):`}
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {activeStaff.map((u) => {
                        const selected = noticeTargetUserIds.includes(u.id);
                        return (
                          <button
                            key={u.id}
                            type="button"
                            className={`chip ${selected ? 'is-active' : ''}`}
                            style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                            onClick={() =>
                              setNoticeTargetUserIds((prev) =>
                                prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                              )
                            }
                          >
                            {selected ? '✓ ' : ''}
                            {fullName(u)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {noticeScope === 'department' && (
                  <div className="mm-detail-box" style={{ gap: 8 }}>
                    <span className="mm-detail-label">
                      {lang === 'de'
                        ? `Team / Abteilung wählen (${noticeTargetDepts.length} gewählt):`
                        : `Select specific team / department (${noticeTargetDepts.length} selected):`}
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {settings.departments.map((d) => {
                        const selected = noticeTargetDepts.includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            className={`chip ${selected ? 'is-active' : ''}`}
                            style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                            onClick={() =>
                              setNoticeTargetDepts((prev) =>
                                prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
                              )
                            }
                          >
                            {selected ? '✓ ' : ''}
                            {localizeDepartment(d, lang)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div className="mm-auth-field">
                    <label>{t(lang, 'company')}</label>
                    <select
                      className="ui-select"
                      style={{ width: '100%' }}
                      value={noticeCompany}
                      onChange={(e) => setNoticeCompany(e.target.value as 'all' | MmCompanyId)}
                    >
                      <option value="all">{lang === 'de' ? 'Alle Firmen' : 'All Companies'}</option>
                      {MM_COMPANY_LIST.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mm-auth-field">
                    <label>{lang === 'de' ? 'Typ' : 'Type'}</label>
                    <select
                      className="ui-select"
                      style={{ width: '100%' }}
                      value={noticeType}
                      onChange={(e) => setNoticeType(e.target.value as NoticeType)}
                    >
                      <option value="announcement">{t(lang, 'announcementTag')}</option>
                      <option value="warning">⚠️ {t(lang, 'warningTag')}</option>
                      <option value="reminder">{t(lang, 'reminderTag')}</option>
                      <option value="shift_change">{t(lang, 'shiftChangeTag')}</option>
                    </select>
                  </div>
                </div>

                {/* Quick 1-click presets for common Admin warnings & reminders */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => {
                      setNoticeType('warning');
                      setNoticeMandatory(true);
                      setNoticeTitle(lang === 'de' ? 'Warnung: Pünktlichkeit beim Dienstbeginn' : 'Warning: Punctuality & Arriving on Time');
                      setNoticeBody(
                        lang === 'de'
                          ? 'Bitte erscheine künftig mindestens 15 Minuten vor Dienstbeginn pünktlich am Einsatzort. Wiederholte Verspätungen können nicht toleriert werden.'
                          : 'Please arrive at least 15 minutes before your shift starts. Repeated lateness cannot be accepted.'
                      );
                    }}
                  >
                    <AlertTriangle size={12} /> {lang === 'de' ? 'Vorlage: Verspätung' : 'Template: Lateness Warning'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => {
                      setNoticeType('reminder');
                      setNoticeMandatory(true);
                      setNoticeTitle(lang === 'de' ? 'Erinnerung: Arbeitskleidung & Treffpunkt' : 'Reminder: Dress Code & Meeting Point');
                      setNoticeBody(
                        lang === 'de'
                          ? 'Kurze Erinnerung: Bitte denk an die vorgeschriebene Arbeitskleidung und melde dich pünktlich vor Ort.'
                          : 'Quick reminder: Please bring the required dress code and check in on time.'
                      );
                    }}
                  >
                    <BellRing size={12} /> {lang === 'de' ? 'Vorlage: Erinnerung' : 'Template: Reminder'}
                  </button>
                </div>

                {noticeError && (
                  <div className="ui-alert ui-alert--danger" role="alert">
                    <span>{noticeError}</span>
                  </div>
                )}

                <input
                  className="ui-input"
                  required
                  placeholder={lang === 'de' ? 'Betreff / Titel' : 'Subject / Title'}
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                />
                <textarea
                  className="ui-input"
                  rows={4}
                  required
                  placeholder={lang === 'de' ? 'Nachricht schreiben…' : 'Write your message…'}
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  style={{ height: 'auto', padding: '10px 14px' }}
                />
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                  <input
                    className="ui-checkbox"
                    type="checkbox"
                    checked={noticeMandatory}
                    onChange={(e) => setNoticeMandatory(e.target.checked)}
                  />
                  {lang === 'de'
                    ? 'Pflicht-Pop-Up (blockiert App bis „Gelesen & bestätigen“)'
                    : 'Mandatory pop-up (blocks app until confirmed)'}
                </label>
                <button type="submit" className="btn btn--orange btn--block">
                  <Send size={15} /> {lang === 'de' ? 'Meldung absenden' : 'Publish Notice'}
                </button>
              </form>
            </section>

            <section className="card">
              <div className="ui-card-head">
                <div>
                  <h2 className="ui-section-title">{lang === 'de' ? 'Lesebestätigungen' : 'Read Receipts'}</h2>
                  <span className="ui-caption">{notices.length} {lang === 'de' ? 'aktive Meldungen' : 'active notices'}</span>
                </div>
              </div>
              <div className="mm-list-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {notices.map((n) => {
                  const targeted = getTargetedStaff(n, activeStaff);
                  const confirmedUsers = targeted.filter((u) => n.acknowledgedByIds.includes(u.id));
                  const pendingUsers = targeted.filter((u) => !n.acknowledgedByIds.includes(u.id));
                  const scopeLabel =
                    n.targetScope === 'staff'
                      ? `${lang === 'de' ? 'Mitarbeiter' : 'Worker(s)'}: ${targeted.map((u) => fullName(u)).join(', ')}`
                      : n.targetScope === 'department' && n.targetDepartments?.length
                        ? `Team: ${n.targetDepartments.join(', ')}`
                        : lang === 'de'
                          ? 'Alle Mitarbeiter'
                          : 'Everyone';
                  return (
                    <div key={n.id} className="mm-detail-box" style={{ gap: 8, padding: 'var(--space-4)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 4 }}>
                            <span className={`badge ${n.type === 'warning' ? 'badge--danger' : 'badge--neutral'}`}>
                              {n.type === 'warning'
                                ? `⚠️ ${t(lang, 'warningTag')}`
                                : n.type === 'reminder'
                                  ? t(lang, 'reminderTag')
                                  : n.type === 'shift_change'
                                    ? t(lang, 'shiftChangeTag')
                                    : t(lang, 'announcementTag')}
                            </span>
                            <span className="badge badge--ink">{scopeLabel}</span>
                          </div>
                          <strong style={{ fontSize: 13.5, color: 'var(--text-strong)' }}>{renderMmText(n.title)}</strong>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{n.body}</div>
                        </div>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          aria-label="Delete"
                          onClick={() => onDeleteNotice(n.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        <span className={`badge ${pendingUsers.length === 0 ? 'badge--success' : 'badge--warning'}`}>
                          {t(lang, 'confirmedBy')}: {confirmedUsers.length}/{targeted.length}
                        </span>
                        {n.mandatoryPopup && <span className="badge badge--ink">Pflicht-Pop-Up</span>}
                      </div>
                      {pendingUsers.length > 0 && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          <strong>{lang === 'de' ? 'Noch offen:' : 'Pending:'}</strong>{' '}
                          {pendingUsers.map((u) => fullName(u)).join(', ')}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </>
      )}

      {/* ==================== 8. QR CHECK-IN ==================== */}
      {section === 'qr' && (
        <>
          <PageHero
            eyebrow="M&M Unternehmensgruppe · Vor-Ort Check-In"
            title={t(lang, 'adminQr')}
            context={
              <span>
                {lang === 'de'
                  ? 'Signierte Mitarbeiter-QR-Ausweise prüfen und Ankunft dokumentieren.'
                  : 'Verify signed JWT staff QR badges and log on-site arrival.'}
              </span>
            }
          />

          <div className="mm-admin-grid-2">
            <section className="card">
              <div className="ui-card-head">
                <div>
                  <h2 className="ui-section-title">{lang === 'de' ? 'QR-Ausweis prüfen' : 'Verify Staff QR Badge'}</h2>
                  <span className="ui-caption">JWT / JSON Badge Verifier</span>
                </div>
                <ScanLine size={18} />
              </div>
              <form
                onSubmit={handleQrVerifySubmit}
                style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 14 }}
              >
                <textarea
                  className="ui-input"
                  rows={3}
                  required
                  placeholder={lang === 'de' ? 'QR-Token scannen oder hier einfügen…' : 'Scan or paste QR token here…'}
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  style={{ height: 'auto', padding: '10px 14px', fontFamily: 'monospace', fontSize: 12 }}
                />
                <button type="submit" className="btn btn--primary">
                  <ShieldCheck size={15} /> {lang === 'de' ? 'Ausweis prüfen & Check-In erfassen' : 'Verify & Record Check-In'}
                </button>

                {qrResult && (
                  <div className={`ui-alert ${qrResult.ok ? 'ui-alert--success' : 'ui-alert--danger'}`} role="status">
                    <div>
                      <strong>{qrResult.message}</strong>
                      {qrResult.staff && (
                        <div style={{ fontSize: 12.5, marginTop: 4 }}>
                          {fullName(qrResult.staff)} (@{qrResult.staff.username}) · {qrResult.staff.departments.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </form>
            </section>

            <section className="card">
              <div className="ui-card-head">
                <div>
                  <h2 className="ui-section-title">{lang === 'de' ? 'Letzte Check-Ins' : 'Recent Check-Ins'}</h2>
                  <span className="ui-caption">{checkIns.length} {lang === 'de' ? 'erfasst' : 'recorded'}</span>
                </div>
              </div>
              <div className="mm-list-pad">
                {checkIns.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                    {lang === 'de' ? 'Noch keine QR Check-Ins erfasst.' : 'No QR check-ins recorded yet.'}
                  </p>
                ) : (
                  checkIns.map((c) => (
                    <div key={c.id} className="mm-mini-row">
                      <div>
                        <strong style={{ display: 'block', fontSize: 13.5 }}>{c.staffName}</strong>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          @{c.username} · {c.departments.join(', ')}
                        </span>
                      </div>
                      <span className="badge badge--success">
                        {new Date(c.verifiedAt).toLocaleTimeString(lang === 'de' ? 'de-AT' : 'en-GB', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </>
      )}

      {/* ==================== 9. AUDIT LOGS ==================== */}
      {section === 'audit' && (
        <>
          <PageHero
            eyebrow="M&M Unternehmensgruppe · Sicherheit"
            title={t(lang, 'adminAudit')}
            context={
              <span>
                {lang === 'de'
                  ? 'Vollständiges Protokoll aller Anmeldungen, Kontenänderungen, Dienstpläne und Exporte.'
                  : 'Complete log of all logins, staff updates, shift schedules, and exports.'}
              </span>
            }
          />

          <section className="card">
            <div className="ui-card-head" style={{ flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ScrollText size={17} />
                <h2 className="ui-section-title">{lang === 'de' ? 'Aktivitätsprotokoll' : 'Activity Feed'}</h2>
              </div>
              <input
                className="ui-input"
                style={{ width: 240, height: 34 }}
                placeholder={lang === 'de' ? 'Aktion oder Details filtern…' : 'Filter action or details…'}
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
              />
            </div>
            <div style={{ padding: 'var(--space-5) var(--space-6)', overflowX: 'auto' }}>
              <table className="ui-table ui-table--stack">
                <thead>
                  <tr>
                    <th>{lang === 'de' ? 'Aktion' : 'Action'}</th>
                    <th>Details</th>
                    <th>IP</th>
                    <th>{lang === 'de' ? 'Zeitpunkt' : 'Timestamp'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAudit.map((l) => (
                    <tr key={l.id}>
                      <td data-label="Aktion">
                        <span className="badge badge--ink">{l.action}</span>
                      </td>
                      <td data-label="Details">{l.details}</td>
                      <td data-label="IP">{l.ipAddress || '—'}</td>
                      <td data-label="Zeitpunkt">
                        {new Date(l.timestamp).toLocaleString(lang === 'de' ? 'de-AT' : 'en-GB')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Full Edit Staff Modal (Name, Email, Tel, Username, Departments, Status — Geschäftsführer role locked) */}
      {editingStaff && (
        <div className="mm-modal-scrim" role="dialog" aria-modal="true" onClick={() => setEditingStaff(null)}>
          <div className="mm-modal-box mm-modal-box--wide" onClick={(e) => e.stopPropagation()}>
            <div className="ui-card-head">
              <div>
                <h3 className="ui-section-title">
                  {lang === 'de' ? 'Mitarbeiter bearbeiten' : 'Edit Employee'}
                </h3>
                <span className="ui-caption">
                  {fullName(editingStaff)} · @{editingStaff.username}
                </span>
              </div>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditingStaff(null)}>
                <X size={16} />
              </button>
            </div>

            <form className="mm-edit-staff-form" onSubmit={handleSaveStaffEdit}>
              {editStaffError && (
                <div className="ui-alert ui-alert--danger" role="alert">
                  <span>{editStaffError}</span>
                </div>
              )}

              <div className="mm-edit-staff-grid">
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Vorname' : 'First Name'}</label>
                  <input
                    className="ui-input"
                    required
                    value={editFirstName}
                    onChange={(e) => setEditFirstName(e.target.value)}
                  />
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Nachname' : 'Last Name'}</label>
                  <input
                    className="ui-input"
                    required
                    value={editLastName}
                    onChange={(e) => setEditLastName(e.target.value)}
                  />
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'E-Mail-Adresse' : 'Email Address'}</label>
                  <input
                    className="ui-input"
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                  />
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Telefonnummer' : 'Phone Number'}</label>
                  <input
                    className="ui-input"
                    type="tel"
                    placeholder="+43 ..."
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                  />
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Benutzername' : 'Username'}</label>
                  <input
                    className="ui-input"
                    required
                    maxLength={24}
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value.replace(/[^a-zA-Z0-9._-]/g, ''))}
                  />
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Rolle' : 'Role'}</label>
                  {editingStaff.roleLocked ? (
                    <div className="mm-role-locked-box">
                      <Lock size={13} aria-hidden="true" />
                      <strong>{editingStaff.title || 'Geschäftsführer'}</strong>
                      <span>{lang === 'de' ? '(nicht änderbar)' : '(locked)'}</span>
                    </div>
                  ) : (
                    <select
                      className="ui-select"
                      value={editRole}
                      disabled={editingStaff.id === me.id}
                      onChange={(e) => setEditRole(e.target.value as 'staff' | 'admin')}
                    >
                      <option value="staff">Mitarbeiter</option>
                      <option value="admin">Administration (Büro)</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="mm-auth-field">
                <label>{lang === 'de' ? 'Bereiche / Abteilungen' : 'Departments'}</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {settings.departments.map((dept) => {
                    const active = editDepts.includes(dept);
                    return (
                      <button
                        key={dept}
                        type="button"
                        className={`chip ${active ? 'is-active' : ''}`}
                        aria-pressed={active}
                        onClick={() =>
                          setEditDepts((prev) =>
                            prev.includes(dept)
                              ? prev.length > 1
                                ? prev.filter((d) => d !== dept)
                                : prev
                              : [...prev, dept]
                          )
                        }
                      >
                        {dept}
                      </button>
                    );
                  })}
                </div>
              </div>

              {!editingStaff.roleLocked && editingStaff.id !== me.id && (
                <label className="mm-edit-active-toggle">
                  <input
                    type="checkbox"
                    checked={editActive}
                    onChange={(e) => setEditActive(e.target.checked)}
                  />
                  <span>
                    {editActive
                      ? lang === 'de'
                        ? 'Konto ist aktiv'
                        : 'Account is active'
                      : lang === 'de'
                        ? 'Konto ist gesperrt'
                        : 'Account is deactivated'}
                  </span>
                </label>
              )}

              <div className="mm-modal-actions">
                <button type="button" className="btn btn--secondary" onClick={() => setEditingStaff(null)}>
                  {lang === 'de' ? 'Abbrechen' : 'Cancel'}
                </button>
                <button type="submit" className="btn btn--orange">
                  <Check size={15} aria-hidden="true" />
                  {lang === 'de' ? 'Änderungen speichern' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mandatory Yes / No Confirmation Modal for Changing Login PIN or Deleting Mitarbeiter */}
      {confirmStaffAction && (
        <div
          className="mm-modal-scrim"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmStaffAction(null)}
        >
          <div className="mm-modal-box mm-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ui-card-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {confirmStaffAction.type === 'delete' ? (
                  <AlertTriangle size={18} style={{ color: '#dc2626' }} aria-hidden="true" />
                ) : (
                  <KeyRound size={18} style={{ color: '#e85b2a' }} aria-hidden="true" />
                )}
                <h3 className="ui-section-title">
                  {confirmStaffAction.type === 'delete'
                    ? lang === 'de'
                      ? 'Mitarbeiter wirklich löschen?'
                      : 'Delete employee?'
                    : lang === 'de'
                      ? 'Login-PIN wirklich ändern?'
                      : 'Change login PIN?'}
                </h3>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setConfirmStaffAction(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="mm-confirm-body">
              <p className="mm-confirm-text">
                {confirmStaffAction.type === 'delete'
                  ? lang === 'de'
                    ? `Möchtest du ${fullName(confirmStaffAction.user)} (@${confirmStaffAction.user.username}) wirklich löschen?`
                    : `Are you sure you want to delete ${fullName(confirmStaffAction.user)} (@${confirmStaffAction.user.username})?`
                  : lang === 'de'
                    ? `Möchtest du die Login-PIN für ${fullName(confirmStaffAction.user)} (@${confirmStaffAction.user.username}) wirklich ändern?`
                    : `Are you sure you want to change the login PIN for ${fullName(confirmStaffAction.user)} (@${confirmStaffAction.user.username})?`}
              </p>

              {confirmStaffAction.type === 'pin' && (
                <div className="mm-auth-field" style={{ marginTop: 6 }}>
                  <label>
                    {lang === 'de'
                      ? 'Neue Zahlen-PIN (optional, leer = automatisch 6 Ziffern)'
                      : 'New numeric PIN (optional, blank = auto-generate 6 digits)'}
                  </label>
                  <input
                    className="ui-input"
                    inputMode="numeric"
                    maxLength={12}
                    placeholder={lang === 'de' ? 'z.B. 482910 oder leer lassen' : 'e.g. 482910 or leave blank'}
                    value={confirmCustomPin}
                    onChange={(e) => {
                      setConfirmCustomPin(e.target.value.replace(/\D/g, '').slice(0, 12));
                      setConfirmPinError(null);
                    }}
                  />
                  {confirmPinError && (
                    <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 600 }}>
                      {confirmPinError}
                    </span>
                  )}
                </div>
              )}

              <div className="mm-modal-actions">
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setConfirmStaffAction(null)}
                >
                  {lang === 'de' ? 'Nein, abbrechen' : 'No, cancel'}
                </button>
                <button
                  type="button"
                  className={`btn ${confirmStaffAction.type === 'delete' ? 'mm-btn-confirm-danger' : 'btn--orange'}`}
                  onClick={handleConfirmYes}
                >
                  <Check size={15} aria-hidden="true" />
                  {confirmStaffAction.type === 'delete'
                    ? lang === 'de'
                      ? 'Ja, löschen'
                      : 'Yes, delete'
                    : lang === 'de'
                      ? 'Ja, PIN ändern'
                      : 'Yes, change PIN'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QR Badge Preview Modal */}
      {qrModalUser && (
        <div className="mm-modal-scrim" role="dialog" aria-modal="true" onClick={() => setQrModalUser(null)}>
          <div className="mm-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="ui-card-head">
              <div>
                <h3 className="ui-section-title">{fullName(qrModalUser.user)}</h3>
                <span className="ui-caption">@{qrModalUser.user.username} · QR-Ausweis</span>
              </div>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setQrModalUser(null)}>
                <X size={16} />
              </button>
            </div>
            <div style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
              <div style={{ padding: 14, background: '#ffffff', borderRadius: 12, border: '1px solid var(--border)' }}>
                <img src={qrModalUser.dataUrl} alt="Staff QR Badge" width={220} height={220} style={{ display: 'block' }} />
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
                {qrModalUser.user.departments.map((d) => (
                  <span key={d} className="mm-dept-pill">
                    {d}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
