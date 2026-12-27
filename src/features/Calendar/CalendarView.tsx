import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  History,
  MapPin,
  X,
} from 'lucide-react';
import {
  calculateNetMinutes,
  formatShortDate,
  formatWorkedHours,
  type AppLanguage,
} from '@mm/shared';
import {
  MM_COMPANY_LIST,
  type HoursEntry,
  type MmCompanyId,
  type ShiftItem,
  type StaffUser,
} from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
} from '../../components/LocationMapEmbed';
import { localizeDepartment, t } from '../../lib/i18n';
import { getIsoWeekFromIso, groupCellsIntoKwRows } from '../../lib/kwUtils';
import {
  buildMonthGrid,
  formatMonthTitle,
  getTodayIso,
  getWeekdayLabels,
} from './calendarUtils';
import './CalendarView.css';

interface CalendarViewProps {
  me: StaffUser;
  lang: AppLanguage;
  shifts: ShiftItem[];
  hours: HoursEntry[];
}

interface HistoryRecord {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  netMinutes: number;
  company: MmCompanyId;
  client: string;
  location: string;
  department: string;
  saved: boolean;
  status: 'approved' | 'submitted' | 'draft' | 'completed';
}

export default function CalendarView({ me, lang, shifts, hours }: CalendarViewProps) {
  const todayIso = useMemo(() => getTodayIso(), []);
  const [companyFilter, setCompanyFilter] = useState<'all' | MmCompanyId>('all');
  const [savedOnly, setSavedOnly] = useState(false);

  // Build unified worked-history list:
  // 1) Every saved Check-In/Out & hours entry belonging to this worker
  // 2) Any past assigned shift (date < today) not already matched by a saved entry
  const allHistory = useMemo<HistoryRecord[]>(() => {
    const records: HistoryRecord[] = [];
    const coveredKeys = new Set<string>();

    const myHours = hours.filter((h) => h.userId === me.id);
    for (const h of myHours) {
      const client = h.companyName?.trim() || 'M&M Catering GmbH';
      const netMinutes = calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes);
      records.push({
        id: h.id,
        date: h.date.slice(0, 10),
        startTime: h.startTime,
        endTime: h.endTime,
        breakMinutes: h.breakMinutes,
        netMinutes,
        company: h.company || 'catering',
        client,
        location: h.location || 'Marktstraße 5, 2331 Vösendorf',
        department: h.department || 'Service',
        saved: true,
        status: h.status || (h.sentToCompany ? 'submitted' : 'draft'),
      });
      coveredKeys.add(`${h.date.slice(0, 10)}|${client.toLowerCase()}`);
      const tagMatch = h.notes?.match(/\[([^\]]+)\]/);
      if (tagMatch?.[1]) coveredKeys.add(`shift:${tagMatch[1]}`);
    }

    const myPastShifts = shifts.filter(
      (s) => s.assignedStaffIds.includes(me.id) && s.date.slice(0, 10) < todayIso
    );
    for (const s of myPastShifts) {
      const dateKey = s.date.slice(0, 10);
      if (
        coveredKeys.has(`shift:${s.id}`) ||
        coveredKeys.has(`${dateKey}|${s.client.trim().toLowerCase()}`)
      ) {
        continue;
      }
      records.push({
        id: `past-${s.id}`,
        date: dateKey,
        startTime: s.startTime,
        endTime: s.endTimeApprox,
        breakMinutes: 0,
        netMinutes: calculateNetMinutes(s.startTime, s.endTimeApprox, 0),
        company: s.company || 'catering',
        client: s.client,
        location: s.location,
        department: s.department,
        saved: false,
        status: 'completed',
      });
    }

    return records.sort((a, b) => `${b.date}${b.startTime}`.localeCompare(`${a.date}${a.startTime}`));
  }, [hours, shifts, me.id, todayIso]);

  const visible = useMemo(
    () =>
      allHistory
        .filter((r) => !savedOnly || r.saved)
        .filter((r) => companyFilter === 'all' || r.company === companyFilter),
    [allHistory, savedOnly, companyFilter]
  );

  const initialMonth = useMemo(() => {
    const first = visible[0];
    if (first) {
      const [y, m] = first.date.split('-').map(Number);
      if (!Number.isNaN(y) && !Number.isNaN(m)) return { year: y, month: m - 1 };
    }
    const [ty, tm] = todayIso.split('-').map(Number);
    return { year: ty, month: tm - 1 };
  }, []);

  const [viewYear, setViewYear] = useState(initialMonth.year);
  const [viewMonth, setViewMonth] = useState(initialMonth.month);
  const [selectedIso, setSelectedIso] = useState<string | null>(null);

  const historyByDate = useMemo(() => {
    const map: Record<string, HistoryRecord[]> = {};
    for (const r of visible) {
      if (!map[r.date]) map[r.date] = [];
      map[r.date].push(r);
    }
    for (const list of Object.values(map)) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [visible]);

  const monthCells = useMemo(() => buildMonthGrid(viewYear, viewMonth, todayIso), [viewYear, viewMonth, todayIso]);
  const monthWeekRows = useMemo(() => groupCellsIntoKwRows(monthCells), [monthCells]);
  const weekdays = useMemo(() => getWeekdayLabels(lang), [lang]);
  const monthTitle = useMemo(() => formatMonthTitle(viewYear, viewMonth, lang), [viewYear, viewMonth, lang]);

  const monthPrefix = `${String(viewYear).padStart(4, '0')}-${String(viewMonth + 1).padStart(2, '0')}`;
  const monthCount = useMemo(
    () => visible.filter((r) => r.date.startsWith(monthPrefix)).length,
    [visible, monthPrefix]
  );

  const totalWorkedMinutes = useMemo(
    () => visible.reduce((sum, r) => sum + r.netMinutes, 0),
    [visible]
  );

  const uniqueVenuesCount = useMemo(
    () => new Set(visible.map((r) => r.client.trim().toLowerCase())).size,
    [visible]
  );

  const historyMonths = useMemo(() => {
    const map = new Map<string, { year: number; month: number; count: number }>();
    for (const r of visible) {
      const [yStr, mStr] = r.date.split('-');
      const year = Number(yStr);
      const month = Number(mStr) - 1;
      if (Number.isNaN(year) || Number.isNaN(month)) continue;
      const key = `${year}-${month}`;
      const existing = map.get(key);
      if (existing) existing.count += 1;
      else map.set(key, { year, month, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => b.year - a.year || b.month - a.month);
  }, [visible]);

  const selectedDayRecords = selectedIso ? historyByDate[selectedIso] ?? [] : [];

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const [y, m] = todayIso.split('-').map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    setSelectedIso(todayIso);
  };

  const statusLabel = (rec: HistoryRecord): string => {
    if (rec.status === 'approved') return lang === 'de' ? 'Freigegeben' : 'Approved';
    if (rec.saved) return lang === 'de' ? 'Gespeichert' : 'Saved';
    return lang === 'de' ? 'Erledigt' : 'Worked';
  };

  return (
    <div className="mm-cal-view mm-hist-view">
      {/* COMPACT SLIM HEADER BAR */}
      <header className="mm-hist-bar">
        <div className="mm-hist-bar-left">
          <h1 className="mm-hist-title">
            <History size={20} aria-hidden="true" />
            <span>{t(lang, 'calendar')}</span>
          </h1>
          <span className="mm-hist-pill mm-hist-pill--green">
            {visible.length} {lang === 'de' ? 'Dienste' : 'Shifts'}
          </span>
          <span className="mm-hist-pill mm-hist-pill--orange">
            {formatWorkedHours(totalWorkedMinutes)} {lang === 'de' ? 'Gesamt' : 'Total'}
          </span>
          <span className="mm-hist-pill">
            {uniqueVenuesCount} {lang === 'de' ? (uniqueVenuesCount === 1 ? 'Ort' : 'Orte') : uniqueVenuesCount === 1 ? 'Place' : 'Places'}
          </span>
        </div>

        <div className="mm-hist-bar-right">
          <div className="mm-hist-seg" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={!savedOnly}
              className={!savedOnly ? 'is-active' : ''}
              onClick={() => setSavedOnly(false)}
            >
              {lang === 'de' ? 'Alle' : 'All'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={savedOnly}
              className={savedOnly ? 'is-active' : ''}
              onClick={() => setSavedOnly(true)}
            >
              {lang === 'de' ? 'Gespeicherte' : 'Saved'}
            </button>
          </div>

          <div className="mm-hist-co-row">
            <button
              type="button"
              className={`mm-hist-co-chip ${companyFilter === 'all' ? 'is-active' : ''}`}
              onClick={() => setCompanyFilter('all')}
            >
              {lang === 'de' ? 'Alle' : 'All'}
            </button>
            {MM_COMPANY_LIST.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`mm-hist-co-chip ${companyFilter === c.id ? 'is-active' : ''}`}
                onClick={() => setCompanyFilter(c.id)}
              >
                <span className="mm-hist-co-dot" style={{ background: c.color }} aria-hidden="true" />
                <span>{c.shortName.replace(/^M\s*&\s*M\s*/i, '')}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* GREEN M&M HISTORY CALENDAR (WITH KW COLUMN) */}
      <section className="mm-cal-card mm-hist-cal-card" aria-label={t(lang, 'calendar')}>
        <div className="mm-cal-head">
          <div className="mm-cal-title-wrap">
            <span className="mm-cal-icon-box" aria-hidden="true">
              <History size={17} />
            </span>
            <div>
              <h2 className="mm-cal-title">
                {lang === 'de' ? 'M&M Kalender · Verlauf' : 'M&M Calendar · History'}
              </h2>
              <span className="mm-cal-subtitle">
                {monthCount}{' '}
                {lang === 'de' ? 'gearbeitete Dienste im Monat' : 'worked shifts this month'}
              </span>
            </div>
          </div>

          <div className="mm-cal-controls">
            <button
              type="button"
              className="mm-cal-nav-btn"
              onClick={goPrevMonth}
              aria-label={t(lang, 'prevMonth')}
            >
              <ChevronLeft size={15} aria-hidden="true" />
            </button>
            <span className="mm-cal-month-label">{monthTitle}</span>
            <button
              type="button"
              className="mm-cal-nav-btn"
              onClick={goNextMonth}
              aria-label={t(lang, 'nextMonth')}
            >
              <ChevronRight size={15} aria-hidden="true" />
            </button>
            <button type="button" className="mm-cal-nav-btn" onClick={goToday}>
              {t(lang, 'today')}
            </button>
          </div>
        </div>

        <div className="mm-cal-weekdays mm-cal-weekdays--kw" role="row">
          <div className="mm-cal-weekday mm-cal-weekday--kw" role="columnheader">
            KW
          </div>
          {weekdays.map((day) => (
            <div key={day} className="mm-cal-weekday" role="columnheader">
              {day}
            </div>
          ))}
        </div>

        <div className="mm-cal-grid mm-cal-grid--kw" role="grid" aria-label={monthTitle}>
          {monthWeekRows.map((row) => {
            const rowHasToday = row.days.some((d) => d.isToday);
            return (
              <div key={`${row.year}-${row.kw}`} className="mm-cal-kw-row-fragment">
                <div className={`mm-cal-kw-badge ${rowHasToday ? 'is-active' : ''}`} aria-label={`${row.label} ${row.year}`}>
                  <span>{row.label}</span>
                </div>

                {row.days.map((cell) => {
                  if (!cell.inCurrentMonth) {
                    return <div key={cell.isoDate} className="mm-cal-spacer" aria-hidden="true" />;
                  }

                  const dayRecs = historyByDate[cell.isoDate] ?? [];
                  const isSelected = selectedIso === cell.isoDate;
                  const classes = [
                    'mm-cal-cell',
                    cell.isToday ? 'is-today' : '',
                    isSelected ? 'is-selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  return (
                    <button
                      key={cell.isoDate}
                      type="button"
                      className={classes}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedIso((prev) => (prev === cell.isoDate ? null : cell.isoDate))}
                    >
                      <div className="mm-cal-cell-top">
                        <span className="mm-cal-day-num">{cell.dayNumber}</span>
                        {dayRecs.length > 0 && <span className="mm-cal-day-dot" aria-hidden="true" />}
                      </div>

                      {dayRecs.length > 0 && (
                        <div className="mm-cal-shifts">
                          {dayRecs.map((rec) => (
                            <div
                              key={rec.id}
                              className={`mm-cal-shift-pill mm-cal-shift-pill--${rec.company} is-mine`}
                              title={`${row.label} · ${rec.startTime}–${rec.endTime} (${formatWorkedHours(rec.netMinutes)}) · ${rec.client} (${rec.department})`}
                            >
                              <span className="mm-cal-shift-time">
                                {rec.saved ? '✓ ' : ''}
                                {rec.startTime}–{rec.endTime}
                              </span>
                              <span className="mm-cal-shift-client">
                                {rec.client} · {localizeDepartment(rec.department, lang)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        <div className="mm-cal-footer">
          <div className="mm-cal-legend">
            <span className="mm-cal-legend-item">
              <span className="mm-cal-legend-swatch" style={{ background: '#166534' }} />
              {lang === 'de' ? 'Gespeicherter Dienst' : 'Saved Shift'}
            </span>
            <span className="mm-cal-legend-item">
              <span className="mm-cal-legend-swatch" style={{ background: '#2f5d6b' }} />
              Management
            </span>
            <span className="mm-cal-legend-item">
              <span className="mm-cal-legend-swatch" style={{ background: '#b8553a' }} />
              Catering
            </span>
            <span className="mm-cal-legend-item">
              <span className="mm-cal-legend-swatch" style={{ background: '#fc6a22' }} />
              Foodworks
            </span>
          </div>

          {historyMonths.length > 0 && (
            <div className="mm-cal-jumps">
              {historyMonths.map((entry) => {
                const active = entry.year === viewYear && entry.month === viewMonth;
                return (
                  <button
                    key={`${entry.year}-${entry.month}`}
                    type="button"
                    className={`mm-cal-jump-chip ${active ? 'is-active' : ''}`}
                    onClick={() => {
                      setViewYear(entry.year);
                      setViewMonth(entry.month);
                    }}
                  >
                    <span>{formatMonthTitle(entry.year, entry.month, lang)}</span>
                    <span>({entry.count})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {selectedIso && (
          <div className="mm-cal-selected-panel">
            <div className="mm-cal-selected-head">
              <h3 className="mm-cal-selected-title">
                {getIsoWeekFromIso(selectedIso).label} · {formatShortDate(selectedIso, lang)}
              </h3>
              <button
                type="button"
                className="mm-cal-nav-btn"
                onClick={() => setSelectedIso(null)}
                aria-label={lang === 'de' ? 'Schließen' : 'Close'}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>

            {selectedDayRecords.length === 0 ? (
              <p className="mm-cal-selected-empty">
                {lang === 'de' ? 'Kein gespeicherter Dienst an diesem Tag.' : 'No saved shift on this day.'}
              </p>
            ) : (
              <div className="mm-cal-selected-list">
                {selectedDayRecords.map((rec) => (
                  <div key={rec.id} className="mm-cal-selected-item">
                    <div className="mm-cal-selected-info">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <CompanyBadge company={rec.company} short />
                        <span
                          className="badge"
                          style={{ background: '#166534', borderColor: '#166534', color: '#ffffff' }}
                        >
                          {statusLabel(rec)}
                        </span>
                        <span className="badge badge--neutral">{localizeDepartment(rec.department, lang)}</span>
                      </div>
                      <strong className="mm-cal-selected-client">{renderMmText(rec.client)}</strong>
                      <div className="mm-cal-selected-meta">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <Clock size={12} aria-hidden="true" />
                          {rec.startTime}–{rec.endTime} Uhr ({formatWorkedHours(rec.netMinutes)})
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <MapPin size={12} aria-hidden="true" />
                          {renderMmText(rec.location)}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <a
                        href={buildGoogleMapsDirectionsUrl(rec.location)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mm-cal-nav-btn"
                        style={{ textDecoration: 'none' }}
                      >
                        <MapPin size={12} aria-hidden="true" /> {lang === 'de' ? 'Route' : 'Directions'}{' '}
                        <ExternalLink size={11} aria-hidden="true" />
                      </a>
                      <a
                        href={buildGoogleMapsSearchUrl(rec.location)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mm-cal-nav-btn"
                        style={{ textDecoration: 'none' }}
                      >
                        Google Maps <ExternalLink size={11} aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* COMPACT WORKED HISTORY TABLE — EVERY SAVED / WORKED DIENST SO FAR */}
      <section className="card mm-hist-table-card">
        <div className="mm-hist-table-head">
          <h2 className="ui-section-title" style={{ fontSize: 15.5 }}>
            {lang === 'de' ? 'Bisherige Dienste · Gespeicherter Verlauf' : 'Worked History · Saved Shifts'}
          </h2>
          <span className="mm-hist-pill mm-hist-pill--green">
            {visible.length} {lang === 'de' ? 'Einträge' : 'Entries'}
          </span>
        </div>

        <div className="mm-hist-table-wrap">
          {visible.length === 0 ? (
            <div className="mm-hist-empty">
              {lang === 'de'
                ? 'Noch keine gespeicherten Dienste. Bestätige Check-In & Check-Out bei deinem Dienst auf der Startseite.'
                : 'No saved shifts yet. Confirm Check-In & Check-Out on your shift from the dashboard.'}
            </div>
          ) : (
            <table className="mm-hist-table">
              <thead>
                <tr>
                  <th>KW · {lang === 'de' ? 'Datum' : 'Date'}</th>
                  <th>{lang === 'de' ? 'Wo gearbeitet' : 'Where Worked'}</th>
                  <th>{lang === 'de' ? 'Abteilung' : 'Department'}</th>
                  <th>Check-In / Out</th>
                  <th>{lang === 'de' ? 'Status' : 'Status'}</th>
                  <th style={{ textAlign: 'right' }}>{lang === 'de' ? 'Karte' : 'Map'}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((rec) => {
                  const kw = getIsoWeekFromIso(rec.date);
                  return (
                    <tr key={rec.id} className={`mm-hist-row mm-hist-row--${rec.company}`}>
                      <td className="mm-hist-col-date">
                        <span className="mm-hist-kw">{kw.label}</span>
                        <strong>{formatShortDate(rec.date, lang)}</strong>
                      </td>
                      <td className="mm-hist-col-where">
                        <div className="mm-hist-where-top">
                          <strong>{renderMmText(rec.client)}</strong>
                          <CompanyBadge company={rec.company} short />
                        </div>
                        <span className="mm-hist-loc">
                          <MapPin size={11} aria-hidden="true" /> {renderMmText(rec.location)}
                        </span>
                      </td>
                      <td>
                        <span className="mm-hist-dept">{localizeDepartment(rec.department, lang)}</span>
                      </td>
                      <td className="mm-hist-col-time">
                        <strong>
                          {rec.startTime}–{rec.endTime}
                        </strong>
                        <span className="mm-hist-dur">{formatWorkedHours(rec.netMinutes)}</span>
                      </td>
                      <td>
                        <span className={`mm-hist-status ${rec.saved ? 'is-saved' : 'is-past'}`}>
                          {rec.saved && <CheckCircle2 size={11} aria-hidden="true" />}
                          <span>{statusLabel(rec)}</span>
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <a
                          href={buildGoogleMapsSearchUrl(rec.location)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn--secondary btn--sm"
                          style={{ textDecoration: 'none' }}
                        >
                          <MapPin size={12} aria-hidden="true" />
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
