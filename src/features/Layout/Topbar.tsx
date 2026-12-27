import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Bell, CalendarDays, ChevronRight, Globe, Menu, Moon, Search, Sun } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { t } from '../../lib/i18n';
import { navGroupsFor, searchNav, viewLabel, type View } from './navigation';
import './Topbar.css';

interface TopbarProps {
  currentView: View;
  isAdmin: boolean;
  unread: number;
  lang: AppLanguage;
  onToggleLang: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onViewChange: (view: View) => void;
  onOpenSidebar: () => void;
  sidebarOpen: boolean;
  onPrimaryAction: () => void;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export default function Topbar({
  currentView,
  isAdmin,
  unread,
  lang,
  onToggleLang,
  theme,
  onToggleTheme,
  onViewChange,
  onOpenSidebar,
  sidebarOpen,
  onPrimaryAction: _onPrimaryAction,
}: TopbarProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const results = useMemo(
    () => searchNav(navGroupsFor({ isAdmin, unread, lang }), query),
    [isAdmin, unread, lang, query]
  );
  const showResults = focused && query.trim().length > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const choose = (view: View) => {
    onViewChange(view);
    setQuery('');
    inputRef.current?.blur();
  };

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter') {
      const hit = results[activeIndex];
      if (hit) choose(hit.view);
    } else if (e.key === 'Escape') {
      setQuery('');
      inputRef.current?.blur();
    }
  };

  return (
    <header className="topbar">
      <button
        type="button"
        className="btn-icon topbar-menu"
        onClick={onOpenSidebar}
        aria-label="Open menu"
        aria-controls="app-sidebar"
        aria-expanded={sidebarOpen}
      >
        <Menu size={20} />
      </button>

      <button
        type="button"
        className="topbar-mobile-brand"
        onClick={() => onViewChange(isAdmin ? 'admin-overview' : 'dashboard')}
        aria-label="M&M Connect"
      >
        <img
          src={theme === 'dark' ? '/brand/MM_Connect_Logo_weiss.svg' : '/brand/MM_Connect_Logo.svg'}
          alt="M&M Connect"
          width={112}
          height={28}
        />
      </button>

      <nav className="topbar-crumbs" aria-label="Breadcrumb">
        <button type="button" className="topbar-crumb-home" onClick={() => onViewChange(isAdmin ? 'admin-overview' : 'dashboard')}>
          {t(lang, 'home')}
        </button>
        <ChevronRight size={14} aria-hidden="true" />
        <span aria-current="page">{viewLabel(currentView, lang)}</span>
      </nav>

      <div className="topbar-search">
        <Search size={16} className="topbar-search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-label={t(lang, 'searchPages')}
          aria-expanded={showResults}
          aria-controls={listId}
          placeholder={t(lang, 'searchPages')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onSearchKey}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 120)}
        />
        <span className="kbd topbar-kbd" aria-hidden="true">
          {isMac ? '⌘' : 'Ctrl'} K
        </span>
        {showResults && (
          <ul id={listId} className="topbar-results" role="listbox">
            {results.length === 0 ? (
              <li className="topbar-results-empty">{lang === 'de' ? 'Keine Treffer' : 'No matches'}</li>
            ) : (
              results.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <li
                    key={item.view}
                    role="option"
                    aria-selected={idx === activeIndex}
                    className={idx === activeIndex ? 'is-active' : ''}
                    onMouseDown={() => choose(item.view)}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{item.label}</span>
                  </li>
                );
              })
            )}
          </ul>
        )}
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={onToggleLang}
          title={t(lang, 'languageLabel')}
          style={{ gap: 5, fontWeight: 800 }}
        >
          <Globe size={14} aria-hidden="true" />
          <span>{lang.toUpperCase()}</span>
        </button>

        <button
          type="button"
          className="btn-icon"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        <button
          type="button"
          className="btn-icon"
          onClick={() => onViewChange(isAdmin ? 'admin-notices' : 'notifications')}
          aria-label={t(lang, 'notifications')}
          style={{ position: 'relative' }}
        >
          <Bell size={18} />
          {unread > 0 && <span className="topbar-dot" aria-hidden="true" />}
        </button>

        {!isAdmin && (
          <button
            type="button"
            className="btn btn--sm topbar-cta"
            style={{ background: '#166534', borderColor: '#166534', color: '#ffffff' }}
            onClick={() => onViewChange('calendar')}
          >
            <CalendarDays size={15} aria-hidden="true" />
            <span className="topbar-cta-label">{lang === 'de' ? 'Mein Dienstplan' : 'My Dienstplan'}</span>
          </button>
        )}
      </div>
    </header>
  );
}

