import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Briefcase, Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { getAbteilungenForKunde } from '../data/kundenList';
import './KundenPicker.css';

interface AbteilungPickerProps {
  value: string;
  onChange: (next: string) => void;
  /** Currently selected Kunde / Standort so venue-specific Abteilungen appear first (e.g. DO & CO DMG -> Warme Küche, Halal, Patisserie, Pre-Cut) */
  selectedClient?: string;
  extraDepartments?: string[];
  lang?: AppLanguage;
  compact?: boolean;
  placeholder?: string;
}

export default function AbteilungPicker({
  value,
  onChange,
  selectedClient = '',
  extraDepartments = [],
  lang = 'de',
  compact = false,
  placeholder,
}: AbteilungPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 300,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const { venueSpecific, general } = useMemo(
    () => getAbteilungenForKunde(selectedClient, extraDepartments),
    [selectedClient, extraDepartments]
  );

  const qLower = query.trim().toLowerCase();
  const filteredVenue = useMemo(
    () => (qLower ? venueSpecific.filter((d) => d.toLowerCase().includes(qLower)) : venueSpecific),
    [venueSpecific, qLower]
  );
  const filteredGeneral = useMemo(
    () => (qLower ? general.filter((d) => d.toLowerCase().includes(qLower)) : general),
    [general, qLower]
  );

  const exactMatch = useMemo(() => {
    if (!qLower) return true;
    return [...venueSpecific, ...general].some((d) => d.toLowerCase() === qLower);
  }, [venueSpecific, general, qLower]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = Math.min(Math.max(rect.width, 270), Math.min(350, window.innerWidth - 16));
    const popH = 380;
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
    const frame = window.requestAnimationFrame(() => searchRef.current?.focus());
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

  const choose = (dept: string) => {
    onChange(dept);
    setQuery('');
    setOpen(false);
  };

  const displayPlaceholder =
    placeholder || (lang === 'de' ? 'Abteilung wählen (z.B. Warme Küche, Halal)…' : 'Select department…');

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`mm-kp-trigger ${compact ? 'mm-kp-trigger--compact' : ''} ${open ? 'is-open' : ''}`}
        onClick={() => {
          setQuery('');
          setOpen((o) => !o);
        }}
      >
        <span className={`mm-kp-trigger-val ${value ? '' : 'is-placeholder'}`}>
          <Briefcase size={compact ? 13 : 15} aria-hidden="true" className="mm-kp-icon" />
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
            aria-label={lang === 'de' ? 'Abteilung wählen' : 'Select department'}
            style={{ top: pos.top, left: pos.left, width: pos.width }}
          >
            <div className="mm-kp-head">
              <span className="mm-kp-head-title">
                {lang === 'de' ? 'Abteilung / Bereich wählen' : 'Select Department / Area'}
              </span>
              <span className="mm-kp-head-count">{filteredVenue.length + filteredGeneral.length}</span>
            </div>

            <div className="mm-kp-search-wrap">
              <Search size={14} aria-hidden="true" className="mm-kp-search-icon" />
              <input
                ref={searchRef}
                type="text"
                className="mm-kp-search"
                placeholder={lang === 'de' ? 'Abteilung suchen oder eintippen…' : 'Search or type department…'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const combined = [...filteredVenue, ...filteredGeneral];
                    if (combined.length === 1) choose(combined[0]);
                    else if (query.trim()) choose(query.trim());
                  }
                }}
              />
              {query && (
                <button type="button" className="mm-kp-clear-q" onClick={() => setQuery('')} aria-label="Clear">
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="mm-kp-list" role="listbox" aria-label="Abteilungen">
              {filteredVenue.length > 0 && (
                <>
                  <div className="mm-kp-group-label">
                    {selectedClient
                      ? `${lang === 'de' ? 'Standort-Bereiche' : 'Venue Areas'} · ${selectedClient}`
                      : lang === 'de'
                        ? 'Standort-Bereiche'
                        : 'Venue Areas'}
                  </div>
                  {filteredVenue.map((dept) => {
                    const selected = value.trim().toLowerCase() === dept.toLowerCase();
                    return (
                      <button
                        key={`v-${dept}`}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`mm-kp-opt ${selected ? 'is-selected' : ''}`}
                        onClick={() => choose(dept)}
                      >
                        <span className="mm-kp-opt-label">{dept}</span>
                        {selected && <Check size={14} aria-hidden="true" style={{ flexShrink: 0 }} />}
                      </button>
                    );
                  })}
                </>
              )}

              {filteredGeneral.length > 0 && (
                <>
                  {filteredVenue.length > 0 && (
                    <div className="mm-kp-group-label">
                      {lang === 'de' ? 'Weitere Abteilungen' : 'More Departments'}
                    </div>
                  )}
                  {filteredGeneral.map((dept) => {
                    const selected = value.trim().toLowerCase() === dept.toLowerCase();
                    return (
                      <button
                        key={`g-${dept}`}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`mm-kp-opt ${selected ? 'is-selected' : ''}`}
                        onClick={() => choose(dept)}
                      >
                        <span className="mm-kp-opt-label">{dept}</span>
                        {selected && <Check size={14} aria-hidden="true" style={{ flexShrink: 0 }} />}
                      </button>
                    );
                  })}
                </>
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
              <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                {venueSpecific.length > 0
                  ? lang === 'de'
                    ? `${venueSpecific.length} Standort-Abteilungen`
                    : `${venueSpecific.length} venue areas`
                  : lang === 'de'
                    ? 'Alle Abteilungen'
                    : 'All areas'}
              </span>
              <button type="button" className="btn btn--primary btn--sm" onClick={() => setOpen(false)}>
                <Check size={13} /> {lang === 'de' ? 'Fertig' : 'Done'}
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
