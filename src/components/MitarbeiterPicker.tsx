import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, ChevronDown, Search, Users, X } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { fullName, type StaffUser } from '../types/mmTypes';
import './KundenPicker.css';

interface MitarbeiterPickerProps {
  staff: StaffUser[];
  selectedIds: string[];
  onToggle: (userId: string) => void;
  onSelectIds: (ids: string[]) => void;
  /** Optional function returning how many of the selected dates a worker is free on */
  getAvailableMatchCount?: (userId: string) => number;
  /** Optional function returning a short time-overlap conflict label if worker is already booked at the same hours */
  getConflictLabel?: (userId: string) => string | null;
  selectedDateCount?: number;
  lang?: AppLanguage;
  placeholder?: string;
}

export default function MitarbeiterPicker({
  staff,
  selectedIds,
  onToggle,
  onSelectIds,
  getAvailableMatchCount,
  getConflictLabel,
  selectedDateCount = 0,
  lang = 'de',
  placeholder,
}: MitarbeiterPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 340,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const workerList = useMemo(
    () =>
      staff
        .filter((u) => u.isActive && u.role !== 'admin')
        .sort((a, b) => {
          const aAvail = getAvailableMatchCount ? (getAvailableMatchCount(a.id) > 0 ? 0 : 1) : 0;
          const bAvail = getAvailableMatchCount ? (getAvailableMatchCount(b.id) > 0 ? 0 : 1) : 0;
          if (aAvail !== bAvail) return aAvail - bAvail;
          return fullName(a).localeCompare(fullName(b), 'de');
        }),
    [staff, getAvailableMatchCount]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workerList.filter((u) => {
      if (onlyAvailable && getAvailableMatchCount && getAvailableMatchCount(u.id) === 0) return false;
      if (!q) return true;
      return (
        fullName(u).toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.departments.some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [workerList, query, onlyAvailable, getAvailableMatchCount]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = Math.min(Math.max(rect.width, 310), Math.min(390, window.innerWidth - 16));
    const popH = 400;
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

  const selectedNames = useMemo(
    () =>
      selectedIds
        .map((id) => staff.find((u) => u.id === id))
        .filter((u): u is StaffUser => Boolean(u))
        .map((u) => fullName(u)),
    [selectedIds, staff]
  );

  const triggerLabel =
    selectedNames.length === 0
      ? placeholder || (lang === 'de' ? 'Mitarbeiter wählen…' : 'Select workers…')
      : selectedNames.length <= 2
        ? selectedNames.join(', ')
        : `${selectedNames.slice(0, 2).join(', ')} +${selectedNames.length - 2}`;

  const availableIds = useMemo(
    () =>
      getAvailableMatchCount
        ? workerList.filter((u) => getAvailableMatchCount(u.id) > 0).map((u) => u.id)
        : [],
    [workerList, getAvailableMatchCount]
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`mm-kp-trigger ${open ? 'is-open' : ''}`}
        onClick={() => {
          setQuery('');
          setOpen((o) => !o);
        }}
      >
        <span className={`mm-kp-trigger-val ${selectedNames.length > 0 ? '' : 'is-placeholder'}`}>
          <Users size={15} aria-hidden="true" className="mm-kp-icon" />
          <span
            className="mm-kp-trigger-text"
            style={selectedNames.length > 0 ? { fontWeight: 800 } : undefined}
          >
            {triggerLabel}
          </span>
        </span>
        <ChevronDown
          size={15}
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
            aria-label={lang === 'de' ? 'Mitarbeiter wählen' : 'Select workers'}
            style={{ top: pos.top, left: pos.left, width: pos.width }}
          >
            <div className="mm-kp-head">
              <span className="mm-kp-head-title">
                {lang === 'de' ? 'Mitarbeiter wählen' : 'Select Staff'}
              </span>
              <span className="mm-kp-head-count">
                {selectedIds.length} / {workerList.length}
              </span>
            </div>

            <div className="mm-kp-search-wrap">
              <Search size={14} aria-hidden="true" className="mm-kp-search-icon" />
              <input
                ref={searchRef}
                type="text"
                className="mm-kp-search"
                placeholder={lang === 'de' ? 'Name oder Rolle suchen…' : 'Search name or role…'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button type="button" className="mm-kp-clear-q" onClick={() => setQuery('')} aria-label="Clear">
                  <X size={13} />
                </button>
              )}
            </div>

            <div
              style={{
                display: 'flex',
                gap: 6,
                flexWrap: 'wrap',
                padding: '6px 10px',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--surface)',
              }}
            >
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                style={{ height: 26, fontSize: 11, padding: '0 8px' }}
                onClick={() => setOnlyAvailable((v) => !v)}
              >
                {onlyAvailable
                  ? lang === 'de'
                    ? '✓ Nur Freie'
                    : '✓ Free only'
                  : lang === 'de'
                    ? `Nur Freie (${availableIds.length})`
                    : `Free only (${availableIds.length})`}
              </button>
              {availableIds.length > 0 && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  style={{ height: 26, fontSize: 11, padding: '0 8px' }}
                  onClick={() => onSelectIds(availableIds)}
                >
                  {lang === 'de' ? 'Alle Freien' : 'Select Free'}
                </button>
              )}
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                style={{ height: 26, fontSize: 11, padding: '0 8px' }}
                onClick={() => onSelectIds(workerList.map((u) => u.id))}
              >
                {lang === 'de' ? 'Alle' : 'All'}
              </button>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  style={{ height: 26, fontSize: 11, padding: '0 8px' }}
                  onClick={() => onSelectIds([])}
                >
                  {lang === 'de' ? 'Leeren' : 'Clear'}
                </button>
              )}
            </div>

            <div className="mm-kp-list" role="listbox" aria-multiselectable="true">
              {filtered.length === 0 ? (
                <div style={{ padding: '18px 12px', textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
                  {lang === 'de' ? 'Keine Mitarbeiter gefunden.' : 'No staff found.'}
                </div>
              ) : (
                filtered.map((worker) => {
                  const checked = selectedIds.includes(worker.id);
                  const match = getAvailableMatchCount ? getAvailableMatchCount(worker.id) : 0;
                  const conflictLabel = getConflictLabel ? getConflictLabel(worker.id) : null;
                  return (
                    <button
                      key={worker.id}
                      type="button"
                      role="option"
                      aria-selected={checked}
                      className={`mm-kp-opt ${checked ? 'is-selected' : ''}`}
                      onClick={() => onToggle(worker.id)}
                      style={{
                        alignItems: 'center',
                        gap: 10,
                        ...(conflictLabel && !checked
                          ? { background: 'rgba(220, 38, 38, 0.06)', borderColor: 'rgba(220, 38, 38, 0.25)' }
                          : {}),
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 5,
                          border: checked ? '1.5px solid #e85b2a' : '1.5px solid var(--border)',
                          background: checked ? '#e85b2a' : 'var(--canvas)',
                          color: '#ffffff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {checked && <Check size={12} strokeWidth={3} />}
                      </span>
                      <span style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                        <strong
                          style={{
                            fontSize: 14,
                            fontWeight: 800,
                            color: 'inherit',
                            lineHeight: 1.2,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {fullName(worker)}
                        </strong>
                        <span
                          style={{
                            fontSize: 11,
                            opacity: 0.78,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {conflictLabel ? `⚠ ${conflictLabel}` : worker.departments.join(' · ')}
                        </span>
                      </span>
                      {conflictLabel ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            fontSize: 10,
                            fontWeight: 800,
                            padding: '2px 6px',
                            borderRadius: 999,
                            background: checked ? 'rgba(255,255,255,0.2)' : 'rgba(220, 38, 38, 0.14)',
                            color: checked ? '#ffffff' : '#b91c1c',
                            flexShrink: 0,
                          }}
                        >
                          <AlertTriangle size={10} />
                          {lang === 'de' ? 'Belegt' : 'Busy'}
                        </span>
                      ) : selectedDateCount > 0 && match > 0 ? (
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: checked ? 'rgba(255,255,255,0.22)' : 'rgba(22, 101, 52, 0.14)',
                            color: checked ? '#ffffff' : '#166534',
                            flexShrink: 0,
                          }}
                        >
                          {match}/{selectedDateCount} {lang === 'de' ? 'frei' : 'free'}
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>

            <div className="mm-kp-foot">
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>
                {selectedIds.length} {lang === 'de' ? 'gewählt' : 'selected'}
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
