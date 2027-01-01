import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppLanguage } from '@mm/shared';
import {
  apiFetch,
  clearPersistedSession,
  getAuthToken,
  loadPersistedSession,
  savePersistedSession,
} from './lib/api';
import { STORE_KEY, ensurePinnedCeo, loadWorkspace, saveWorkspace, type WorkspaceState } from './lib/mmStore';
import {
  fullName,
  isNoticeForUser,
  type AuditLogItem,
  type CompanySettings,
  type HoursEntry,
  type MandatoryNotice,
  type MmCompanyId,
  type NoticeTargetScope,
  type NoticeType,
  type ShiftItem,
  type StaffUser,
  type VacationRequest,
  type WeeklyAvailabilityPlan,
  type WorkerMessage,
  type WorkerMessageCategory,
} from './types/mmTypes';
import { getNextWeekPlanningWindow } from './features/Availability/availabilityUtils';
import AuthView from './features/Auth/AuthView';
import Sidebar from './features/Layout/Sidebar';
import Topbar from './features/Layout/Topbar';
import MobileNav from './features/Layout/MobileNav';
import MandatoryPopupModal from './features/Layout/MandatoryPopupModal';
import { adminSectionFromView, type View } from './features/Layout/navigation';
import DashboardView from './features/Dashboard/DashboardView';
import AvailabilityView from './features/Availability/AvailabilityView';
import CalendarView from './features/Calendar/CalendarView';
import HoursView from './features/Hours/HoursView';
import VacationView from './features/Vacation/VacationView';
import NotificationsView from './features/Notifications/NotificationsView';
import ProfileView from './features/Profile/ProfileView';
import SettingsView from './features/Settings/SettingsView';
import AdminView from './features/Admin/AdminView';
import './App.css';

function createClientId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function generateLocalPin(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String(Math.floor(Math.random() * 10));
  }
  return out;
}

export default function App() {
  // Persistent session (Instagram / WhatsApp style): restores immediately and NEVER logs out until user chooses Logout
  const [session, setSession] = useState(() => loadPersistedSession());
  const me = session?.user ?? null;
  const isDemo = session?.isDemo ?? true;
  const isAdmin = me?.role === 'admin';

  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadWorkspace());
  const [view, setView] = useState<View>(() =>
    session?.user?.role === 'admin' ? 'admin-overview' : 'dashboard'
  );
  const [lang, setLang] = useState<AppLanguage>(() => (localStorage.getItem('mm_lang') === 'en' ? 'en' : 'de'));
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('mm_theme') === 'dark' ? 'dark' : 'light'
  );
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const shiftSyncQueueRef = useRef<Map<string, Promise<unknown>>>(new Map());

  const enqueueShiftSync = (shiftId: string, task: () => Promise<unknown>) => {
    const prev = shiftSyncQueueRef.current.get(shiftId) ?? Promise.resolve();
    const next = prev.catch(() => {}).then(task);
    shiftSyncQueueRef.current.set(shiftId, next);
    next.finally(() => {
      if (shiftSyncQueueRef.current.get(shiftId) === next) {
        shiftSyncQueueRef.current.delete(shiftId);
      }
    });
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('mm_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem('mm_lang', lang);
  }, [lang]);

  useEffect(() => {
    saveWorkspace(workspace);
  }, [workspace]);

  // Live cross-tab sync: changes made in an Admin tab (shifts, notices, availability lock) reflect immediately in open Worker tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORE_KEY) {
        setWorkspace(loadWorkspace());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Silent background sync with live backend when online — refreshes on login, tab focus, phone wake, and every 25s!
  useEffect(() => {
    if (!me || isDemo || !getAuthToken()) return;

    let cancelled = false;
    let inFlight = false;
    const sync = async () => {
      if (inFlight || cancelled || shiftSyncQueueRef.current.size > 0) return;
      inFlight = true;
      try {
        const meRes = await apiFetch<{ user: StaffUser }>('/auth/me');
        if (cancelled) return;
        if (meRes.ok && meRes.data.user) {
          setSession((prev) => {
            if (!prev) return prev;
            const next = { ...prev, user: meRes.data.user };
            savePersistedSession(next);
            return next;
          });
        } else if (!meRes.ok && (meRes.status === 401 || meRes.status === 403)) {
          // Clear session if token is invalid/expired or account was deactivated
          clearPersistedSession();
          setSession(null);
          return;
        }

        const [settingsRes, shiftsRes, noticesRes] = await Promise.all([
          apiFetch<CompanySettings>('/admin/settings'),
          apiFetch<{ shifts: ShiftItem[] }>('/shifts'),
          apiFetch<{ notices: MandatoryNotice[] }>('/notices'),
        ]);
        if (cancelled) return;

        if (me.role === 'admin') {
          const [staffRes, availRes, hoursRes, vacRes, auditRes, msgRes] = await Promise.all([
            apiFetch<{ staff: StaffUser[] }>('/admin/staff'),
            apiFetch<{ plans: WeeklyAvailabilityPlan[] }>('/admin/availability'),
            apiFetch<{ hours: HoursEntry[] }>('/admin/hours'),
            apiFetch<{ vacations: VacationRequest[] }>('/admin/vacations'),
            apiFetch<{ logs: AuditLogItem[] }>('/admin/audit-logs'),
            apiFetch<{ messages: WorkerMessage[] }>('/worker-messages'),
          ]);
          if (cancelled) return;
          setWorkspace((prev) => ({
            ...prev,
            settings: settingsRes.ok ? { ...prev.settings, ...settingsRes.data } : prev.settings,
            shifts: shiftsRes.ok ? shiftsRes.data.shifts : prev.shifts,
            notices: noticesRes.ok ? noticesRes.data.notices : prev.notices,
            staff: staffRes.ok ? ensurePinnedCeo(staffRes.data.staff) : prev.staff,
            availabilityPlans: availRes.ok ? availRes.data.plans : prev.availabilityPlans,
            hours: hoursRes.ok ? hoursRes.data.hours : prev.hours,
            vacations: vacRes.ok ? vacRes.data.vacations : prev.vacations,
            auditLogs: auditRes.ok ? auditRes.data.logs : prev.auditLogs,
            workerMessages: msgRes.ok ? msgRes.data.messages : prev.workerMessages,
          }));
        } else {
          const [availRes, hoursRes, vacRes, msgRes] = await Promise.all([
            apiFetch<{ plans: WeeklyAvailabilityPlan[] }>('/availability'),
            apiFetch<{ hours: HoursEntry[] }>('/hours'),
            apiFetch<{ vacations: VacationRequest[] }>('/vacations'),
            apiFetch<{ messages: WorkerMessage[] }>('/worker-messages'),
          ]);
          if (cancelled) return;
          setWorkspace((prev) => ({
            ...prev,
            settings: settingsRes.ok ? { ...prev.settings, ...settingsRes.data } : prev.settings,
            shifts: shiftsRes.ok ? shiftsRes.data.shifts : prev.shifts,
            notices: noticesRes.ok ? noticesRes.data.notices : prev.notices,
            availabilityPlans: availRes.ok ? availRes.data.plans : prev.availabilityPlans,
            hours: hoursRes.ok ? hoursRes.data.hours : prev.hours,
            vacations: vacRes.ok ? vacRes.data.vacations : prev.vacations,
            workerMessages: msgRes.ok ? msgRes.data.messages : prev.workerMessages,
          }));
        }
      } finally {
        inFlight = false;
      }
    };

    sync();

    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    const onFocus = () => sync();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') sync();
    }, 25000);

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, [me?.id, me?.role, isDemo]);

  const appendAudit = (action: string, details: string) => {
    const entry: AuditLogItem = {
      id: createClientId('aud'),
      userId: me?.id ?? null,
      action,
      details,
      ipAddress: 'local',
      timestamp: new Date().toISOString(),
    };
    setWorkspace((prev) => ({ ...prev, auditLogs: [entry, ...prev.auditLogs].slice(0, 150) }));
  };

  const handleAuthenticated = (user: StaffUser, demoFlag = false) => {
    const nextSession = { user, isDemo: demoFlag, loggedInAt: new Date().toISOString() };
    savePersistedSession(nextSession);
    setSession(nextSession);
    setView(user.role === 'admin' ? 'admin-overview' : 'dashboard');
  };

  const handleLogout = () => {
    clearPersistedSession();
    setSession(null);
    setSidebarOpen(false);
    setView('dashboard');
  };

  const toggleLang = () => {
    const next: AppLanguage = lang === 'de' ? 'en' : 'de';
    setLang(next);
    if (me && !isDemo) {
      apiFetch('/auth/language', { method: 'PATCH', body: { language: next } });
    }
  };

  const planningWindow = useMemo(() => getNextWeekPlanningWindow(new Date()), []);
  const pendingVacationsCount = workspace.vacations.filter((v) => v.status === 'pending').length;
  const missingAvailCount = workspace.staff.filter(
    (u) =>
      u.isActive &&
      u.role !== 'admin' &&
      !workspace.availabilityPlans.some((p) => p.userId === u.id && p.weekStart === planningWindow.weekStartIso)
  ).length;

  // Main Window when logged out
  if (!me) {
    return (
      <AuthView
        lang={lang}
        theme={theme}
        allowSelfRegistration={workspace.settings.allowSelfRegistration}
        localStaff={workspace.staff}
        onToggleLang={toggleLang}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onAuthenticated={handleAuthenticated}
        onRegisterLocalStaff={(created) =>
          setWorkspace((prev) => ({ ...prev, staff: [created, ...prev.staff] }))
        }
      />
    );
  }

  const visibleNotices = workspace.notices.filter((n) => isNoticeForUser(n, me));
  const unreadNotices = visibleNotices.filter((n) => !n.acknowledgedByIds.includes(me.id));
  const unreadWorkerNotesCount = workspace.workerMessages.filter((m) => !m.readByAdmin).length;
  const sidebarBadgeCount = isAdmin ? unreadWorkerNotesCount : unreadNotices.length;
  const blockingNotice = !isAdmin ? (unreadNotices.find((n) => n.mandatoryPopup) ?? null) : null;

  // ===== STAFF + SHARED HANDLERS =====
  const handleAcknowledgeNotice = (noticeId: string) => {
    if (!isDemo) {
      apiFetch(`/notices/${noticeId}/ack`, { method: 'POST' });
    }
    setWorkspace((prev) => ({
      ...prev,
      notices: prev.notices.map((n) =>
        n.id === noticeId && !n.acknowledgedByIds.includes(me.id)
          ? { ...n, acknowledgedByIds: [...n.acknowledgedByIds, me.id] }
          : n
      ),
    }));
  };

  const handleAddHours = (entry: Omit<HoursEntry, 'id' | 'sentToCompany'>) => {
    const item: HoursEntry = { ...entry, id: createClientId('hr'), status: 'draft', sentToCompany: false };
    setWorkspace((prev) => ({ ...prev, hours: [item, ...prev.hours] }));
    if (!isDemo) {
      apiFetch<{ entry: HoursEntry }>('/hours', { method: 'POST', body: entry }).then((res) => {
        if (res.ok && res.data.entry) {
          setWorkspace((prev) => ({
            ...prev,
            hours: prev.hours.map((h) => (h.id === item.id ? { ...res.data.entry, staffName: fullName(me) } : h)),
          }));
        }
      });
    }
  };

  const handleSaveShiftCheckInOut = (shift: ShiftItem, checkIn: string, checkOut: string) => {
    const now = new Date().toISOString();
    const tag = `[${shift.id}]`;
    const entryPayload: Omit<HoursEntry, 'id' | 'sentToCompany'> = {
      company: shift.company || 'catering',
      companyName: shift.client,
      userId: me.id,
      staffName: fullName(me),
      department: shift.department,
      date: shift.date,
      startTime: checkIn,
      breakMinutes: 0,
      endTime: checkOut,
      location: shift.location,
      notes: `Check-In/Out · ${shift.client} ${tag}`,
      status: 'submitted',
    };

    setWorkspace((prev) => {
      const existingIdx = prev.hours.findIndex(
        (h) => h.userId === me.id && h.date === shift.date && (h.notes?.includes(tag) || h.companyName === shift.client)
      );
      if (existingIdx >= 0) {
        const nextHours = [...prev.hours];
        nextHours[existingIdx] = {
          ...nextHours[existingIdx],
          ...entryPayload,
          sentToCompany: true,
          sentAt: now,
        };
        return { ...prev, hours: nextHours };
      }
      const created: HoursEntry = {
        ...entryPayload,
        id: createClientId('hr'),
        sentToCompany: true,
        sentAt: now,
      };
      return { ...prev, hours: [created, ...prev.hours] };
    });

    if (!isDemo) {
      apiFetch('/hours', { method: 'POST', body: entryPayload });
    }
  };

  const handleSendHours = (userId: string) => {
    const now = new Date().toISOString();
    if (!isDemo) apiFetch('/hours/send', { method: 'POST' });
    setWorkspace((prev) => ({
      ...prev,
      hours: prev.hours.map((h) =>
        h.userId === userId
          ? { ...h, sentToCompany: true, status: h.status === 'approved' ? 'approved' : 'submitted', sentAt: now }
          : h
      ),
    }));
  };

  const handleRequestVacation = (req: Omit<VacationRequest, 'id' | 'status' | 'createdAt'>) => {
    const item: VacationRequest = {
      ...req,
      id: `vac-${Date.now()}`,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({ ...prev, vacations: [item, ...prev.vacations] }));
    if (!isDemo) {
      apiFetch<{ vacation: VacationRequest }>('/vacations', { method: 'POST', body: req }).then((res) => {
        if (res.ok && res.data.vacation) {
          setWorkspace((prev) => ({
            ...prev,
            vacations: prev.vacations.map((v) =>
              v.id === item.id ? { ...res.data.vacation, staffName: fullName(me) } : v
            ),
          }));
        }
      });
    }
  };

  const handleSaveAvailability = (plan: Omit<WeeklyAvailabilityPlan, 'id' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    if (!isDemo) apiFetch('/availability', { method: 'PUT', body: plan });
    setWorkspace((prev) => {
      const idx = prev.availabilityPlans.findIndex(
        (p) => p.userId === plan.userId && p.weekStart === plan.weekStart
      );
      if (idx >= 0) {
        const nextPlans = [...prev.availabilityPlans];
        nextPlans[idx] = { ...nextPlans[idx], ...plan, updatedAt: now };
        return { ...prev, availabilityPlans: nextPlans };
      }
      const created: WeeklyAvailabilityPlan = { ...plan, id: `avail-${Date.now()}`, updatedAt: now };
      return { ...prev, availabilityPlans: [created, ...prev.availabilityPlans] };
    });
  };

  // ===== ADMIN HANDLERS =====
  const handleSaveSettings = (next: CompanySettings) => {
    setWorkspace((prev) => ({ ...prev, settings: next }));
    appendAudit('SETTINGS_UPDATED', `Optionen gespeichert (${next.hoursReportEmail})`);
    if (!isDemo) apiFetch('/admin/settings', { method: 'PUT', body: next });
  };

  const handleAddStaff = async (input: {
    username: string;
    password?: string;
    email?: string;
    firstName: string;
    lastName: string;
    phone: string;
    role: 'staff' | 'admin';
    departments: string[];
    preferredLanguage: AppLanguage;
  }): Promise<{ staff: StaffUser; temporaryPassword: string } | { error: string }> => {
    if (!isDemo) {
      const res = await apiFetch<{ staff: StaffUser; temporaryPassword: string }>('/admin/staff', {
        method: 'POST',
        body: input,
      });
      if (res.ok) {
        setWorkspace((prev) => ({ ...prev, staff: ensurePinnedCeo([res.data.staff, ...prev.staff]) }));
        appendAudit('STAFF_CREATED', `Konto erstellt: @${res.data.staff.username}`);
        return res.data;
      }
      if (res.status !== 0 && res.status < 500) return { error: res.error };
    }

    const exists = workspace.staff.some(
      (u) =>
        u.username.toLowerCase() === input.username.toLowerCase() ||
        (input.email && u.email.toLowerCase() === input.email.toLowerCase())
    );
    if (exists) {
      return { error: lang === 'de' ? 'Benutzername oder E-Mail existiert bereits.' : 'Username or email already exists.' };
    }
    const pin = input.password || generateLocalPin(6);
    const created: StaffUser = {
      id: `st-${Date.now()}`,
      username: input.username,
      email: input.email || `${input.username}@m-m.co.at`,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      role: input.role,
      departments: input.departments,
      preferredLanguage: input.preferredLanguage,
      isActive: true,
      twoFactorEnabled: false,
      localPin: pin,
    };
    setWorkspace((prev) => ({ ...prev, staff: ensurePinnedCeo([created, ...prev.staff]) }));
    appendAudit('STAFF_CREATED', `Konto erstellt: @${created.username} (${created.role})`);
    return { staff: created, temporaryPassword: pin };
  };

  const handleUpdateStaff = async (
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
  ): Promise<{ staff: StaffUser } | { error: string }> => {
    const target = workspace.staff.find((u) => u.id === staffId);
    if (!target) {
      return { error: lang === 'de' ? 'Mitarbeiter nicht gefunden.' : 'Employee not found.' };
    }

    const cleanedUsername = patch.username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 24);
    if (cleanedUsername.length < 2) {
      return {
        error:
          lang === 'de'
            ? 'Benutzername muss mindestens 2 Zeichen lang sein.'
            : 'Username must be at least 2 characters.',
      };
    }

    const cleanedEmail = patch.email.trim().toLowerCase();
    if (cleanedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      return {
        error: lang === 'de' ? 'Bitte eine gültige E-Mail-Adresse eingeben.' : 'Please enter a valid email address.',
      };
    }

    const conflict = workspace.staff.some(
      (u) =>
        u.id !== staffId &&
        (u.username.toLowerCase() === cleanedUsername ||
          (cleanedEmail && u.email.toLowerCase() === cleanedEmail))
    );
    if (conflict) {
      return {
        error:
          lang === 'de'
            ? 'Benutzername oder E-Mail wird bereits von einem anderen Mitarbeiter verwendet.'
            : 'Username or email is already used by another employee.',
      };
    }

    const finalFirstName = patch.firstName.trim() || target.firstName;
    const finalLastName = patch.lastName.trim() || target.lastName;
    const finalPhone = patch.phone.trim();
    const finalEmail = cleanedEmail || target.email;
    const finalDepts = patch.departments.length > 0 ? Array.from(new Set(patch.departments)) : target.departments;
    // Locked roles (e.g. Geschäftsführer) can NEVER have their role or active state changed
    const finalRole = target.roleLocked || target.id === me.id ? target.role : patch.role;
    const finalActive = target.roleLocked || target.id === me.id ? true : patch.isActive;

    const updatedUser: StaffUser = {
      ...target,
      firstName: finalFirstName,
      lastName: finalLastName,
      username: cleanedUsername,
      email: finalEmail,
      phone: finalPhone,
      role: finalRole,
      departments: finalDepts,
      isActive: finalActive,
    };

    if (!isDemo) {
      const res = await apiFetch<{ staff: StaffUser }>(`/admin/staff/${staffId}`, {
        method: 'PATCH',
        body: {
          firstName: finalFirstName,
          lastName: finalLastName,
          username: cleanedUsername,
          email: finalEmail,
          phone: finalPhone,
          role: finalRole,
          departments: finalDepts,
          isActive: finalActive,
        },
      });
      if (!res.ok && res.status !== 0 && res.status !== 404 && res.status < 500) {
        return { error: res.error };
      }
    }

    const nextFullName = fullName(updatedUser);
    setWorkspace((prev) => ({
      ...prev,
      staff: prev.staff.map((u) => (u.id === staffId ? updatedUser : u)),
      hours: prev.hours.map((h) => (h.userId === staffId ? { ...h, staffName: nextFullName } : h)),
      vacations: prev.vacations.map((v) => (v.userId === staffId ? { ...v, staffName: nextFullName } : v)),
    }));

    if (session && session.user.id === staffId) {
      const nextSession = { ...session, user: updatedUser };
      setSession(nextSession);
      savePersistedSession(nextSession);
    }

    appendAudit('STAFF_UPDATED', `Stammdaten bearbeitet: ${nextFullName} (@${cleanedUsername})`);
    return { staff: updatedUser };
  };

  const handleToggleStaffDept = (staffId: string, dept: string) => {
    const target = workspace.staff.find((u) => u.id === staffId);
    if (!target) return;
    const has = target.departments.includes(dept);
    const nextDepts = has ? target.departments.filter((d) => d !== dept) : [...target.departments, dept];
    if (nextDepts.length === 0) return;

    setWorkspace((prev) => ({
      ...prev,
      staff: prev.staff.map((u) => (u.id === staffId ? { ...u, departments: nextDepts } : u)),
    }));
    appendAudit('STAFF_UPDATED', `Bereiche geändert für @${target.username}: ${nextDepts.join(', ')}`);
    if (!isDemo) apiFetch(`/admin/staff/${staffId}`, { method: 'PATCH', body: { departments: nextDepts } });
  };

  const handleToggleStaffActive = (staffId: string) => {
    const target = workspace.staff.find((u) => u.id === staffId);
    if (!target || target.id === me.id || target.roleLocked) return;
    const nextActive = !target.isActive;
    setWorkspace((prev) => ({
      ...prev,
      staff: prev.staff.map((u) => (u.id === staffId ? { ...u, isActive: nextActive } : u)),
    }));
    appendAudit('STAFF_UPDATED', `@${target.username} ${nextActive ? 'aktiviert' : 'gesperrt'}`);
    if (!isDemo) apiFetch(`/admin/staff/${staffId}`, { method: 'PATCH', body: { isActive: nextActive } });
  };

  const handleResetStaffPassword = async (
    staffId: string,
    customPin?: string
  ): Promise<{ temporaryPassword: string } | { error: string }> => {
    if (!isDemo) {
      const res = await apiFetch<{ temporaryPassword: string }>(`/admin/staff/${staffId}/reset-password`, {
        method: 'POST',
        body: customPin ? { password: customPin } : {},
      });
      if (res.ok) {
        appendAudit('STAFF_PASSWORD_RESET', `Zahlen-Passwort neu gesetzt (${staffId})`);
        return { temporaryPassword: res.data.temporaryPassword };
      }
      if (res.status !== 0 && res.status < 500) return { error: res.error };
    }
    const nextPin = customPin || generateLocalPin(6);
    setWorkspace((prev) => ({
      ...prev,
      staff: prev.staff.map((u) => (u.id === staffId ? { ...u, localPin: nextPin } : u)),
    }));
    appendAudit('STAFF_PASSWORD_RESET', `Zahlen-Passwort neu gesetzt (${staffId})`);
    return { temporaryPassword: nextPin };
  };

  const handleRemoveStaff = (staffId: string) => {
    const target = workspace.staff.find((u) => u.id === staffId);
    if (!target || staffId === me.id || target.roleLocked) return;
    setWorkspace((prev) => ({ ...prev, staff: prev.staff.filter((u) => u.id !== staffId) }));
    appendAudit('STAFF_DELETED', `Konto entfernt (${fullName(target)} · @${target.username})`);
    if (!isDemo) apiFetch(`/admin/staff/${staffId}`, { method: 'DELETE' });
  };

  const handleOverrideAvailability = (plan: {
    userId: string;
    weekStart: string;
    availableDates: string[];
    notes: string;
    adminUnlocked: boolean;
  }) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => {
      const idx = prev.availabilityPlans.findIndex(
        (p) => p.userId === plan.userId && p.weekStart === plan.weekStart
      );
      if (idx >= 0) {
        const copy = [...prev.availabilityPlans];
        copy[idx] = { ...copy[idx], ...plan, updatedAt: now };
        return { ...prev, availabilityPlans: copy };
      }
      return {
        ...prev,
        availabilityPlans: [{ id: `avail-${Date.now()}`, ...plan, updatedAt: now }, ...prev.availabilityPlans],
      };
    });
    appendAudit('AVAILABILITY_OVERRIDE', `Admin-Override für KW ${plan.weekStart}`);
    if (!isDemo) apiFetch(`/admin/availability/${plan.userId}`, { method: 'PATCH', body: plan });
  };

  const handleCreateShift = (shift: Omit<ShiftItem, 'id' | 'updatedAt'>, notifyTeam: boolean): string => {
    const now = new Date().toISOString();
    const shiftUuid = createUuid();
    const created: ShiftItem = { ...shift, id: shiftUuid, updatedAt: now };
    setWorkspace((prev) => {
      const nextNotices = notifyTeam
        ? [
            {
              id: createClientId('not'),
              company: shift.company,
              title: `Neuer Dienst: ${shift.client} am ${shift.date} ab ${shift.startTime}`,
              body: `Standort: ${shift.location}. Bereich: ${shift.department}. Arbeitskleidung: ${shift.dressCode}.`,
              type: 'shift_change' as const,
              mandatoryPopup: true,
              targetScope: shift.assignedStaffIds.length > 0 ? ('staff' as const) : ('all' as const),
              targetUserIds: shift.assignedStaffIds,
              createdAt: now,
              createdBy: fullName(me),
              acknowledgedByIds: [me.id],
            },
            ...prev.notices,
          ]
        : prev.notices;
      return { ...prev, shifts: [created, ...prev.shifts], notices: nextNotices };
    });
    appendAudit('SHIFT_CREATED', `${shift.client} am ${shift.date} (${shift.assignedStaffIds.length} Leute)`);
    if (!isDemo) {
      enqueueShiftSync(shiftUuid, () =>
        apiFetch<{ shift: ShiftItem }>('/admin/shifts', {
          method: 'POST',
          body: { ...shift, id: shiftUuid, notifyTeam },
        })
      );
    }
    return shiftUuid;
  };

  const handleUpdateShift = (shiftId: string, patch: Partial<ShiftItem>) => {
    setWorkspace((prev) => ({
      ...prev,
      shifts: prev.shifts.map((s) =>
        s.id === shiftId ? { ...s, ...patch, updatedAt: new Date().toISOString() } : s
      ),
    }));
    appendAudit('SHIFT_UPDATED', `Dienst aktualisiert (${shiftId})`);
    if (!isDemo) {
      enqueueShiftSync(shiftId, () =>
        apiFetch(`/admin/shifts/${shiftId}`, { method: 'PATCH', body: patch })
      );
    }
  };

  const handleDeleteShift = (shiftId: string) => {
    setWorkspace((prev) => ({ ...prev, shifts: prev.shifts.filter((s) => s.id !== shiftId) }));
    appendAudit('SHIFT_DELETED', `Dienst gelöscht (${shiftId})`);
    if (!isDemo) {
      enqueueShiftSync(shiftId, () =>
        apiFetch(`/admin/shifts/${shiftId}`, { method: 'DELETE' })
      );
    }
  };

  const handleUpdateHours = (entryId: string, patch: Partial<HoursEntry>) => {
    setWorkspace((prev) => ({
      ...prev,
      hours: prev.hours.map((h) => (h.id === entryId ? { ...h, ...patch } : h)),
    }));
    appendAudit(
      patch.status === 'approved' ? 'HOURS_APPROVED' : 'HOURS_EDITED',
      `Stundeneintrag ${entryId} aktualisiert`
    );
    if (!isDemo) apiFetch(`/admin/hours/${entryId}`, { method: 'PATCH', body: patch });
  };

  const handleSendHoursEmail = async () => {
    if (!isDemo) {
      const res = await apiFetch<{ message: string }>('/admin/hours/send-email', { method: 'POST' });
      if (res.ok) return { ok: true, message: res.data.message };
    }
    appendAudit('HOURS_EMAIL_SENT', `Stundenbericht an ${workspace.settings.hoursReportEmail} gesendet`);
    return {
      ok: true,
      message:
        lang === 'de'
          ? `Stundenbericht wurde an ${workspace.settings.hoursReportEmail} übermittelt.`
          : `Hours report dispatched to ${workspace.settings.hoursReportEmail}.`,
    };
  };

  const handleDecideVacation = (vacationId: string, status: 'approved' | 'rejected', decisionNote?: string) => {
    setWorkspace((prev) => ({
      ...prev,
      vacations: prev.vacations.map((v) =>
        v.id === vacationId ? { ...v, status, decisionNote: decisionNote || v.decisionNote } : v
      ),
    }));
    appendAudit(
      status === 'approved' ? 'VACATION_APPROVED' : 'VACATION_REJECTED',
      `Urlaub ${vacationId} -> ${status}`
    );
    if (!isDemo) {
      apiFetch(`/admin/vacations/${vacationId}`, {
        method: 'PATCH',
        body: { status, decisionNote: decisionNote || '' },
      });
    }
  };

  const handleSendNotice = (notice: {
    company?: MmCompanyId;
    title: string;
    body: string;
    type: NoticeType;
    mandatoryPopup: boolean;
    targetScope?: NoticeTargetScope;
    targetUserIds?: string[];
    targetDepartments?: string[];
  }) => {
    const scope = notice.targetScope || 'all';
    const created: MandatoryNotice = {
      id: createClientId('not'),
      ...notice,
      targetScope: scope,
      targetUserIds: scope === 'staff' ? notice.targetUserIds || [] : [],
      targetDepartments: scope === 'department' ? notice.targetDepartments || [] : [],
      createdAt: new Date().toISOString(),
      createdBy: fullName(me),
      acknowledgedByIds: [me.id],
    };
    setWorkspace((prev) => ({ ...prev, notices: [created, ...prev.notices] }));
    appendAudit('NOTICE_SENT', `Meldung (${notice.type} · ${scope}): ${notice.title}`);
    if (!isDemo) {
      apiFetch<{ notice: MandatoryNotice }>('/admin/notices', {
        method: 'POST',
        body: {
          ...notice,
          company: notice.company || 'all',
          targetScope: scope,
          targetUserIds: created.targetUserIds,
          targetDepartments: created.targetDepartments,
        },
      });
    }
  };

  const handleSendWorkerMessage = (msg: {
    category: WorkerMessageCategory;
    subject: string;
    body: string;
  }) => {
    const created: WorkerMessage = {
      id: `wmsg-${Date.now()}`,
      userId: me.id,
      staffName: fullName(me),
      username: me.username,
      category: msg.category,
      subject: msg.subject,
      body: msg.body,
      readByAdmin: false,
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({ ...prev, workerMessages: [created, ...prev.workerMessages] }));
    if (!isDemo) {
      apiFetch<{ message: WorkerMessage }>('/worker-messages', { method: 'POST', body: msg }).then((res) => {
        if (res.ok && res.data.message) {
          setWorkspace((prev) => ({
            ...prev,
            workerMessages: prev.workerMessages.map((m) =>
              m.id === created.id ? { ...res.data.message, staffName: fullName(me), username: me.username } : m
            ),
          }));
        }
      });
    }
  };

  const handleMarkWorkerMessageRead = (messageId: string) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      workerMessages: prev.workerMessages.map((m) =>
        m.id === messageId ? { ...m, readByAdmin: true, readAt: now } : m
      ),
    }));
    if (!isDemo) apiFetch(`/admin/worker-messages/${messageId}/read`, { method: 'PATCH' });
  };

  const handleDeleteWorkerMessage = (messageId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      workerMessages: prev.workerMessages.filter((m) => m.id !== messageId),
    }));
    if (!isDemo) apiFetch(`/admin/worker-messages/${messageId}`, { method: 'DELETE' });
  };

  const handleDeleteNotice = (noticeId: string) => {
    setWorkspace((prev) => ({ ...prev, notices: prev.notices.filter((n) => n.id !== noticeId) }));
    appendAudit('NOTICE_DELETED', `Meldung gelöscht (${noticeId})`);
    if (!isDemo) apiFetch(`/admin/notices/${noticeId}`, { method: 'DELETE' });
  };

  const handleVerifyQrToken = async (
    token: string
  ): Promise<{ valid: boolean; staff?: StaffUser; error?: string }> => {
    if (!isDemo) {
      const res = await apiFetch<{ valid: boolean; staff?: StaffUser; error?: string }>('/qr/verify', {
        method: 'POST',
        body: { token },
      });
      if (res.ok && res.data.valid && res.data.staff) {
        const s = res.data.staff;
        setWorkspace((prev) => ({
          ...prev,
          checkIns: [
            {
              id: `chk-${Date.now()}`,
              userId: s.id,
              staffName: fullName(s),
              username: s.username,
              departments: s.departments,
              verifiedAt: new Date().toISOString(),
            },
            ...prev.checkIns,
          ],
        }));
        return { valid: true, staff: s };
      }
      if (!res.ok && res.status !== 0) return { valid: false, error: res.error };
    }

    // Local JSON QR badge verification fallback
    try {
      const parsed = JSON.parse(token) as { type?: string; userId?: string; username?: string };
      if (parsed.type === 'mm_staff_qr' && parsed.userId) {
        const found = workspace.staff.find((u) => u.id === parsed.userId && u.isActive);
        if (found) {
          setWorkspace((prev) => ({
            ...prev,
            checkIns: [
              {
                id: `chk-${Date.now()}`,
                userId: found.id,
                staffName: fullName(found),
                username: found.username,
                departments: found.departments,
                verifiedAt: new Date().toISOString(),
              },
              ...prev.checkIns,
            ],
          }));
          appendAudit('QR_BADGE_VERIFIED', `QR Check-In bestätigt für @${found.username}`);
          return { valid: true, staff: found };
        }
      }
    } catch {
      // not JSON
    }
    return {
      valid: false,
      error: lang === 'de' ? 'Ungültiger oder widerrufener QR-Token.' : 'Invalid or revoked QR token.',
    };
  };

  const adminSection = adminSectionFromView(view);

  return (
    <div className="app-container">
      <Sidebar
        currentView={view}
        onViewChange={setView}
        me={me}
        logoUrl={workspace.settings.logoUrl}
        companyName={workspace.settings.companyName}
        unread={sidebarBadgeCount}
        pendingVacations={pendingVacationsCount}
        missingAvailability={missingAvailCount}
        lang={lang}
        onToggleLang={toggleLang}
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((c) => !c)}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onLogout={handleLogout}
      />

      <div className="main-wrapper">
        <Topbar
          currentView={view}
          isAdmin={isAdmin}
          unread={sidebarBadgeCount}
          lang={lang}
          onToggleLang={toggleLang}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onViewChange={setView}
          onOpenSidebar={() => setSidebarOpen(true)}
          sidebarOpen={sidebarOpen}
          onPrimaryAction={() => setView(isAdmin ? 'admin-shifts' : 'hours')}
        />

        <main className="main-content">
          {isAdmin && adminSection && (
            <AdminView
              section={adminSection}
              me={me}
              lang={lang}
              staff={workspace.staff}
              shifts={workspace.shifts}
              hours={workspace.hours}
              vacations={workspace.vacations}
              notices={workspace.notices}
              workerMessages={workspace.workerMessages}
              availabilityPlans={workspace.availabilityPlans}
              auditLogs={workspace.auditLogs}
              checkIns={workspace.checkIns}
              settings={workspace.settings}
              onNavigate={setView}
              onAddStaff={handleAddStaff}
              onUpdateStaff={handleUpdateStaff}
              onToggleStaffDept={handleToggleStaffDept}
              onToggleStaffActive={handleToggleStaffActive}
              onResetStaffPassword={handleResetStaffPassword}
              onRemoveStaff={handleRemoveStaff}
              onToggleAvailabilityLock={(locked) =>
                handleSaveSettings({ ...workspace.settings, availabilityLocked: locked })
              }
              onOverrideAvailability={handleOverrideAvailability}
              onCreateShift={handleCreateShift}
              onUpdateShift={handleUpdateShift}
              onDeleteShift={handleDeleteShift}
              onUpdateHours={handleUpdateHours}
              onSendHoursEmail={handleSendHoursEmail}
              onDecideVacation={handleDecideVacation}
              onSendNotice={handleSendNotice}
              onDeleteNotice={handleDeleteNotice}
              onMarkWorkerMessageRead={handleMarkWorkerMessageRead}
              onDeleteWorkerMessage={handleDeleteWorkerMessage}
              onVerifyQrToken={handleVerifyQrToken}
            />
          )}

          {!isAdmin && view === 'dashboard' && (
            <DashboardView
              me={me}
              lang={lang}
              shifts={workspace.shifts}
              hours={workspace.hours}
              vacations={workspace.vacations}
              notices={visibleNotices}
              settings={workspace.settings}
              onSaveCheckInOut={handleSaveShiftCheckInOut}
              onNavigate={setView}
            />
          )}

          {!isAdmin && view === 'availability' && (
            <AvailabilityView
              me={me}
              lang={lang}
              shifts={workspace.shifts}
              notices={visibleNotices}
              settings={workspace.settings}
              availabilityLocked={Boolean(workspace.settings.availabilityLocked)}
              savedPlans={workspace.availabilityPlans.filter((p) => p.userId === me.id)}
              onSavePlan={handleSaveAvailability}
              onNavigate={setView}
            />
          )}

          {!isAdmin && view === 'calendar' && (
            <CalendarView
              me={me}
              lang={lang}
              shifts={workspace.shifts}
              hours={workspace.hours}
            />
          )}

          {!isAdmin && view === 'hours' && (
            <HoursView
              me={me}
              lang={lang}
              hours={workspace.hours}
              shifts={workspace.shifts}
              settings={workspace.settings}
              onAddHours={handleAddHours}
              onSendHours={handleSendHours}
            />
          )}

          {!isAdmin && view === 'vacation' && (
            <VacationView
              me={me}
              lang={lang}
              vacations={workspace.vacations}
              onRequestVacation={handleRequestVacation}
            />
          )}

          {!isAdmin && view === 'notifications' && (
            <NotificationsView
              me={me}
              lang={lang}
              notices={visibleNotices}
              mySentMessages={workspace.workerMessages.filter((m) => m.userId === me.id)}
              onAcknowledge={handleAcknowledgeNotice}
              onSendMessageToAdmin={handleSendWorkerMessage}
            />
          )}

          {!isAdmin && view === 'profile' && <ProfileView me={me} lang={lang} isDemo={isDemo} />}

          {view === 'settings' && (
            <SettingsView
              me={me}
              lang={lang}
              onToggleLang={toggleLang}
              theme={theme}
              onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              settings={workspace.settings}
              onSaveSettings={handleSaveSettings}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      <MobileNav currentView={view} onViewChange={setView} lang={lang} isAdmin={isAdmin} />

      {/* Mandatory Shift-Change / Company Notice Pop-Up (Pflicht-Pop-Up for staff) */}
      {blockingNotice && (
        <MandatoryPopupModal
          notice={blockingNotice}
          lang={lang}
          onAcknowledge={handleAcknowledgeNotice}
        />
      )}
    </div>
  );
}
