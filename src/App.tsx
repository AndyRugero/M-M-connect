import { useEffect, useState } from 'react';
import type { AppLanguage } from '@mm/shared';
import { DEMO_STAFF, loadWorkspace, saveWorkspace, type WorkspaceState } from './lib/mmStore';
import type {
  CompanySettings,
  HoursEntry,
  StaffUser,
  VacationRequest,
  WeeklyAvailabilityPlan,
} from './types/mmTypes';
import Sidebar from './features/Layout/Sidebar';
import Topbar from './features/Layout/Topbar';
import MobileNav from './features/Layout/MobileNav';
import MandatoryPopupModal from './features/Layout/MandatoryPopupModal';
import type { View } from './features/Layout/navigation';
import DashboardView from './features/Dashboard/DashboardView';
import AvailabilityView from './features/Availability/AvailabilityView';
import CalendarView from './features/Calendar/CalendarView';
import HoursView from './features/Hours/HoursView';
import VacationView from './features/Vacation/VacationView';
import NotificationsView from './features/Notifications/NotificationsView';
import ProfileView from './features/Profile/ProfileView';
import SettingsView from './features/Settings/SettingsView';
import './App.css';

export default function App() {
  // Login/Register and Admin are temporarily bypassed; app opens directly as worker Andy Rugero
  const [me] = useState<StaffUser>(DEMO_STAFF);
  const isDemo = true;
  const isAdmin = false;

  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadWorkspace());
  const [view, setView] = useState<View>('dashboard');
  const [lang, setLang] = useState<AppLanguage>(() => (localStorage.getItem('mm_lang') === 'en' ? 'en' : 'de'));
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('mm_theme') === 'light' ? 'light' : 'dark'));
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Apply theme attribute (light #FFFFFF default per Design-Handbuch, dark optional)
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

  const toggleLang = () => {
    const next: AppLanguage = lang === 'de' ? 'en' : 'de';
    setLang(next);
  };

  const unreadNotices = workspace.notices.filter((n) => !n.acknowledgedByIds.includes(me.id));
  const blockingNotice = unreadNotices.find((n) => n.mandatoryPopup) ?? null;

  const handleAcknowledgeNotice = (noticeId: string) => {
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
    const item: HoursEntry = { ...entry, id: `hr-${Date.now()}`, sentToCompany: false };
    setWorkspace((prev) => ({ ...prev, hours: [item, ...prev.hours] }));
  };

  const handleSendHours = (userId: string) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      hours: prev.hours.map((h) => (h.userId === userId ? { ...h, sentToCompany: true, sentAt: now } : h)),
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
  };

  const handleSaveSettings = (next: CompanySettings) => {
    setWorkspace((prev) => ({ ...prev, settings: next }));
  };

  const handleSaveAvailability = (plan: Omit<WeeklyAvailabilityPlan, 'id' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => {
      const idx = prev.availabilityPlans.findIndex(
        (p) => p.userId === plan.userId && p.weekStart === plan.weekStart
      );
      if (idx >= 0) {
        const nextPlans = [...prev.availabilityPlans];
        nextPlans[idx] = { ...nextPlans[idx], ...plan, updatedAt: now };
        return { ...prev, availabilityPlans: nextPlans };
      }
      const created: WeeklyAvailabilityPlan = {
        ...plan,
        id: `avail-${Date.now()}`,
        updatedAt: now,
      };
      return { ...prev, availabilityPlans: [created, ...prev.availabilityPlans] };
    });
  };

  return (
    <div className="app-container">
      <Sidebar
        currentView={view}
        onViewChange={setView}
        me={me}
        logoUrl={workspace.settings.logoUrl}
        companyName={workspace.settings.companyName}
        unread={unreadNotices.length}
        lang={lang}
        onToggleLang={toggleLang}
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((c) => !c)}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      />

      <div className="main-wrapper">
        <Topbar
          currentView={view}
          isAdmin={isAdmin}
          unread={unreadNotices.length}
          lang={lang}
          onToggleLang={toggleLang}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onViewChange={setView}
          onOpenSidebar={() => setSidebarOpen(true)}
          sidebarOpen={sidebarOpen}
          onPrimaryAction={() => setView('hours')}
        />

        <main className="main-content">
          {view === 'dashboard' && (
            <DashboardView
              me={me}
              lang={lang}
              shifts={workspace.shifts}
              hours={workspace.hours}
              vacations={workspace.vacations}
              notices={workspace.notices}
              onNavigate={setView}
            />
          )}

          {view === 'availability' && (
            <AvailabilityView
              me={me}
              lang={lang}
              shifts={workspace.shifts}
              savedPlans={workspace.availabilityPlans.filter((p) => p.userId === me.id)}
              onSavePlan={handleSaveAvailability}
              onNavigate={setView}
            />
          )}

          {view === 'calendar' && <CalendarView me={me} lang={lang} shifts={workspace.shifts} />}

          {view === 'hours' && (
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

          {view === 'vacation' && (
            <VacationView
              me={me}
              lang={lang}
              vacations={workspace.vacations}
              onRequestVacation={handleRequestVacation}
            />
          )}

          {view === 'notifications' && (
            <NotificationsView
              me={me}
              lang={lang}
              notices={workspace.notices}
              onAcknowledge={handleAcknowledgeNotice}
            />
          )}

          {view === 'profile' && <ProfileView me={me} lang={lang} isDemo={isDemo} />}

          {view === 'settings' && (
            <SettingsView
              me={me}
              lang={lang}
              onToggleLang={toggleLang}
              theme={theme}
              onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              settings={workspace.settings}
              onSaveSettings={handleSaveSettings}
            />
          )}
        </main>
      </div>

      <MobileNav currentView={view} onViewChange={setView} lang={lang} />

      {/* Mandatory Shift-Change / Company Notice Pop-Up (Pflicht-Pop-Up) */}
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
