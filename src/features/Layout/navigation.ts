import type { LucideIcon } from 'lucide-react';
import {
  Bell,
  Briefcase,
  CalendarCheck2,
  CalendarDays,
  Clock,
  Palmtree,
  QrCode,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { t } from '../../lib/i18n';

export type View =
  | 'dashboard'
  | 'availability'
  | 'calendar'
  | 'hours'
  | 'vacation'
  | 'notifications'
  | 'profile'
  | 'admin'
  | 'settings';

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
    case 'admin':
      return t(lang, 'admin');
    case 'settings':
      return t(lang, 'settings');
  }
}

export function navGroupsFor({
  isAdmin,
  unread,
  lang,
}: {
  isAdmin: boolean;
  unread: number;
  lang: AppLanguage;
}): NavGroup[] {
  const groups: NavGroup[] = [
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

  if (isAdmin) {
    groups.push({
      id: 'admin',
      label: t(lang, 'groupAdmin'),
      items: [{ view: 'admin', label: t(lang, 'admin'), icon: ShieldCheck }],
    });
  }

  return groups;
}

export function searchNav(groups: NavGroup[], query: string): NavItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return groups.flatMap((g) => g.items).filter((item) => item.label.toLowerCase().includes(q));
}

