import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  Bell,
  BellRing,
  Briefcase,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  Clock,
  LayoutDashboard,
  Palmtree,
  QrCode,
  ScanLine,
  ScrollText,
  Settings,
  Users,
} from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { t } from '../../lib/i18n';

export type AdminSection =
  | 'overview'
  | 'staff'
  | 'availability'
  | 'shifts'
  | 'hours'
  | 'vacations'
  | 'notices'
  | 'qr'
  | 'audit';

export type View =
  | 'dashboard'
  | 'availability'
  | 'calendar'
  | 'hours'
  | 'vacation'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'admin-overview'
  | 'admin-staff'
  | 'admin-availability'
  | 'admin-shifts'
  | 'admin-hours'
  | 'admin-vacations'
  | 'admin-notices'
  | 'admin-qr'
  | 'admin-audit';

export interface NavItem {
  view: View;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

export function adminSectionFromView(view: View): AdminSection | null {
  if (!view.startsWith('admin-')) return null;
  return view.replace('admin-', '') as AdminSection;
}

export function viewLabel(view: View, lang: AppLanguage): string {
  switch (view) {
    case 'dashboard':
      return t(lang, 'myShift');
    case 'availability':
      return t(lang, 'nextWeekAvailabilityNav');
    case 'calendar':
      return t(lang, 'calendar');
    case 'hours':
      return t(lang, 'hours');
    case 'vacation':
      return t(lang, 'vacation');
    case 'notifications':
      return t(lang, 'notifications');
    case 'profile':
      return t(lang, 'profile');
    case 'settings':
      return t(lang, 'settings');
    case 'admin-overview':
      return t(lang, 'adminOverview');
    case 'admin-staff':
      return t(lang, 'adminStaffTab');
    case 'admin-availability':
      return t(lang, 'adminAvailability');
    case 'admin-shifts':
      return t(lang, 'adminShiftsTab');
    case 'admin-hours':
      return t(lang, 'adminStatsTab');
    case 'admin-vacations':
      return t(lang, 'adminVacationTab');
    case 'admin-notices':
      return t(lang, 'adminNotices');
    case 'admin-qr':
      return t(lang, 'adminQr');
    case 'admin-audit':
      return t(lang, 'adminAudit');
  }
}

export function navGroupsFor({
  isAdmin,
  unread,
  pendingVacations = 0,
  missingAvailability = 0,
  lang,
}: {
  isAdmin: boolean;
  unread: number;
  pendingVacations?: number;
  missingAvailability?: number;
  lang: AppLanguage;
}): NavGroup[] {
  if (isAdmin) {
    return [
      {
        id: 'admin-ops',
        label: t(lang, 'groupAdminOps'),
        items: [
          { view: 'admin-overview', label: t(lang, 'adminOverview'), icon: LayoutDashboard },
          { view: 'admin-staff', label: t(lang, 'adminStaffTab'), icon: Users },
          {
            view: 'admin-availability',
            label: t(lang, 'adminAvailability'),
            icon: CalendarCheck2,
            badge: missingAvailability,
          },
          { view: 'admin-shifts', label: t(lang, 'adminShiftsTab'), icon: CalendarPlus },
          { view: 'admin-hours', label: t(lang, 'adminStatsTab'), icon: BarChart3 },
          {
            view: 'admin-vacations',
            label: t(lang, 'adminVacationTab'),
            icon: Palmtree,
            badge: pendingVacations,
          },
        ],
      },
      {
        id: 'admin-system',
        label: t(lang, 'groupAdminSystem'),
        items: [
          { view: 'admin-notices', label: t(lang, 'adminNotices'), icon: BellRing, badge: unread },
          { view: 'admin-qr', label: t(lang, 'adminQr'), icon: ScanLine },
          { view: 'settings', label: t(lang, 'settings'), icon: Settings },
          { view: 'admin-audit', label: t(lang, 'adminAudit'), icon: ScrollText },
        ],
      },
    ];
  }

  return [
    {
      id: 'main',
      label: t(lang, 'groupMain'),
      items: [
        { view: 'dashboard', label: t(lang, 'myShift'), icon: Briefcase },
        { view: 'availability', label: t(lang, 'nextWeekAvailabilityNav'), icon: CalendarCheck2 },
        { view: 'calendar', label: t(lang, 'calendar'), icon: CalendarDays },
        { view: 'hours', label: t(lang, 'hours'), icon: Clock },
        { view: 'vacation', label: t(lang, 'vacation'), icon: Palmtree },
        { view: 'notifications', label: t(lang, 'notifications'), icon: Bell, badge: unread },
      ],
    },
    {
      id: 'account',
      label: t(lang, 'groupAccount'),
      items: [
        { view: 'profile', label: t(lang, 'profile'), icon: QrCode },
        { view: 'settings', label: t(lang, 'settings'), icon: Settings },
      ],
    },
  ];
}

export function searchNav(groups: NavGroup[], query: string): NavItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return groups.flatMap((g) => g.items).filter((item) => item.label.toLowerCase().includes(q));
}
