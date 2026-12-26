import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, MapPin, Search, X } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { KUNDEN_DIRECTORY, type KundenDirectoryEntry } from '../data/kundenList';
import './KundenPicker.css';

interface StandortInputProps {
  value: string;
  onChange: (next: string) => void;
  /** Optional currently selected customer to prioritize matching addresses at the top */
  selectedClient?: string;
  /** Optional callback when picking a directory location so empty client/company can match too */
  onPickDirectoryEntry?: (entry: KundenDirectoryEntry) => void;
  lang?: AppLanguage;
  required?: boolean;
  placeholder?: string;
}

export default function StandortInput({
  value,
  onChange,
  selectedClient = '',
  onPickDirectoryEntry,
  lang = 'de',
  required = false,
  placeholder,
}: StandortInputProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 340,
  });

  const wrapRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const locationEntries = useMemo(() => {
    const withAddr = KUNDEN_DIRECTORY.filter((e) => e.address.trim().length > 0);
    const clientLower = selectedClient.trim().toLowerCase();
    if (!clientLower) return withAddr;

    // Sort matching customer venues first
    return [...withAddr].sort((a, b) => {
      const aMatch =
        a.client.toLowerCase() === clientLower ||
        (a.parentCustomer && clientLower.includes(a.parentCustomer.toLowerCase()))
          ? 0
          : 1;
      const bMatch =
        b.client.toLowerCase() === clientLower ||
        (b.parentCustomer && clientLower.includes(b.parentCustomer.toLowerCase()))
          ? 0
          : 1;
      return aMatch - bMatch;
    });
  }, [selectedClient]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return locationEntries;
    return locationEntries.filter(
      (e) => e.address.toLowerCase().includes(q) || e.client.toLowerCase().includes(q)
    );
  }, [locationEntries, query]);

  const updatePosition = () => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = Math.min(Math.max(rect.width, 310), Math.min(400, window.innerWidth - 16));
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
      if (!popoverRef.current?.contains(target) && !wrapRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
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

  return (
    <div ref={wrapRef} className="mm-sp-wrap">
      <input
        className="ui-input mm-sp-input"
        required={required}
        placeholder={placeholder || (lang === 'de' ? 'Adresse / Standort wählen oder tippen…' : 'Pick or type venue address…')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className={`mm-sp-btn ${open ? 'is-open' : ''}`}
        onClick={() => {
          setQuery('');
          setOpen((o) => !o);
        }}
        title={lang === 'de' ? 'Aus Standortliste wählen (scrollen)' : 'Choose from locations list'}
        aria-label={lang === 'de' ? 'Standortliste öffnen' : 'Open locations list'}
        aria-expanded={open}
      >
        <MapPin size={15} aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            className="mm-kp-popover"
            role="dialog"
            aria-label={lang === 'de' ? 'Standortliste' : 'Locations list'}
            style={{ top: pos.top, left: pos.left, width: pos.width }}
          >
            <div className="mm-kp-head">
              <span className="mm-kp-head-title">
                {lang === 'de' ? 'Standort / Adresse wählen' : 'Select Location / Address'}
              </span>
              <span className="mm-kp-head-count">{filtered.length}</span>
            </div>

            <div className="mm-kp-search-wrap">
              <Search size={14} aria-hidden="true" className="mm-kp-search-icon" />
              <input
                ref={searchRef}
                type="text"
                className="mm-kp-search"
                placeholder={lang === 'de' ? 'Adresse, Ort oder Kunde suchen…' : 'Search address, city, or client…'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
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

            <div className="mm-kp-list" role="listbox" aria-label="Standorte">
              {filtered.map((entry) => {
                const selected = value.trim().toLowerCase() === entry.address.toLowerCase();
                return (
                  <button
                    key={`${entry.client}::${entry.address}`}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`mm-kp-opt ${selected ? 'is-selected' : ''}`}
                    onClick={() => {
                      onChange(entry.address);
                      onPickDirectoryEntry?.(entry);
                      setOpen(false);
                    }}
                  >
                    <span className="mm-kp-opt-body">
                      <span className="mm-kp-opt-label">{entry.address}</span>
                      <span className="mm-kp-opt-addr" style={{ paddingLeft: 0 }}>
                        {entry.client}
                      </span>
                    </span>
                    {selected && <Check size={14} aria-hidden="true" style={{ flexShrink: 0 }} />}
                  </button>
                );
              })}
            </div>

            <div className="mm-kp-foot">
              <button
                type="button"
                className="mm-kp-clear-btn"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                disabled={!value}
              >
                {lang === 'de' ? 'Leeren' : 'Clear'}
              </button>
              <button type="button" className="btn btn--primary btn--sm" onClick={() => setOpen(false)}>
                <Check size={13} /> {lang === 'de' ? 'Fertig' : 'Done'}
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
