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
  Palmtree,
  Plus,
  QrCode,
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
  type AuditLogItem,
  type CompanySettings,
  type HoursEntry,
  type MandatoryNotice,
  type MmCompanyId,
  type QrCheckInRecord,
  type ShiftItem,
  type StaffUser,
  type VacationRequest,
  type WeeklyAvailabilityPlan,
} from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import { localizeDepartment, t } from '../../lib/i18n';
import { openHoursPdfReport, openStaffRosterPdf } from '../../lib/pdfExport';
import { getNextWeekPlanningWindow } from '../Availability/availabilityUtils';
import type { AdminSection, View } from '../Layout/navigation';
import PageHero from '../Layout/PageHero';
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
  onToggleStaffDept: (staffId: string, dept: string) => void;
  onToggleStaffActive: (staffId: string) => void;
  onResetStaffPassword: (staffId: string, customPin?: string) => Promise<{ temporaryPassword: string } | { error: string }>;
  onRemoveStaff: (staffId: string) => void;
  onOverrideAvailability: (plan: {
    userId: string;
    weekStart: string;
    availableDates: string[];
    notes: string;
    adminUnlocked: boolean;
  }) => void;
  onCreateShift: (shift: Omit<ShiftItem, 'id' | 'updatedAt'>, notifyTeam: boolean) => void;
  onUpdateShift: (shiftId: string, patch: Partial<ShiftItem>) => void;
  onDeleteShift: (shiftId: string) => void;
  onUpdateHours: (entryId: string, patch: Partial<HoursEntry>) => void;
  onSendHoursEmail: () => Promise<{ ok: boolean; message: string }>;
  onDecideVacation: (vacationId: string, status: 'approved' | 'rejected', decisionNote?: string) => void;
  onSendNotice: (notice: {
    company?: MmCompanyId;
    title: string;
    body: string;
    type: 'shift_change' | 'announcement';
    mandatoryPopup: boolean;
  }) => void;
  onDeleteNotice: (noticeId: string) => void;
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
  availabilityPlans,
  auditLogs,
  checkIns,
  settings,
  onNavigate,
  onAddStaff,
  onToggleStaffDept,
  onToggleStaffActive,
  onResetStaffPassword,
  onRemoveStaff,
  onOverrideAvailability,
  onCreateShift,
  onUpdateShift,
  onDeleteShift,
  onUpdateHours,
  onSendHoursEmail,
  onDecideVacation,
  onSendNotice,
  onDeleteNotice,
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
  const [staffError, setStaffError] = useState<string | null>(null);
  const [qrModalUser, setQrModalUser] = useState<{ user: StaffUser; dataUrl: string } | null>(null);

  // ===== AVAILABILITY OVERRIDE STATE =====
  const [overrideUserId, setOverrideUserId] = useState<string | null>(null);
  const [overrideDates, setOverrideDates] = useState<string[]>([]);
  const [overrideNotes, setOverrideNotes] = useState('');
  const [availToast, setAvailToast] = useState<string | null>(null);

  // ===== SHIFT PLANNER STATE =====
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [shiftCompany, setShiftCompany] = useState<MmCompanyId>('catering');
  const [shiftDate, setShiftDate] = useState(planningWindow.weekDates[5] || '2027-01-02');
  const [shiftStart, setShiftStart] = useState('14:30');
  const [shiftEnd, setShiftEnd] = useState('23:30');
  const [shiftClient, setShiftClient] = useState('');
  const [shiftLocation, setShiftLocation] = useState('Marktstraße 5, 2331 Vösendorf');
  const [shiftContact, setShiftContact] = useState(fullName(me));
  const [shiftContactPhone, setShiftContactPhone] = useState(me.phone || '+43 676 9781869');
  const [shiftDress, setShiftDress] = useState(settings.dressCodeTemplates[0] || '');
  const [shiftDept, setShiftDept] = useState(settings.departments[1] || 'Service');
  const [shiftNotes, setShiftNotes] = useState('');
  const [shiftStaffIds, setShiftStaffIds] = useState<string[]>([]);
  const [shiftNotify, setShiftNotify] = useState(true);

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
  const [noticeType, setNoticeType] = useState<'announcement' | 'shift_change'>('announcement');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeMandatory, setNoticeMandatory] = useState(true);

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

  const isAvailableOnDate = (userId: string, isoDate: string): 'available' | 'missing' | 'not_available' => {
    const plan = availabilityPlans.find(
      (p) => p.userId === userId && p.availableDates.includes(isoDate)
    );
    if (plan) return 'available';
    const hasAnyForWeek = availabilityPlans.some(
      (p) => p.userId === userId && p.weekStart === planningWindow.weekStartIso
    );
    if (planningWindow.weekDates.includes(isoDate)) {
      return hasAnyForWeek ? 'not_available' : 'missing';
    }
    return 'missing';
  };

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

  const handleResetPin = async (u: StaffUser) => {
    const res = await onResetStaffPassword(u.id);
    if ('error' in res) {
      setStaffError(res.error);
      return;
    }
    setCredentialToast({
      username: u.username,
      pin: res.temporaryPassword,
      label: lang === 'de' ? 'Neues Zahlen-Passwort' : 'New Numeric Password',
    });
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
    onSendNotice({
      title:
        lang === 'de'
          ? 'Erinnerung: Verfügbarkeit für nächste Woche bis Do. 14:30 eintragen'
          : 'Reminder: Submit next week availability by Thu 14:30',
      body:
        lang === 'de'
          ? `Bitte trag deine verfügbaren Tage für ${formatShortDate(planningWindow.weekStartIso, 'de')} – ${formatShortDate(planningWindow.weekEndIso, 'de')} spätestens bis Donnerstag ${settings.availabilityCutoffTime} Uhr ein.`
          : `Please submit your available days for ${formatShortDate(planningWindow.weekStartIso, 'en')} – ${formatShortDate(planningWindow.weekEndIso, 'en')} no later than Thursday ${settings.availabilityCutoffTime}.`,
      type: 'announcement',
      mandatoryPopup: true,
    });
    setAvailToast(lang === 'de' ? 'Erinnerung ans Team gesendet.' : 'Reminder sent to team.');
    window.setTimeout(() => setAvailToast(null), 3000);
  };

  const handleSaveShiftSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const payload = {
      company: shiftCompany,
      date: shiftDate,
      startTime: shiftStart,
      endTimeApprox: shiftEnd,
      client: shiftClient.trim(),
      location: shiftLocation.trim(),
      mapsUrl: `https://maps.google.com/?q=${encodeURIComponent(shiftLocation.trim())}`,
      contactPerson: shiftContact.trim(),
      contactPhone: shiftContactPhone.trim(),
      dressCode: shiftDress,
      department: shiftDept,
      notes: shiftNotes.trim(),
      assignedStaffIds: shiftStaffIds.length ? shiftStaffIds : activeStaff.slice(0, 1).map((s) => s.id),
    };

    if (editingShiftId) {
      onUpdateShift(editingShiftId, payload);
      setEditingShiftId(null);
    } else {
      onCreateShift(payload, shiftNotify);
    }
    setShiftClient('');
    setShiftNotes('');
  };

  const loadShiftIntoForm = (s: ShiftItem, asEdit: boolean) => {
    setEditingShiftId(asEdit ? s.id : null);
    setShiftCompany(s.company || 'catering');
    setShiftDate(s.date);
    setShiftStart(s.startTime);
    setShiftEnd(s.endTimeApprox);
    setShiftClient(asEdit ? s.client : `${s.client} (Kopie)`);
    setShiftLocation(s.location);
    setShiftContact(s.contactPerson);
    setShiftContactPhone(s.contactPhone);
    setShiftDress(s.dressCode);
    setShiftDept(s.department);
    setShiftNotes(s.notes || '');
    setShiftStaffIds([...s.assignedStaffIds]);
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
    onSendNotice({
      company: noticeCompany === 'all' ? undefined : noticeCompany,
      title: noticeTitle.trim(),
      body: noticeBody.trim(),
      type: noticeType,
      mandatoryPopup: noticeMandatory,
    });
    setNoticeTitle('');
    setNoticeBody('');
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
                  {filteredStaff.map((u) => (
                    <tr key={u.id}>
                      <td data-label="Mitarbeiter">
                        <strong>{fullName(u)}</strong>{' '}
                        <code style={{ fontSize: 11.5, opacity: 0.8 }}>@{u.username}</code>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {u.email} {u.phone ? `· ${u.phone}` : ''} {u.twoFactorEnabled ? '· 2FA ✓' : ''}
                        </div>
                      </td>
                      <td data-label="Status">
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <span className={`badge ${u.role === 'admin' ? 'badge--ink' : 'badge--neutral'}`}>
                            {u.role === 'admin' ? 'Admin' : 'Mitarbeiter'}
                          </span>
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
                            title="QR Badge"
                            onClick={() => openQrBadge(u)}
                          >
                            <QrCode size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            title={lang === 'de' ? 'Neues Zahlen-Passwort' : 'Reset numeric PIN'}
                            onClick={() => handleResetPin(u)}
                          >
                            <KeyRound size={13} />
                          </button>
                          {u.id !== me.id && (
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
                                className="btn btn--secondary btn--sm"
                                title={lang === 'de' ? 'Entfernen' : 'Delete'}
                                onClick={() => onRemoveStaff(u.id)}
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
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
                {lang === 'de' ? 'Frist:' : 'Cutoff:'} Do. {settings.availabilityCutoffTime}
              </span>
            }
            stats={[
              {
                label: lang === 'de' ? 'Eingetragen' : 'Submitted',
                value: `${activeStaff.length - missingAvailStaff.length} / ${activeStaff.length}`,
              },
              { label: lang === 'de' ? 'Noch offen' : 'Missing', value: missingAvailStaff.length },
              {
                label: lang === 'de' ? 'Frist-Status' : 'Cutoff Status',
                value: planningWindow.isLocked
                  ? lang === 'de'
                    ? 'Gesperrt'
                    : 'Locked'
                  : lang === 'de'
                    ? 'Offen'
                    : 'Open',
              },
            ]}
            actions={
              <button type="button" className="btn btn--orange" onClick={handleSendAvailabilityReminder}>
                <BellRing size={15} /> {lang === 'de' ? `Erinnerung senden (${missingAvailStaff.length})` : `Send Reminder (${missingAvailStaff.length})`}
              </button>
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

      {/* ==================== 4. SHIFT PLANNING ==================== */}
      {section === 'shifts' && (
        <>
          <PageHero
            eyebrow="M&M Unternehmensgruppe · Dienstplanung"
            title={t(lang, 'adminShiftsTab')}
            context={
              <span>
                {lang === 'de'
                  ? 'Dienste für Management, Catering & Foodworks mit automatischer Konfliktprüfung planen.'
                  : 'Schedule shifts for Management, Catering & Foodworks with live conflict checks.'}
              </span>
            }
            stats={[
              { label: lang === 'de' ? 'Geplante Dienste' : 'Total Shifts', value: shifts.length },
              { label: lang === 'de' ? 'Aktives Team' : 'Active Staff', value: activeStaff.length },
            ]}
          />

          <section className="card">
            <div className="ui-card-head">
              <div>
                <h2 className="ui-section-title">
                  {editingShiftId
                    ? lang === 'de'
                      ? 'Dienst bearbeiten'
                      : 'Edit Shift'
                    : lang === 'de'
                      ? 'Neuen Dienst planen'
                      : 'Plan New Shift'}
                </h2>
                <span className="ui-caption">
                  {lang === 'de'
                    ? 'Zeigt Verfügbarkeit, Urlaubs- und Doppelbuchungskonflikte live an.'
                    : 'Shows availability, vacation, and double-booking conflicts live.'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {editingShiftId && (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditingShiftId(null)}>
                    <X size={14} /> {lang === 'de' ? 'Neu anlegen' : 'Cancel Edit'}
                  </button>
                )}
                <CompanyBadge company={shiftCompany} />
              </div>
            </div>

            <form
              onSubmit={handleSaveShiftSubmit}
              style={{
                padding: 'var(--space-6)',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
                gap: 20,
              }}
            >
              {/* Left: Shift fields */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, alignContent: 'start' }}>
                <div className="mm-auth-field">
                  <label>{t(lang, 'company')}</label>
                  <select
                    className="ui-select"
                    style={{ width: '100%' }}
                    value={shiftCompany}
                    onChange={(e) => setShiftCompany(e.target.value as MmCompanyId)}
                  >
                    {MM_COMPANY_LIST.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mm-auth-field">
                  <label>{t(lang, 'date')}</label>
                  <input className="ui-input" type="date" required value={shiftDate} onChange={(e) => setShiftDate(e.target.value)} />
                </div>
                <div className="mm-auth-field">
                  <label>{t(lang, 'department')}</label>
                  <select
                    className="ui-select"
                    style={{ width: '100%' }}
                    value={shiftDept}
                    onChange={(e) => setShiftDept(e.target.value)}
                  >
                    {settings.departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Beginn (ab)' : 'Start'}</label>
                  <input className="ui-input" type="time" required value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} />
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Ende (bis ca.)' : 'Approx. End'}</label>
                  <input className="ui-input" type="time" required value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} />
                </div>
                <div className="mm-auth-field">
                  <label>{t(lang, 'client')}</label>
                  <input
                    className="ui-input"
                    required
                    placeholder="z.B. DON Catering"
                    value={shiftClient}
                    onChange={(e) => setShiftClient(e.target.value)}
                  />
                </div>
                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>{t(lang, 'location')}</label>
                  <input
                    className="ui-input"
                    required
                    placeholder="Adresse, Wien / Vösendorf"
                    value={shiftLocation}
                    onChange={(e) => setShiftLocation(e.target.value)}
                  />
                </div>
                <div className="mm-auth-field">
                  <label>{t(lang, 'contactPerson')}</label>
                  <input className="ui-input" value={shiftContact} onChange={(e) => setShiftContact(e.target.value)} />
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Telefon Ansprechpartner' : 'Contact Phone'}</label>
                  <input className="ui-input" value={shiftContactPhone} onChange={(e) => setShiftContactPhone(e.target.value)} />
                </div>
                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>{t(lang, 'dressCode')}</label>
                  <select
                    className="ui-select"
                    style={{ width: '100%' }}
                    value={shiftDress}
                    onChange={(e) => setShiftDress(e.target.value)}
                  >
                    {settings.dressCodeTemplates.map((dc) => (
                      <option key={dc} value={dc}>
                        {dc}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
                  <label>{lang === 'de' ? 'Notizen' : 'Notes'}</label>
                  <input
                    className="ui-input"
                    placeholder={lang === 'de' ? 'Treffpunkt, Hinweise…' : 'Meeting point, notes…'}
                    value={shiftNotes}
                    onChange={(e) => setShiftNotes(e.target.value)}
                  />
                </div>
                {!editingShiftId && (
                  <label style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                    <input
                      className="ui-checkbox"
                      type="checkbox"
                      checked={shiftNotify}
                      onChange={(e) => setShiftNotify(e.target.checked)}
                    />
                    {lang === 'de' ? 'Pflicht-Pop-Up bei Dienst-Erstellung senden' : 'Send mandatory pop-up to team'}
                  </label>
                )}
              </div>

              {/* Right: Smart Staff Assignment with Conflict Checks */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 13.5 }}>
                    {lang === 'de' ? 'Eingeteilte Leute' : 'Assigned Staff'} ({formatShortDate(shiftDate, lang)})
                  </strong>
                  <span className="badge badge--success">
                    {shiftStaffIds.length} {lang === 'de' ? 'eingeteilt' : 'assigned'}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 360, overflowY: 'auto' }}>
                  {activeStaff.map((u) => {
                    const selected = shiftStaffIds.includes(u.id);
                    const onVacation = isOnApprovedVacation(u.id, shiftDate);
                    const doubleBooked = shifts.some(
                      (s) => s.id !== editingShiftId && s.date === shiftDate && s.assignedStaffIds.includes(u.id)
                    );
                    const avail = isAvailableOnDate(u.id, shiftDate);
                    const conflict = onVacation || doubleBooked;

                    return (
                      <button
                        key={u.id}
                        type="button"
                        className={`mm-shift-staff-card ${selected ? 'is-selected' : ''} ${conflict ? 'has-conflict' : ''}`}
                        onClick={() =>
                          setShiftStaffIds((prev) =>
                            prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                          )
                        }
                      >
                        <div>
                          <strong style={{ display: 'block', fontSize: 13 }}>
                            {selected ? '✓ ' : ''}
                            {fullName(u)}
                          </strong>
                          <span style={{ fontSize: 11.5, color: conflict ? 'var(--danger-700)' : 'var(--text-muted)' }}>
                            {onVacation
                              ? lang === 'de'
                                ? 'Konflikt: Genehmigter Urlaub'
                                : 'Conflict: Approved vacation'
                              : doubleBooked
                                ? lang === 'de'
                                  ? 'Konflikt: Bereits eingeteilt an diesem Tag'
                                  : 'Conflict: Already assigned on this date'
                                : avail === 'available'
                                  ? lang === 'de'
                                    ? 'Verfügbar gemeldet'
                                    : 'Marked available'
                                  : u.departments.join(', ')}
                          </span>
                        </div>
                        <span
                          className={`badge ${
                            conflict ? 'badge--danger' : selected ? 'badge--success' : 'badge--neutral'
                          }`}
                        >
                          {conflict
                            ? lang === 'de'
                              ? 'Konflikt'
                              : 'Conflict'
                            : selected
                              ? lang === 'de'
                                ? 'Eingeteilt'
                                : 'Assigned'
                              : '+'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button type="submit" className="btn btn--orange btn--lg btn--block" style={{ marginTop: 'auto' }}>
                  <CalendarPlus size={16} />{' '}
                  {editingShiftId
                    ? lang === 'de'
                      ? 'Änderungen speichern'
                      : 'Save Changes'
                    : lang === 'de'
                      ? 'Dienst speichern & Team informieren'
                      : 'Save Shift & Notify Team'}
                </button>
              </div>
            </form>
          </section>

          {/* Existing Shifts Table */}
          <section className="card">
            <div className="ui-card-head">
              <div>
                <h2 className="ui-section-title">{lang === 'de' ? 'Geplante Dienste' : 'Scheduled Shifts'}</h2>
                <span className="ui-caption">{shifts.length} {lang === 'de' ? 'Dienste' : 'shifts'}</span>
              </div>
            </div>
            <div style={{ padding: 'var(--space-5) var(--space-6)', overflowX: 'auto' }}>
              <table className="ui-table ui-table--stack">
                <thead>
                  <tr>
                    <th>{t(lang, 'date')}</th>
                    <th>{t(lang, 'company')}</th>
                    <th>{t(lang, 'client')}</th>
                    <th>{t(lang, 'department')}</th>
                    <th>{lang === 'de' ? 'Team' : 'Staff'}</th>
                    <th style={{ textAlign: 'right' }}>{lang === 'de' ? 'Aktionen' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...shifts]
                    .sort((a, b) => a.date.localeCompare(b.date))
                    .map((s) => (
                      <tr key={s.id}>
                        <td data-label="Datum">
                          <strong>{formatShortDate(s.date, lang)}</strong>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {s.startTime} – {s.endTimeApprox}
                          </div>
                        </td>
                        <td data-label="Firma">
                          <CompanyBadge company={s.company} short />
                        </td>
                        <td data-label="Kunde">
                          <strong>{renderMmText(s.client)}</strong>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{renderMmText(s.location)}</div>
                        </td>
                        <td data-label="Bereich">
                          <span className="mm-dept-pill">{s.department}</span>
                        </td>
                        <td data-label="Team">
                          <span className="badge badge--neutral">{s.assignedStaffIds.length}</span>
                        </td>
                        <td data-label="Aktionen">
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              title={lang === 'de' ? 'Bearbeiten' : 'Edit'}
                              onClick={() => loadShiftIntoForm(s, true)}
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              title={lang === 'de' ? 'Duplizieren' : 'Duplicate'}
                              onClick={() => loadShiftIntoForm(s, false)}
                            >
                              <Copy size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              title={lang === 'de' ? 'Löschen' : 'Delete'}
                              onClick={() => onDeleteShift(s.id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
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
                            <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                              <input
                                className="ui-input"
                                type="time"
                                style={{ width: 96, height: 30, padding: '0 6px' }}
                                value={editHourStart}
                                onChange={(e) => setEditHourStart(e.target.value)}
                              />
                              <input
                                className="ui-input"
                                type="time"
                                style={{ width: 96, height: 30, padding: '0 6px' }}
                                value={editHourEnd}
                                onChange={(e) => setEditHourEnd(e.target.value)}
                              />
                              <input
                                className="ui-input"
                                type="number"
                                min={0}
                                max={240}
                                style={{ width: 64, height: 30, padding: '0 6px' }}
                                value={editHourBreak}
                                onChange={(e) => setEditHourBreak(Number(e.target.value))}
                              />
                            </div>
                          ) : (
                            `${h.startTime}–${h.endTime} (${h.breakMinutes}m)`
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
                  ? 'Team-Meldungen mit optionalem Pflicht-Pop-Up und genauer Lesebestätigung pro Mitarbeiter.'
                  : 'Team announcements with optional mandatory pop-up and per-employee read receipts.'}
              </span>
            }
          />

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
                      onChange={(e) => setNoticeType(e.target.value as 'announcement' | 'shift_change')}
                    >
                      <option value="announcement">{t(lang, 'announcementTag')}</option>
                      <option value="shift_change">{t(lang, 'shiftChangeTag')}</option>
                    </select>
                  </div>
                </div>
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
                  placeholder={lang === 'de' ? 'Nachricht ans Team…' : 'Message to the team…'}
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
                  const confirmedUsers = activeStaff.filter((u) => n.acknowledgedByIds.includes(u.id));
                  const pendingUsers = activeStaff.filter((u) => !n.acknowledgedByIds.includes(u.id));
                  return (
                    <div key={n.id} className="mm-detail-box" style={{ gap: 8, padding: 'var(--space-4)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div>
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
                          {t(lang, 'confirmedBy')}: {confirmedUsers.length}/{activeStaff.length}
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
