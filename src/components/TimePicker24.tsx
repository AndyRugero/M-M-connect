import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import './TimePicker24.css';

const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const QUICK_MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55', '59'];
const ALL_MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

export function parseTime24(value: string): { hh: string; mm: string } {
  const match = /^(\d{1,2}):(\d{2})$/.exec((value || '').trim());
  if (!match) return { hh: '00', mm: '00' };
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return { hh: String(h).padStart(2, '0'), mm: String(m).padStart(2, '0') };
}

export function isNextDayTime(startTime?: string, endTime?: string): boolean {
  if (!startTime || !endTime) return false;
  const s = parseTime24(startTime);
  const e = parseTime24(endTime);
  const sMins = Number(s.hh) * 60 + Number(s.mm);
  const eMins = Number(e.hh) * 60 + Number(e.mm);
  return eMins <= sMins;
}

interface TimePicker24Props {
  value: string;
  onChange: (next: string) => void;
  lang?: AppLanguage;
  /** Optional start time (HH:mm) to automatically display a "+1 Tag / Next day" badge on overnight end times */
  compareStartTime?: string;
  compact?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
}

export default function TimePicker24({
  value,
  onChange,
  lang = 'de',
  compareStartTime,
  compact = false,
  ariaLabel,
  disabled = false,
}: TimePicker24Props) {
  const [open, setOpen] = useState(false);
  const [showAllMinutes, setShowAllMinutes] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const hourColRef = useRef<HTMLDivElement>(null);
  const minColRef = useRef<HTMLDivElement>(null);

  const { hh, mm } = useMemo(() => parseTime24(value), [value]);
  const nextDay = useMemo(() => isNextDayTime(compareStartTime, `${hh}:${mm}`), [compareStartTime, hh, mm]);

  const minuteOptions = useMemo(() => {
    if (showAllMinutes) return ALL_MINUTES;
    if (QUICK_MINUTES.includes(mm)) return QUICK_MINUTES;
    return [...QUICK_MINUTES, mm].sort();
  }, [showAllMinutes, mm]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = 248;
    const popH = 335;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popH + 8 || spaceBelow >= rect.top
        ? Math.min(window.innerHeight - popH - 8, rect.bottom + 6)
        : Math.max(8, rect.top - popH - 6);
    const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - popW - 8));
    setPos({ top, left });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const scrollSelected = () => {
      const activeH = hourColRef.current?.querySelector<HTMLElement>('.is-selected');
      const activeM = minColRef.current?.querySelector<HTMLElement>('.is-selected');
      activeH?.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
      activeM?.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
    };
    const frame = window.requestAnimationFrame(scrollSelected);
    return () => window.cancelAnimationFrame(frame);
  }, [open, showAllMinutes]);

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

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || `${hh}:${mm} Uhr`}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`mm-tp-trigger ${compact ? 'mm-tp-trigger--compact' : ''} ${open ? 'is-open' : ''}`}
        onClick={() => !disabled && setOpen((o) => !o)}
      >
        <span className="mm-tp-trigger-val">
          <span>
            {hh}:{mm}
          </span>
          <span className="mm-tp-uhr">Uhr</span>
          {nextDay && (
            <span className="mm-tp-nextday">
              {lang === 'de' ? '+1 Tag' : '+1 day'}
            </span>
          )}
        </span>
        <Clock size={compact ? 13 : 15} aria-hidden="true" style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            className="mm-tp-popover"
            role="dialog"
            aria-label={lang === 'de' ? 'Uhrzeit wählen (00:00–23:59)' : 'Select 24h time (00:00–23:59)'}
            style={{ top: pos.top, left: pos.left }}
          >
            <div className="mm-tp-head">
              <span className="mm-tp-head-time">
                {hh}:{mm} Uhr
              </span>
              {nextDay ? (
                <span className="mm-tp-nextday">
                  {lang === 'de' ? 'Nächster Tag (+1)' : 'Next day (+1)'}
                </span>
              ) : (
                <span style={{ fontSize: 11, color: '#b5bac3', fontWeight: 600 }}>00:00–23:59</span>
              )}
            </div>

            <div className="mm-tp-cols-head">
              <span>{lang === 'de' ? 'Std. (00–23)' : 'Hour (00–23)'}</span>
              <span>{lang === 'de' ? 'Min. (00–59)' : 'Min (00–59)'}</span>
            </div>

            <div className="mm-tp-cols">
              <div ref={hourColRef} className="mm-tp-col" role="listbox" aria-label="Hours">
                {HOURS_24.map((h) => (
                  <button
                    key={h}
                    type="button"
                    role="option"
                    aria-selected={h === hh}
                    className={`mm-tp-opt ${h === hh ? 'is-selected' : ''}`}
                    onClick={() => onChange(`${h}:${mm}`)}
                  >
                    {h}
                  </button>
                ))}
              </div>

              <div ref={minColRef} className="mm-tp-col" role="listbox" aria-label="Minutes">
                {minuteOptions.map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="option"
                    aria-selected={m === mm}
                    className={`mm-tp-opt ${m === mm ? 'is-selected' : ''}`}
                    onClick={() => onChange(`${hh}:${m}`)}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="mm-tp-foot">
              <button
                type="button"
                className="mm-tp-step-btn"
                onClick={() => setShowAllMinutes((v) => !v)}
              >
                {showAllMinutes
                  ? lang === 'de'
                    ? '5-Min-Schritte'
                    : '5-min steps'
                  : lang === 'de'
                    ? 'Alle Min. (00–59)'
                    : 'All min (00–59)'}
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
