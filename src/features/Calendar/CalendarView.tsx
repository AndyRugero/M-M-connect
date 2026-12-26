import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Shirt,
  UserCheck,
  X,
} from 'lucide-react';
import { formatShortDate, type AppLanguage } from '@mm/shared';
import { MM_COMPANY_LIST, type MmCompanyId, type ShiftItem, type StaffUser } from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import LocationMapEmbed, {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
} from '../../components/LocationMapEmbed';
import { localizeDepartment, t } from '../../lib/i18n';
import { getIsoWeekFromIso, groupCellsIntoKwRows } from '../../lib/kwUtils';
import PageHero from '../Layout/PageHero';
import {
  buildMonthGrid,
  formatMonthTitle,
  getTodayIso,
  getWeekdayLabels,
  groupShiftsByDate,
  pickInitialMonth,
} from './calendarUtils';
import './CalendarView.css';

interface CalendarViewProps {
  me: StaffUser;
  lang: AppLanguage;
  shifts: ShiftItem[];
}

export default function CalendarView({ me, lang, shifts }: CalendarViewProps) {
  const isStaff = me.role !== 'admin';
  const [filterMine, setFilterMine] = useState(isStaff);
  const [companyFilter, setCompanyFilter] = useState<'all' | MmCompanyId>('all');

  const todayIso = useMemo(() => getTodayIso(), []);

  // For Mitarbeiter (staff), ALWAYS scope strictly to that worker's own assigned Dienstplan
  const roleScopedShifts = useMemo(
    () => (isStaff ? shifts.filter((s) => s.assignedStaffIds.includes(me.id)) : shifts),
    [shifts, isStaff, me.id]
  );

  const initialMonth = useMemo(() => pickInitialMonth(roleScopedShifts, todayIso), [roleScopedShifts, todayIso]);
  const [viewYear, setViewYear] = useState(initialMonth.year);
  const [viewMonth, setViewMonth] = useState(initialMonth.month);
  const [selectedIso, setSelectedIso] = useState<string | null>(null);

  const visible = useMemo(
    () =>
      roleScopedShifts
        .filter((s) => !filterMine || s.assignedStaffIds.includes(me.id))
        .filter((s) => companyFilter === 'all' || (s.company ?? 'catering') === companyFilter)
        .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`)),
    [roleScopedShifts, filterMine, me.id, companyFilter]
  );

  const shiftsByDate = useMemo(() => groupShiftsByDate(visible), [visible]);
  const monthCells = useMemo(() => buildMonthGrid(viewYear, viewMonth, todayIso), [viewYear, viewMonth, todayIso]);
  const monthWeekRows = useMemo(() => groupCellsIntoKwRows(monthCells), [monthCells]);
  const weekdays = useMemo(() => getWeekdayLabels(lang), [lang]);
  const monthTitle = useMemo(() => formatMonthTitle(viewYear, viewMonth, lang), [viewYear, viewMonth, lang]);

  const monthPrefix = `${String(viewYear).padStart(4, '0')}-${String(viewMonth + 1).padStart(2, '0')}`;
  const monthShiftCount = useMemo(
    () => visible.filter((s) => s.date.startsWith(monthPrefix)).length,
    [visible, monthPrefix]
  );

  // Quick-jump chips for months that have visible shifts
  const shiftMonths = useMemo(() => {
    const map = new Map<string, { year: number; month: number; count: number }>();
    for (const s of visible) {
      const [yStr, mStr] = s.date.split('-');
      const year = Number(yStr);
      const month = Number(mStr) - 1;
      if (Number.isNaN(year) || Number.isNaN(month)) continue;
      const key = `${year}-${month}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { year, month, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.year - b.year || a.month - b.month);
  }, [visible]);

  const selectedDayShifts = selectedIso ? shiftsByDate[selectedIso] ?? [] : [];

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

  return (
    <div className="mm-cal-view">
      <PageHero
        eyebrow="M&M Unternehmensgruppe"
        title={t(lang, 'calendar')}
        context={
          <span>
            {isStaff
              ? lang === 'de'
                ? `Dein persönlicher Dienstplan (${me.firstName} ${me.lastName}) mit Kalenderwochen (KW) auf einen Blick.`
                : `Your personal schedule (${me.firstName} ${me.lastName}) with calendar weeks (KW) at a glance.`
              : lang === 'de'
                ? 'Alle anstehenden Dienste unserer Firmen und deine persönlichen Termine auf einen Blick.'
                : 'All upcoming assignments across our group companies and your personal schedule at a glance.'}
          </span>
        }
        actions={
          !isStaff ? (
            <div className="segmented" role="tablist">
              <button type="button" role="tab" aria-selected={!filterMine} onClick={() => setFilterMine(false)}>
                {lang === 'de' ? 'Alle Dienste' : 'All Shifts'}
              </button>
              <button type="button" role="tab" aria-selected={filterMine} onClick={() => setFilterMine(true)}>
                {lang === 'de' ? 'Meine Dienste' : 'My Shifts'}
              </button>
            </div>
          ) : undefined
        }
      />

      {/* Company Filter Bar (M&M Management GmbH, M&M Catering GmbH, M&M Foodworks) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <button
          type="button"
          className={`chip ${companyFilter === 'all' ? 'is-active' : ''}`}
          aria-pressed={companyFilter === 'all'}
          onClick={() => setCompanyFilter('all')}
        >
          {lang === 'de' ? 'Alle Firmen' : 'All Companies'}
        </button>
        {MM_COMPANY_LIST.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`chip ${companyFilter === c.id ? 'is-active' : ''}`}
            aria-pressed={companyFilter === c.id}
            onClick={() => setCompanyFilter(c.id)}
          >
            <span
              aria-hidden="true"
              style={{
                width: 10,
                height: 10,
                background: c.color,
                display: 'inline-block',
                borderRadius: 1,
              }}
            />
            {renderMmText(c.name)}
          </button>
        ))}
      </div>

      {/* Compact Purple M&M Calendar Card — adapts to Light Mode & Dark Mode */}
      <section className="mm-cal-card" aria-label={t(lang, 'mmCalendar')}>
        <div className="mm-cal-head">
          <div className="mm-cal-title-wrap">
            <span className="mm-cal-icon-box" aria-hidden="true">
              <CalendarDays size={17} />
            </span>
            <div>
              <h2 className="mm-cal-title">{renderMmText(t(lang, 'mmCalendar'))}</h2>
              <span className="mm-cal-subtitle">
                {monthShiftCount} {t(lang, 'allMonthShifts')}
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

                  const dayShifts = shiftsByDate[cell.isoDate] ?? [];
                  const isSelected = selectedIso === cell.isoDate;
                  const isPast = cell.isoDate < todayIso;
                  const classes = [
                    'mm-cal-cell',
                    isPast ? 'is-past' : '',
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
                      aria-label={`${row.label} · ${formatShortDate(cell.isoDate, lang)}${
                        dayShifts.length ? `, ${dayShifts.length} ${lang === 'de' ? 'Dienste' : 'shifts'}` : ''
                      }`}
                      onClick={() => setSelectedIso((prev) => (prev === cell.isoDate ? null : cell.isoDate))}
                    >
                      <div className="mm-cal-cell-top">
                        <span className="mm-cal-day-num">{cell.dayNumber}</span>
                        {dayShifts.length > 0 && <span className="mm-cal-day-dot" aria-hidden="true" />}
                      </div>

                      {dayShifts.length > 0 && (
                        <div className="mm-cal-shifts">
                          {dayShifts.map((s) => {
                            const isMine = s.assignedStaffIds.includes(me.id);
                            const companyKey = s.company ?? 'catering';
                            return (
                              <div
                                key={s.id}
                                className={`mm-cal-shift-pill mm-cal-shift-pill--${companyKey} ${isMine ? 'is-mine' : ''}`}
                                title={`${row.label} · ${s.startTime}–${s.endTimeApprox} · ${s.client} (${s.department})`}
                              >
                                <span className="mm-cal-shift-time">{s.startTime}</span>
                                <span className="mm-cal-shift-client">
                                  {s.client} · {localizeDepartment(s.department, lang)}
                                </span>
                              </div>
                            );
                          })}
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
              {lang === 'de' ? 'Mein Dienst' : 'My Shift'}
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

          {shiftMonths.length > 0 && (
            <div className="mm-cal-jumps">
              {shiftMonths.map((entry) => {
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
                {getIsoWeekFromIso(selectedIso).label} · {t(lang, 'selectedDay')}: {formatShortDate(selectedIso, lang)}
              </h3>
              <button
                type="button"
                className="mm-cal-nav-btn"
                onClick={() => setSelectedIso(null)}
                aria-label={lang === 'de' ? 'Auswahl schließen' : 'Close selection'}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>

            {selectedDayShifts.length === 0 ? (
              <p className="mm-cal-selected-empty">{t(lang, 'noShiftsOnDay')}</p>
            ) : (
              <div className="mm-cal-selected-list">
                {selectedDayShifts.map((s) => {
                  const isMine = s.assignedStaffIds.includes(me.id);
                  return (
                    <div key={s.id} className="mm-cal-selected-item">
                      <div className="mm-cal-selected-info">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <CompanyBadge company={s.company} short />
                          {isMine && (
                            <span
                              className="badge"
                              style={{ background: '#166534', borderColor: '#166534', color: '#ffffff' }}
                            >
                              {lang === 'de' ? 'Eingeteilt' : 'Assigned'}
                            </span>
                          )}
                          <span className="badge badge--neutral">{localizeDepartment(s.department, lang)}</span>
                        </div>
                        <strong className="mm-cal-selected-client">{s.client}</strong>
                        <div className="mm-cal-selected-meta">
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <Clock size={12} aria-hidden="true" />
                            {t(lang, 'fromToApprox', { start: s.startTime, end: s.endTimeApprox })}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <MapPin size={12} aria-hidden="true" />
                            {renderMmText(s.location)}
                          </span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <a
                          href={buildGoogleMapsDirectionsUrl(s.location)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mm-cal-nav-btn"
                          style={{ textDecoration: 'none' }}
                        >
                          <MapPin size={12} aria-hidden="true" /> {lang === 'de' ? 'Route' : 'Directions'}{' '}
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                        <a
                          href={buildGoogleMapsSearchUrl(s.location)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mm-cal-nav-btn"
                          style={{ textDecoration: 'none' }}
                        >
                          Google Maps <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Detailed Shift Cards Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 360px), 1fr))', gap: 'var(--space-5)' }}>
        {visible.map((s) => {
          const isMine = s.assignedStaffIds.includes(me.id);
          return (
            <article key={s.id} className="card">
              <div className="ui-card-head">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <CompanyBadge company={s.company} />
                    {isMine && (
                      <span className="badge badge--ink">
                        {lang === 'de' ? 'Eingeteilt' : 'Assigned'}
                      </span>
                    )}
                  </div>
                  <h3 className="ui-section-title">{renderMmText(s.client)}</h3>
                  <span className="ui-caption">
                    <CalendarDays size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                    {getIsoWeekFromIso(s.date).label} · {formatShortDate(s.date, lang)}
                  </span>
                </div>
              </div>

              <div style={{ padding: 'var(--space-5) var(--space-6)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: 'var(--text-strong)' }}>
                    <Clock size={14} aria-hidden="true" /> {t(lang, 'fromToApprox', { start: s.startTime, end: s.endTimeApprox })}
                  </span>
                  <span className="mm-dept-pill">{localizeDepartment(s.department, lang)}</span>
                </div>

                <div style={{ fontSize: 13.5, color: 'var(--text-body)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <MapPin size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
                  <span>{renderMmText(s.location)}</span>
                </div>

                {(s.contactPerson || s.contactPhone || s.contactEmail) && (
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {s.contactPerson && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <UserCheck size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
                        <span>{s.contactPerson}</span>
                      </span>
                    )}
                    {s.contactPhone && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Phone size={12} aria-hidden="true" style={{ flexShrink: 0 }} />
                        <span>{s.contactPhone}</span>
                      </span>
                    )}
                    {s.contactEmail && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Mail size={12} aria-hidden="true" style={{ flexShrink: 0 }} />
                        <span>{s.contactEmail}</span>
                      </span>
                    )}
                  </div>
                )}

                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Shirt size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
                  <span>{renderMmText(s.dressCode)}</span>
                </div>

                <div style={{ paddingTop: 6 }}>
                  <LocationMapEmbed location={s.location} lang={lang} compact />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
