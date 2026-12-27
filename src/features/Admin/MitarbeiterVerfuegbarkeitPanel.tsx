import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from 'lucide-react';
import { formatShortDate, type AppLanguage } from '@mm/shared';
import {
  fullName,
  type ShiftItem,
  type StaffUser,
  type VacationRequest,
  type WeeklyAvailabilityPlan,
} from '../../types/mmTypes';
import { localizeDepartment } from '../../lib/i18n';
import { buildKwWeek, getIsoWeek, groupCellsIntoKwRows } from '../../lib/kwUtils';
import {
  buildMonthGrid,
  formatMonthTitle,
  getTodayIso,
  getWeekdayLabels,
} from '../Calendar/calendarUtils';
import './MitarbeiterVerfuegbarkeitPanel.css';

interface MitarbeiterVerfuegbarkeitPanelProps {
  lang: AppLanguage;
  staff: StaffUser[];
  shifts: ShiftItem[];
  vacations: VacationRequest[];
  availabilityPlans: WeeklyAvailabilityPlan[];
  /** Optional callback to jump straight into planning shifts for a clicked worker */
  onPlanForWorker?: (workerId: string) => void;
}

type WeekScope = 'this_week' | 'next_week' | 'all';

const WEEKDAY_SHORT_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const WEEKDAY_SHORT_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function MitarbeiterVerfuegbarkeitPanel({
  lang,
  staff,
  shifts,
  vacations,
  availabilityPlans,
  onPlanForWorker,
}: MitarbeiterVerfuegbarkeitPanelProps) {
  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => getTodayIso(), []);

  const thisKw = useMemo(() => {
    const info = getIsoWeek(today);
    return buildKwWeek(info.year, info.kw);
  }, [today]);

  const nextKw = useMemo(() => {
    const d = new Date(today.getTime());
    d.setDate(d.getDate() + 7);
    const info = getIsoWeek(d);
    return buildKwWeek(info.year, info.kw);
  }, [today]);

  const [weekScope, setWeekScope] = useState<WeekScope>('next_week');
  const [onlyFree, setOnlyFree] = useState(false);
  const [search, setSearch] = useState('');
  const [popupWorkerId, setPopupWorkerId] = useState<string | null>(null);

  // Popup calendar month state
  const [popupYear, setPopupYear] = useState<number>(() => Number(nextKw.dates[3].slice(0, 4)));
  const [popupMonth, setPopupMonth] = useState<number>(() => Number(nextKw.dates[3].slice(5, 7)) - 1);

  const workers = useMemo(
    () =>
      staff
        .filter((u) => u.isActive && u.role !== 'admin')
        .sort((a, b) => fullName(a).localeCompare(fullName(b), 'de')),
    [staff]
  );

  // Build full availability date sets & notes per worker
  const availDatesByUser = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const p of availabilityPlans) {
      let set = map.get(p.userId);
      if (!set) {
        set = new Set<string>();
        map.set(p.userId, set);
      }
      for (const d of p.availableDates) set.add(d);
    }
    return map;
  }, [availabilityPlans]);

  const getWorkerFreeDatesInScope = (userId: string): string[] => {
    const set = availDatesByUser.get(userId);
    if (!set) return [];
    if (weekScope === 'this_week') {
      return thisKw.dates.filter((d) => set.has(d));
    }
    if (weekScope === 'next_week') {
      return nextKw.dates.filter((d) => set.has(d));
    }
    return Array.from(set).sort();
  };

  const getWorkerNoteForScope = (userId: string): string => {
    const targetStart =
      weekScope === 'this_week'
        ? thisKw.startIso
        : weekScope === 'next_week'
          ? nextKw.startIso
          : null;
    if (targetStart) {
      const exact = availabilityPlans.find((p) => p.userId === userId && p.weekStart === targetStart);
      if (exact?.notes) return exact.notes;
    }
    const anyWithNote = availabilityPlans.find((p) => p.userId === userId && p.notes?.trim());
    return anyWithNote?.notes || '';
  };

  const visibleWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workers
      .filter((u) => {
        const freeDates = getWorkerFreeDatesInScope(u.id);
        if (onlyFree && freeDates.length === 0) return false;
        if (!q) return true;
        return (
          fullName(u).toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.departments.some((d) => d.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const aCount = getWorkerFreeDatesInScope(a.id).length;
        const bCount = getWorkerFreeDatesInScope(b.id).length;
        if (aCount > 0 && bCount === 0) return -1;
        if (aCount === 0 && bCount > 0) return 1;
        return fullName(a).localeCompare(fullName(b), 'de');
      });
  }, [workers, weekScope, onlyFree, search, availDatesByUser]);

  const freeWorkerCount = useMemo(
    () => workers.filter((u) => getWorkerFreeDatesInScope(u.id).length > 0).length,
    [workers, weekScope, availDatesByUser]
  );

  const popupWorker = useMemo(
    () => workers.find((u) => u.id === popupWorkerId) ?? null,
    [workers, popupWorkerId]
  );

  const openWorkerPopup = (worker: StaffUser) => {
    const anchorWeek = weekScope === 'this_week' ? thisKw : nextKw;
    setPopupYear(Number(anchorWeek.dates[3].slice(0, 4)));
    setPopupMonth(Number(anchorWeek.dates[3].slice(5, 7)) - 1);
    setPopupWorkerId(worker.id);
  };

  useEffect(() => {
    if (!popupWorkerId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopupWorkerId(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [popupWorkerId]);

  const popupWeekRows = useMemo(
    () => groupCellsIntoKwRows(buildMonthGrid(popupYear, popupMonth, todayIso)),
    [popupYear, popupMonth, todayIso]
  );
  const popupMonthTitle = useMemo(() => formatMonthTitle(popupYear, popupMonth, lang), [popupYear, popupMonth, lang]);
  const weekdays = useMemo(() => getWeekdayLabels(lang), [lang]);

  const popupWorkerFreeSet = useMemo(
    () => (popupWorker ? availDatesByUser.get(popupWorker.id) ?? new Set<string>() : new Set<string>()),
    [popupWorker, availDatesByUser]
  );

  const popupWorkerShiftsByDate = useMemo(() => {
    const map = new Map<string, ShiftItem[]>();
    if (!popupWorker) return map;
    for (const s of shifts) {
      if (!s.assignedStaffIds.includes(popupWorker.id)) continue;
      const list = map.get(s.date) ?? [];
      list.push(s);
      map.set(s.date, list);
    }
    return map;
  }, [popupWorker, shifts]);

  const isWorkerOnApprovedVacation = (userId: string, iso: string): boolean =>
    vacations.some(
      (v) => v.userId === userId && v.status === 'approved' && v.startDate <= iso && iso <= v.endDate
    );

  const popupMonthPrefix = `${String(popupYear).padStart(4, '0')}-${String(popupMonth + 1).padStart(2, '0')}`;
  const popupMonthFreeDates = useMemo(
    () => Array.from(popupWorkerFreeSet).filter((d) => d.startsWith(popupMonthPrefix)).sort(),
    [popupWorkerFreeSet, popupMonthPrefix]
  );

  const goPrevPopupMonth = () => {
    if (popupMonth === 0) {
      setPopupYear((y) => y - 1);
      setPopupMonth(11);
    } else {
      setPopupMonth((m) => m - 1);
    }
  };

  const goNextPopupMonth = () => {
    if (popupMonth === 11) {
      setPopupYear((y) => y + 1);
      setPopupMonth(0);
    } else {
      setPopupMonth((m) => m + 1);
    }
  };

  const wdShort = lang === 'de' ? WEEKDAY_SHORT_DE : WEEKDAY_SHORT_EN;

  return (
    <section className="card mm-avail-panel">
      <div className="mm-avail-head">
        <div className="mm-avail-head-top">
          <div className="mm-avail-title-wrap">
            <h2 className="ui-section-title">
              {lang === 'de' ? 'Mitarbeiter Verfügbarkeit' : 'Staff Availability'}
            </h2>
            <span className="mm-dp-stat-pill mm-dp-stat-pill--green">
              {freeWorkerCount} / {workers.length} {lang === 'de' ? 'frei' : 'free'}
            </span>
          </div>

          <div className="mm-avail-week-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={weekScope === 'this_week'}
              className={`mm-avail-week-tab ${weekScope === 'this_week' ? 'is-active' : ''}`}
              onClick={() => setWeekScope('this_week')}
            >
              {lang === 'de' ? `Diese Woche (${thisKw.label})` : `This Week (${thisKw.label})`}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={weekScope === 'next_week'}
              className={`mm-avail-week-tab ${weekScope === 'next_week' ? 'is-active' : ''}`}
              onClick={() => setWeekScope('next_week')}
            >
              {lang === 'de' ? `Nächste Woche (${nextKw.label})` : `Next Week (${nextKw.label})`}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={weekScope === 'all'}
              className={`mm-avail-week-tab ${weekScope === 'all' ? 'is-active' : ''}`}
              onClick={() => setWeekScope('all')}
            >
              {lang === 'de' ? 'Alle' : 'All'}
            </button>
          </div>
        </div>

        <div className="mm-avail-filters">
          <div className="mm-roster-search">
            <Search size={14} aria-hidden="true" className="mm-roster-search-icon" />
            <input
              type="text"
              className="ui-input"
              placeholder={lang === 'de' ? 'Mitarbeiter oder Rolle suchen…' : 'Search worker or role…'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <button
            type="button"
            className={`mm-avail-free-toggle ${onlyFree ? 'is-active' : ''}`}
            aria-pressed={onlyFree}
            onClick={() => setOnlyFree((v) => !v)}
          >
            <CalendarCheck2 size={14} aria-hidden="true" />
            <span>{lang === 'de' ? 'Nur Freie zeigen' : 'Free Only'}</span>
          </button>
        </div>
      </div>

      <div className="mm-avail-list">
        {visibleWorkers.length === 0 ? (
          <div className="mm-roster-empty">
            {lang === 'de' ? 'Keine Mitarbeiter gefunden.' : 'No staff members found.'}
          </div>
        ) : (
          visibleWorkers.map((worker) => {
            const freeDates = getWorkerFreeDatesInScope(worker.id);
            const note = getWorkerNoteForScope(worker.id);
            const scopeDates =
              weekScope === 'this_week'
                ? thisKw.dates
                : weekScope === 'next_week'
                  ? nextKw.dates
                  : null;
            const freeSet = new Set(freeDates);

            return (
              <button
                key={worker.id}
                type="button"
                className={`mm-avail-row ${freeDates.length > 0 ? 'is-free' : 'is-empty'}`}
                onClick={() => openWorkerPopup(worker)}
              >
                <div className="mm-avail-row-left">
                  <div className="mm-avail-name-line">
                    <strong className="mm-avail-name">{fullName(worker)}</strong>
                    <span className="mm-avail-handle">@{worker.username}</span>
                  </div>

                  <div className="mm-avail-roles">
                    {worker.departments.map((dept) => (
                      <span key={dept} className="mm-avail-role-pill">
                        {localizeDepartment(dept, lang)}
                      </span>
                    ))}
                  </div>

                  {note && <div className="mm-avail-note">„{note}“</div>}
                </div>

                <div className="mm-avail-row-mid">
                  {scopeDates ? (
                    <div className="mm-avail-day-strip" aria-label="Freie Tage">
                      {scopeDates.map((iso, idx) => {
                        const isFree = freeSet.has(iso);
                        return (
                          <span
                            key={iso}
                            className={`mm-avail-day-dot ${isFree ? 'is-green' : ''}`}
                            title={`${formatShortDate(iso, lang)}: ${isFree ? (lang === 'de' ? 'Frei' : 'Free') : lang === 'de' ? 'Nicht gemeldet' : 'Not set'}`}
                          >
                            {wdShort[idx]}
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="mm-avail-total-dates">
                      {freeDates.length > 0
                        ? freeDates
                            .slice(0, 4)
                            .map((d) => formatShortDate(d, lang))
                            .join(' · ') + (freeDates.length > 4 ? ` +${freeDates.length - 4}` : '')
                        : lang === 'de'
                          ? 'Keine Tage'
                          : 'No days'}
                    </span>
                  )}
                </div>

                <div className="mm-avail-row-right">
                  <span className={`mm-avail-badge ${freeDates.length > 0 ? 'is-green' : 'is-muted'}`}>
                    {freeDates.length > 0
                      ? `${freeDates.length} ${lang === 'de' ? (freeDates.length === 1 ? 'Tag frei' : 'Tage frei') : freeDates.length === 1 ? 'day free' : 'days free'}`
                      : lang === 'de'
                        ? 'Nicht frei'
                        : 'Not free'}
                  </span>
                  <span className="mm-avail-cal-cta">
                    <CalendarDays size={14} aria-hidden="true" />
                    <span>{lang === 'de' ? 'Kalender' : 'Calendar'}</span>
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* SMALL POPUP CALENDAR MODAL SHOWING GREEN FREE DAYS FOR CLICKED WORKER */}
      {popupWorker && (
        <div
          className="mm-modal-scrim"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mm-worker-cal-title"
          onClick={() => setPopupWorkerId(null)}
        >
          <div className="mm-modal-box mm-avail-popup" onClick={(e) => e.stopPropagation()}>
            <div className="mm-avail-popup-head">
              <div>
                <h3 id="mm-worker-cal-title" className="mm-avail-popup-name">
                  {fullName(popupWorker)}
                </h3>
                <div className="mm-avail-roles" style={{ marginTop: 4 }}>
                  {popupWorker.departments.map((dept) => (
                    <span key={dept} className="mm-avail-role-pill">
                      {localizeDepartment(dept, lang)}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setPopupWorkerId(null)}
                aria-label={lang === 'de' ? 'Schließen' : 'Close'}
              >
                <X size={16} />
              </button>
            </div>

            <div className="mm-avail-popup-body">
              <div className="mm-avail-popup-nav">
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => {
                      setPopupYear(Number(thisKw.dates[3].slice(0, 4)));
                      setPopupMonth(Number(thisKw.dates[3].slice(5, 7)) - 1);
                    }}
                  >
                    {thisKw.label}
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => {
                      setPopupYear(Number(nextKw.dates[3].slice(0, 4)));
                      setPopupMonth(Number(nextKw.dates[3].slice(5, 7)) - 1);
                    }}
                  >
                    {nextKw.label}
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={goPrevPopupMonth}
                    aria-label={lang === 'de' ? 'Vorheriger Monat' : 'Previous month'}
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <strong className="mm-avail-popup-month">{popupMonthTitle}</strong>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={goNextPopupMonth}
                    aria-label={lang === 'de' ? 'Nächster Monat' : 'Next month'}
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>

              {/* Compact Green Calendar Grid */}
              <div className="mm-mini-cal">
                <div className="mm-mini-cal-head">
                  <span className="mm-mini-cal-kw-h">KW</span>
                  {weekdays.map((wd) => (
                    <span key={wd} className="mm-mini-cal-wd">
                      {wd}
                    </span>
                  ))}
                </div>

                <div className="mm-mini-cal-grid">
                  {popupWeekRows.map((row) => (
                    <div key={`${row.year}-${row.kw}`} className="mm-cal-kw-row-fragment">
                      <span className="mm-mini-cal-kw">{row.label.replace('KW ', '')}</span>
                      {row.days.map((cell) => {
                        const isFree = popupWorkerFreeSet.has(cell.isoDate);
                        const dayShifts = popupWorkerShiftsByDate.get(cell.isoDate) ?? [];
                        const isVac = isWorkerOnApprovedVacation(popupWorker.id, cell.isoDate);
                        const titleParts = [formatShortDate(cell.isoDate, lang)];
                        if (isFree) titleParts.push(lang === 'de' ? 'Frei / Verfügbar' : 'Free / Available');
                        if (dayShifts.length > 0) {
                          titleParts.push(
                            dayShifts.map((s) => `${s.startTime} ${s.client} (${s.department})`).join(', ')
                          );
                        }
                        if (isVac) titleParts.push(lang === 'de' ? 'Urlaub' : 'Vacation');

                        return (
                          <div
                            key={cell.isoDate}
                            title={titleParts.join(' · ')}
                            className={[
                              'mm-mini-cal-day',
                              !cell.inCurrentMonth ? 'is-outside' : '',
                              cell.isToday ? 'is-today' : '',
                              isFree ? 'is-free-green' : '',
                              isVac ? 'is-vac' : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                          >
                            <span className="mm-mini-cal-num">{cell.dayNumber}</span>
                            {isFree && <Check size={10} strokeWidth={3} className="mm-mini-cal-check" aria-hidden="true" />}
                            {dayShifts.length > 0 && <span className="mm-mini-cal-shift-dot" aria-hidden="true" />}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div className="mm-avail-popup-legend">
                <span className="mm-avail-legend-item">
                  <span className="mm-avail-swatch mm-avail-swatch--green" />
                  {lang === 'de' ? 'Frei / Verfügbar' : 'Free / Available'}
                </span>
                <span className="mm-avail-legend-item">
                  <span className="mm-avail-swatch mm-avail-swatch--shift" />
                  {lang === 'de' ? 'Eingeteilt' : 'Scheduled'}
                </span>
                <span className="mm-avail-legend-item">
                  <span className="mm-avail-swatch mm-avail-swatch--vac" />
                  {lang === 'de' ? 'Urlaub' : 'Vacation'}
                </span>
              </div>

              {getWorkerNoteForScope(popupWorker.id) && (
                <div className="mm-avail-popup-note">
                  <strong>{lang === 'de' ? 'Notiz:' : 'Note:'}</strong> {getWorkerNoteForScope(popupWorker.id)}
                </div>
              )}

              <div className="mm-avail-popup-dates">
                {popupMonthFreeDates.length > 0 ? (
                  <>
                    <span className="mm-avail-popup-dates-label">
                      {lang === 'de'
                        ? `Freie Tage (${popupMonthFreeDates.length}):`
                        : `Free Days (${popupMonthFreeDates.length}):`}
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {popupMonthFreeDates.map((d) => (
                        <span key={d} className="mm-avail-free-chip">
                          {formatShortDate(d, lang)}
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    {lang === 'de'
                      ? `Keine freien Tage in ${popupMonthTitle} eingetragen.`
                      : `No free days marked in ${popupMonthTitle}.`}
                  </span>
                )}
              </div>
            </div>

            <div className="mm-avail-popup-foot">
              {onPlanForWorker && (
                <button
                  type="button"
                  className="btn btn--orange btn--sm"
                  onClick={() => {
                    const id = popupWorker.id;
                    setPopupWorkerId(null);
                    onPlanForWorker(id);
                  }}
                >
                  <CalendarDays size={14} />
                  {lang === 'de' ? 'Dienst für Mitarbeiter planen' : 'Plan Shift for Worker'}
                </button>
              )}
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setPopupWorkerId(null)}
              >
                {lang === 'de' ? 'Schließen' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
