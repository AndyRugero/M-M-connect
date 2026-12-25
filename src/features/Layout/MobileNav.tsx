import {
  Briefcase,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  Clock,
  LayoutDashboard,
  QrCode,
  Settings,
  Users,
} from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import type { View } from './navigation';
import './MobileNav.css';

interface MobileNavProps {
  currentView: View;
  onViewChange: (view: View) => void;
  lang: AppLanguage;
  isAdmin?: boolean;
}

export default function MobileNav({ currentView, onViewChange, lang, isAdmin = false }: MobileNavProps) {
  const items: { view: View; label: string; icon: typeof Briefcase }[] = isAdmin
    ? [
        { view: 'admin-overview', label: lang === 'de' ? 'Start' : 'Home', icon: LayoutDashboard },
        { view: 'admin-staff', label: lang === 'de' ? 'Team' : 'Staff', icon: Users },
        { view: 'admin-availability', label: lang === 'de' ? 'Plan' : 'Avail', icon: CalendarCheck2 },
        { view: 'admin-shifts', label: lang === 'de' ? 'Dienste' : 'Shifts', icon: CalendarPlus },
        { view: 'settings', label: lang === 'de' ? 'Optionen' : 'Options', icon: Settings },
      ]
    : [
        { view: 'dashboard', label: lang === 'de' ? 'Dienst' : 'Shift', icon: Briefcase },
        { view: 'availability', label: lang === 'de' ? 'Planen' : 'Plan', icon: CalendarCheck2 },
        { view: 'calendar', label: lang === 'de' ? 'Kalender' : 'Calendar', icon: CalendarDays },
        { view: 'hours', label: lang === 'de' ? 'Stunden' : 'Hours', icon: Clock },
        { view: 'profile', label: lang === 'de' ? 'Profil' : 'Profile', icon: QrCode },
      ];

  return (
    <nav
      className="mm-mobile-nav"
      aria-label={lang === 'de' ? 'Mobile Navigation' : 'Mobile navigation'}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = currentView === item.view;
        return (
          <button
            key={item.view}
            type="button"
            className={`mm-mobile-nav-btn ${active ? 'is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => onViewChange(item.view)}
          >
            <Icon size={20} aria-hidden="true" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
