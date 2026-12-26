import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Building2, Check, ChevronDown, MapPin, Plus, Search, X } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { KUNDEN_DIRECTORY, type KundenDirectoryEntry } from '../data/kundenList';
import { MM_COMPANIES, type MmCompanyId } from '../types/mmTypes';
import './KundenPicker.css';

interface KundenPickerProps {
  value: string;
  onChange: (next: string) => void;
  /** Called with full directory entry (client + address + company) when choosing from list */
  onSelectEntry?: (entry: KundenDirectoryEntry) => void;
  lang?: AppLanguage;
  placeholder?: string;
  /** Optional extra customer entries (e.g. from existing shifts) */
  extraEntries?: { client: string; address?: string; company?: MmCompanyId }[];
  /** Optional legacy plain string options */
  extraOptions?: string[];
  compact?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

export default function KundenPicker({
  value,
  onChange,
  onSelectEntry,
  lang = 'de',
  placeholder,
  extraEntries = [],
  extraOptions = [],
  compact = false,
  disabled = false,
  ariaLabel,
}: KundenPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState<'all' | MmCompanyId>('all');
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 340,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const allEntries = useMemo<KundenDirectoryEntry[]>(() => {
    const seen = new Set<string>();
    const out: KundenDirectoryEntry[] = [];

    for (const item of KUNDEN_DIRECTORY) {
      const clean = item.client.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }

    for (const extra of extraEntries) {
      const clean = (extra.client || '').trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        client: clean,
        address: (extra.address || '').trim(),
        company: extra.company || 'catering',
      });
    }

    for (const raw of extraOptions) {
      const clean = (raw || '').trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ client: clean, address: '', company: 'catering' });
    }

    return out;
  }, [extraEntries, extraOptions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEntries.filter((item) => {
      if (companyFilter !== 'all' && item.company !== companyFilter) return false;
      if (!q) return true;
      return (
        item.client.toLowerCase().includes(q) ||
        item.address.toLowerCase().includes(q) ||
        (item.parentCustomer ? item.parentCustomer.toLowerCase().includes(q) : false)
      );
    });
  }, [allEntries, companyFilter, query]);

  const exactMatch = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return allEntries.some((item) => item.client.toLowerCase() === q);
  }, [allEntries, query]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = Math.min(Math.max(rect.width, 320), Math.min(410, window.innerWidth - 16));
    const popH = 420;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popH + 8 || spaceBelow >= rect.top
        ? Math.min(window.innerHeight - popH - 8, rect.bottom + 6)
        : Math.max(8, rect.top - popH - 6);
    const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - popW - 8));
    setPos({ top, left, width: popW });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const frame = window.requestAnimationFrame(() => {
      const active = listRef.current?.querySelector<HTMLElement>('.is-selected');
      active?.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!popoverRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScrollOrResize = () => updatePosition();

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open]);

  const chooseEntry = (entry: KundenDirectoryEntry) => {
    onChange(entry.client);
    onSelectEntry?.(entry);
    setQuery('');
    setOpen(false);
  };

  const chooseCustom = (customClient: string) => {
    onChange(customClient);
    setQuery('');
    setOpen(false);
  };

  const displayPlaceholder =
    placeholder || (lang === 'de' ? 'Kunde wählen (scrollen)…' : 'Choose customer (scroll)…');

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || (lang === 'de' ? 'Kunde / Projekt wählen' : 'Select client / project')}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`mm-kp-trigger ${compact ? 'mm-kp-trigger--compact' : ''} ${open ? 'is-open' : ''}`}
        onClick={() => {
          if (disabled) return;
          setQuery('');
          setOpen((o) => !o);
        }}
      >
        <span className={`mm-kp-trigger-val ${value ? '' : 'is-placeholder'}`}>
          <Building2 size={compact ? 13 : 15} aria-hidden="true" className="mm-kp-icon" />
          <span className="mm-kp-trigger-text">{value || displayPlaceholder}</span>
        </span>
        <ChevronDown
          size={compact ? 14 : 15}
          aria-hidden="true"
          className={`mm-kp-chevron ${open ? 'is-open' : ''}`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            className="mm-kp-popover"
            role="dialog"
            aria-label={lang === 'de' ? 'Kunden- und Standortliste' : 'Customer and venue list'}
            style={{ top: pos.top, left: pos.left, width: pos.width }}
          >
            <div className="mm-kp-head">
              <span className="mm-kp-head-title">
                {lang === 'de' ? 'Kunde & Standort wählen' : 'Select Client & Location'}
              </span>
              <span className="mm-kp-head-count">{filtered.length}</span>
            </div>

            <div className="mm-kp-filters" role="group" aria-label={lang === 'de' ? 'Nach Firma filtern' : 'Filter by company'}>
              {(['all', 'management', 'catering', 'foodworks'] as const).map((cid) => (
                <button
                  key={cid}
                  type="button"
                  className={`mm-kp-filter-pill ${companyFilter === cid ? 'is-active' : ''}`}
                  onClick={() => setCompanyFilter(cid)}
                >
                  {cid === 'all'
                    ? lang === 'de'
                      ? 'Alle'
                      : 'All'
                    : cid === 'management'
                      ? 'Management'
                      : cid === 'catering'
                        ? 'Catering'
                        : 'Foodworks'}
                </button>
              ))}
            </div>

            <div className="mm-kp-search-wrap">
              <Search size={14} aria-hidden="true" className="mm-kp-search-icon" />
              <input
                ref={searchInputRef}
                type="text"
                className="mm-kp-search"
                placeholder={
                  lang === 'de'
                    ? 'Kunde, Standort oder Ort suchen…'
                    : 'Search client, venue, or city…'
                }
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filtered.length === 1) {
                      chooseEntry(filtered[0]);
                    } else if (query.trim()) {
                      chooseCustom(query.trim());
                    }
                  }
                }}
              />
              {query && (
                <button
                  type="button"
                  className="mm-kp-clear-q"
                  onClick={() => setQuery('')}
                  aria-label={lang === 'de' ? 'Suche leeren' : 'Clear search'}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div ref={listRef} className="mm-kp-list" role="listbox" aria-label="Kunden">
              {filtered.map((entry) => {
                const selected = value.trim().toLowerCase() === entry.client.toLowerCase();
                const dotColor = MM_COMPANIES[entry.company].color;
                return (
                  <button
                    key={entry.client}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`mm-kp-opt ${selected ? 'is-selected' : ''}`}
                    onClick={() => chooseEntry(entry)}
                  >
                    <span className="mm-kp-opt-body">
                      <span className="mm-kp-opt-top">
                        <span
                          className="mm-kp-company-dot"
                          style={{ background: dotColor }}
                          aria-hidden="true"
                        />
                        <span className="mm-kp-opt-label">{entry.client}</span>
                      </span>
                      <span className="mm-kp-opt-addr">
                        <MapPin size={11} aria-hidden="true" style={{ flexShrink: 0 }} />
                        <span>
                          {entry.address ||
                            (lang === 'de' ? 'Standort offen (manuell eintragen)' : 'Location open (type manually)')}
                        </span>
                      </span>
                    </span>
                    {selected && <Check size={14} aria-hidden="true" style={{ flexShrink: 0 }} />}
                  </button>
                );
              })}

              {filtered.length === 0 && !query.trim() && (
                <div className="mm-kp-empty">
                  {lang === 'de' ? 'Keine Kunden in diesem Bereich.' : 'No customers in this filter.'}
                </div>
              )}

              {query.trim() && !exactMatch && (
                <button
                  type="button"
                  className="mm-kp-opt mm-kp-opt--custom"
                  onClick={() => chooseCustom(query.trim())}
                >
                  <Plus size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
                  <span className="mm-kp-opt-label">
                    {lang === 'de' ? `„${query.trim()}“ übernehmen` : `Use "${query.trim()}"`}
                  </span>
                </button>
              )}
            </div>

            <div className="mm-kp-foot">
              <button
                type="button"
                className="mm-kp-clear-btn"
                onClick={() => chooseCustom('')}
                disabled={!value}
              >
                {lang === 'de' ? 'Leeren' : 'Clear'}
              </button>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => setOpen(false)}
              >
                <Check size={13} /> {lang === 'de' ? 'Fertig' : 'Done'}
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
