import { useEffect, useRef, useState } from 'react';
import { ChevronsLeft, ChevronsUpDown, Globe, LogOut, Moon, Settings, Sun, X } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { fullName, initialsOf, type StaffUser } from '../../types/mmTypes';
import { t } from '../../lib/i18n';
import { navGroupsFor, type View } from './navigation';
import './Sidebar.css';

interface SidebarProps {
  currentView: View;
  onViewChange: (view: View) => void;
  me: StaffUser;
  logoUrl: string;
  companyName: string;
  unread: number;
  pendingVacations?: number;
  missingAvailability?: number;
  lang: AppLanguage;
  onToggleLang: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  open: boolean;
  onClose: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLogout?: () => void;
}

const DEFAULT_LOGO_PATHS = new Set([
  '',
  '/brand/mm-logo.svg',
  '/brand/MM_Connect_Logo.svg',
  '/brand/MM_Connect_Logo_weiss.svg',
  '/brand/MM_Connect_Icon.svg',
]);

export default function Sidebar({
  currentView,
  onViewChange,
  me,
  logoUrl,
  companyName,
  unread,
  pendingVacations = 0,
  missingAvailability = 0,
  lang,
  onToggleLang,
  collapsed,
  onToggleCollapsed,
  open,
  onClose,
  theme,
  onToggleTheme,
  onLogout,
}: SidebarProps) {
  const isAdmin = me.role === 'admin';
  const groups = navGroupsFor({ isAdmin, unread, pendingVacations, missingAvailability, lang });
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const profileBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        profileBtnRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!menuRef.current?.contains(target) && !profileBtnRef.current?.contains(target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  const go = (view: View) => {
    setMenuOpen(false);
    onViewChange(view);
    onClose();
  };

  // On the #202328 dark rail, always use the official white M&M Connect logo unless a custom external logo URL was configured
  const useOfficialBrand = DEFAULT_LOGO_PATHS.has((logoUrl || '').trim());
  const fullLogoSrc = useOfficialBrand ? '/brand/MM_Connect_Logo_weiss.svg' : logoUrl;
  const iconLogoSrc = useOfficialBrand ? '/brand/MM_Connect_Icon.svg' : logoUrl;

  return (
    <>
      <div className={`sidebar-backdrop ${open ? 'is-open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside
        id="app-sidebar"
        className={`sidebar ${collapsed ? 'is-collapsed' : ''} ${open ? 'is-open' : ''}`}
        aria-label="Main navigation"
      >
        <div className="sidebar-brand">
          <img
            className="sidebar-logo-full"
            src={fullLogoSrc}
            alt={companyName || 'M&M Connect'}
            width={161}
            height={40}
          />
          <img
            className="sidebar-logo-icon"
            src={iconLogoSrc}
            alt={companyName || 'M&M Connect'}
            width={36}
            height={36}
          />
          <button
            type="button"
            className="btn-icon sidebar-collapse"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Navigation ausklappen' : 'Navigation einklappen'}
            aria-expanded={!collapsed}
          >
            <ChevronsLeft size={16} />
          </button>
          <button type="button" className="btn-icon sidebar-close" onClick={onClose} aria-label="Menü schließen">
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {groups.map((group) => (
            <div key={group.id} className="sidebar-group">
              <div className="sidebar-group-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = currentView === item.view;
                return (
                  <button
                    key={item.view}
                    type="button"
                    className={`sidebar-link ${active ? 'is-active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => go(item.view)}
                    title={collapsed ? item.label : undefined}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span className="sidebar-link-label">{item.label}</span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="sidebar-badge">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          {menuOpen && (
            <div ref={menuRef} className="sidebar-menu" role="menu">
              <button type="button" role="menuitem" onClick={() => go('settings')}>
                <Settings size={15} aria-hidden="true" /> {t(lang, 'settings')}
              </button>
              <button type="button" role="menuitem" onClick={onToggleLang}>
                <Globe size={15} aria-hidden="true" /> {lang === 'de' ? 'Auf Englisch wechseln (EN)' : 'Auf Deutsch wechseln (DE)'}
              </button>
              <button type="button" role="menuitem" onClick={onToggleTheme}>
                {theme === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
                {theme === 'dark' ? (lang === 'de' ? 'Helle Ansicht' : 'Light Mode') : (lang === 'de' ? 'Dunkle Ansicht' : 'Dark Mode')}
              </button>
              {onLogout && (
                <button type="button" role="menuitem" className="is-danger" onClick={onLogout}>
                  <LogOut size={15} aria-hidden="true" /> {t(lang, 'logout')}
                </button>
              )}
            </div>
          )}

          <button
            ref={profileBtnRef}
            type="button"
            className="sidebar-profile"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span className="avatar avatar--sm">{initialsOf(me)}</span>
            <span className="sidebar-profile-text">
              <span className="sidebar-profile-name">{fullName(me)}</span>
              <span className="sidebar-profile-role">
                {me.role === 'admin' ? 'Admin · Büro' : me.departments[0] || 'Team'}
              </span>
            </span>
            <ChevronsUpDown size={15} className="sidebar-profile-chevron" aria-hidden="true" />
          </button>
        </div>
      </aside>
    </>
  );
}
