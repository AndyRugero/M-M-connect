import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Building2, Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { KUNDEN_LIST } from '../data/kundenList';
import './KundenPicker.css';

interface KundenPickerProps {
  value: string;
  onChange: (next: string) => void;
  lang?: AppLanguage;
  placeholder?: string;
  /** Optional additional customer names (e.g. already used in existing shifts) */
  extraOptions?: string[];
  compact?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

export default function KundenPicker({
  value,
  onChange,
  lang = 'de',
  placeholder,
  extraOptions = [],
  compact = false,
  disabled = false,
  ariaLabel,
}: KundenPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 300,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const allCustomers = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of [...KUNDEN_LIST, ...extraOptions]) {
      const clean = raw.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
    return out;
  }, [extraOptions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allCustomers;
    return allCustomers.filter((item) => item.toLowerCase().includes(q));
  }, [allCustomers, query]);

  const exactMatch = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return allCustomers.some((item) => item.toLowerCase() === q);
  }, [allCustomers, query]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = Math.min(Math.max(rect.width, 280), Math.min(360, window.innerWidth - 16));
    const popH = 360;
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

  const choose = (nextVal: string) => {
    onChange(nextVal);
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
            aria-label={lang === 'de' ? 'Kundenliste' : 'Customer list'}
            style={{ top: pos.top, left: pos.left, width: pos.width }}
          >
            <div className="mm-kp-head">
              <span className="mm-kp-head-title">
                {lang === 'de' ? 'Kunde / Projekt wählen' : 'Select Client / Project'}
              </span>
              <span className="mm-kp-head-count">{allCustomers.length}</span>
            </div>

            <div className="mm-kp-search-wrap">
              <Search size={14} aria-hidden="true" className="mm-kp-search-icon" />
              <input
                ref={searchInputRef}
                type="text"
                className="mm-kp-search"
                placeholder={
                  lang === 'de'
                    ? 'Suchen oder neuen Kunden eintippen…'
                    : 'Search or type a new customer…'
                }
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filtered.length === 1) {
                      choose(filtered[0]);
                    } else if (query.trim()) {
                      choose(query.trim());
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
              {filtered.map((customer) => {
                const selected = value.trim().toLowerCase() === customer.toLowerCase();
                return (
                  <button
                    key={customer}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`mm-kp-opt ${selected ? 'is-selected' : ''}`}
                    onClick={() => choose(customer)}
                  >
                    <span className="mm-kp-opt-label">{customer}</span>
                    {selected && <Check size={14} aria-hidden="true" style={{ flexShrink: 0 }} />}
                  </button>
                );
              })}

              {filtered.length === 0 && !query.trim() && (
                <div className="mm-kp-empty">
                  {lang === 'de' ? 'Noch keine Kunden eingetragen.' : 'No customers listed yet.'}
                </div>
              )}

              {query.trim() && !exactMatch && (
                <button
                  type="button"
                  className="mm-kp-opt mm-kp-opt--custom"
                  onClick={() => choose(query.trim())}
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
                onClick={() => choose('')}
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
