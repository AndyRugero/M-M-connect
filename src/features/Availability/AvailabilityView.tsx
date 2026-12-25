import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Lock,
  MapPin,
  Save,
  Shirt,
  StickyNote,
  Unlock,
  UserCheck,
} from 'lucide-react';
import { formatShortDate, type AppLanguage } from '@mm/shared';
import type {
  CompanySettings,
  MandatoryNotice,
  ShiftItem,
  StaffUser,
  WeeklyAvailabilityPlan,
} from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import LocationMapEmbed from '../../components/LocationMapEmbed';
import { isNextDayTime } from '../../components/TimePicker24';
import { localizeDepartment, t } from '../../lib/i18n';
import { extractShiftTaskAndWarning, openPersonalShiftsPdf } from '../../lib/pdfExport';
import PageHero from '../Layout/PageHero';
import type { View } from '../Layout/navigation';
import {
  buildMonthGrid,
  formatMonthTitle,
  getWeekdayLabels,
  groupShiftsByDate,
} from '../Calendar/calendarUtils';
import '../Calendar/CalendarView.css';
import { getNextWeekPlanningWindow } from './availabilityUtils';
import './AvailabilityView.css';

interface AvailabilityViewProps {
  me: StaffUser;
  lang: AppLanguage;
  shifts: ShiftItem[];
  notices: MandatoryNotice[];
  settings: CompanySettings;
  availabilityLocked: boolean;
  savedPlans: WeeklyAvailabilityPlan[];
  onSavePlan: (plan: Omit<WeeklyAvailabilityPlan, 'id' | 'updatedAt'>) => void;
  onNavigate: (view: View) => void;
}

export default function AvailabilityView({
  me,
  lang,
  shifts,
  notices,
  settings,
  availabilityLocked,
  savedPlans,
  onSavePlan,
  onNavigate,
}: AvailabilityViewProps) {
  const [now] = useState<Date>(() => new Date());

  const planningWindow = useMemo(() => getNextWeekPlanningWindow(now), [now]);
  const nextWeekSet = useMemo(() => new Set(planningWindow.weekDates), [planningWindow.weekDates]);
  // ONLY the Administration can close/lock availability — never auto-locked by the clock!
  const isLocked = Boolean(availabilityLocked);

  const savedPlan = useMemo(
    () => savedPlans.find((p) => p.weekStart === planningWindow.weekStartIso) ?? null,
    [savedPlans, planningWindow.weekStartIso]
  );

  const initialMonth = useMemo(() => {
    const [y, m] = planningWindow.weekStartIso.split('-').map(Number);
    return { year: y, month: m - 1 };
  }, [planningWindow.weekStartIso]);

  const [viewYear, setViewYear] = useState(initialMonth.year);
  const [viewMonth, setViewMonth] = useState(initialMonth.month);

  const [selectedDates, setSelectedDates] = useState<string[]>(() =>
    savedPlan && savedPlan.weekStart === planningWindow.weekStartIso
      ? savedPlan.availableDates.filter((d) => nextWeekSet.has(d))
      : []
  );
  const [notes, setNotes] = useState<string>(() =>
    savedPlan && savedPlan.weekStart === planningWindow.weekStartIso ? savedPlan.notes : ''
  );
  const [savedToast, setSavedToast] = useState(false);

  // Sync if user switches account or savedPlan updates for this target week
  useEffect(() => {
    if (savedPlan && savedPlan.weekStart === planningWindow.weekStartIso) {
      setSelectedDates(savedPlan.availableDates.filter((d) => nextWeekSet.has(d)));
      setNotes(savedPlan.notes);
    } else {
      setSelectedDates([]);
      setNotes('');
    }
  }, [me.id, planningWindow.weekStartIso, savedPlan, nextWeekSet]);

  const myShifts = useMemo(
    () =>
      shifts
        .filter((s) => me.role === 'admin' || s.assignedStaffIds.includes(me.id))
        .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`)),
    [shifts, me.id, me.role]
  );

  const nextWeekShifts = useMemo(
    () => myShifts.filter((s) => nextWeekSet.has(s.date.slice(0, 10))),
    [myShifts, nextWeekSet]
  );

  // Show next-week shifts first; also expose all other upcoming shifts from Admin so nothing is hidden
  const otherAssignedShifts = useMemo(
    () => myShifts.filter((s) => !nextWeekSet.has(s.date.slice(0, 10))),
    [myShifts, nextWeekSet]
  );

  const shiftsByDate = useMemo(() => groupShiftsByDate(myShifts), [myShifts]);
  const monthCells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, planningWindow.todayIso),
    [viewYear, viewMonth, planningWindow.todayIso]
  );
  const weekdays = useMemo(() => getWeekdayLabels(lang), [lang]);
  const monthTitle = useMemo(() => formatMonthTitle(viewYear, viewMonth, lang), [viewYear, viewMonth, lang]);

  // Months touched by next week (handles weeks crossing month/year boundary like Dec 28 - Jan 3)
  const targetMonths = useMemo(() => {
    const seen = new Map<string, { year: number; month: number }>();
    for (const iso of planningWindow.weekDates) {
      const [y, m] = iso.split('-').map(Number);
      const key = `${y}-${m - 1}`;
      if (!seen.has(key)) seen.set(key, { year: y, month: m - 1 });
    }
    return Array.from(seen.values());
  }, [planningWindow.weekDates]);

  const toggleDate = (isoDate: string) => {
    if (isLocked || !nextWeekSet.has(isoDate)) return;
    setSelectedDates((prev) =>
      prev.includes(isoDate) ? prev.filter((d) => d !== isoDate) : [...prev, isoDate].sort()
    );
  };

  const handleSave = () => {
    if (isLocked) return;
    onSavePlan({
      userId: me.id,
      weekStart: planningWindow.weekStartIso,
      availableDates: [...selectedDates].sort(),
      notes: notes.trim(),
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 3200);
  };

  const handleDownloadNextWeekPdf = () => {
    const list = nextWeekShifts.length > 0 ? nextWeekShifts : myShifts;
    openPersonalShiftsPdf({
      worker: me,
      shifts: list,
      adminNotices: notices,
      settings,
      lang,
      periodLabel: `${formatShortDate(planningWindow.weekStartIso, lang)} – ${formatShortDate(planningWindow.weekEndIso, lang)}`,
    });
  };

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

  const renderAssignedShiftCard = (s: ShiftItem) => {
    const parsed = extractShiftTaskAndWarning(s);
    return (
      <article
        key={s.id}
        style={{
          padding: 'var(--space-4) var(--space-5)',
          borderRadius: 'var(--radius-tile)',
          border: parsed.warningNote ? '1.5px solid #b8553a' : '1px solid var(--border)',
          background: 'var(--surface-elevated)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <CompanyBadge company={s.company} short />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="mm-dept-pill">{localizeDepartment(s.department, lang)}</span>
            {parsed.specialTask && <span className="badge badge--accent">{parsed.specialTask}</span>}
          </div>
        </div>
        <strong style={{ fontSize: 16.5, fontWeight: 800, color: 'var(--text-strong)' }}>{renderMmText(s.client)}</strong>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', fontSize: 14, fontWeight: 800, color: 'var(--text-strong)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <CalendarDays size={14} aria-hidden="true" /> {formatShortDate(s.date, lang)}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Clock size={14} aria-hidden="true" /> {s.startTime}–{s.endTimeApprox} Uhr
            {isNextDayTime(s.startTime, s.endTimeApprox) && (
              <span className="badge badge--warning">{lang === 'de' ? '+1 Tag' : '+1 day'}</span>
            )}
          </span>
        </div>

        {parsed.warningNote && (
          <div
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              border: '1px solid #b8553a',
              background: 'rgba(252, 106, 34, 0.1)',
              color: '#9c2b23',
              fontSize: 12.5,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'flex-start',
              gap: 7,
            }}
          >
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
            <span>{parsed.warningNote}</span>
          </div>
        )}

        <div style={{ fontSize: 13, color: 'var(--text-body)', display: 'flex', alignItems: 'center', gap: 7 }}>
          <MapPin size={13} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{renderMmText(s.location)}</span>
        </div>
        {s.contactPerson && (
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 7 }}>
            <UserCheck size={13} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>
              {s.contactPerson}
              {s.contactPhone ? ` · ${s.contactPhone}` : ''}
            </span>
          </div>
        )}
        <div style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 7 }}>
          <Shirt size={13} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{renderMmText(s.dressCode)}</span>
        </div>
        {parsed.cleanNotes && (
          <div style={{ fontSize: 12.5, color: 'var(--text-body)' }}>{renderMmText(parsed.cleanNotes)}</div>
        )}

        <LocationMapEmbed location={s.location} lang={lang} compact />
      </article>
    );
  };

  return (
    <div className="mm-avail-view">
      <PageHero
        eyebrow="M&M Unternehmensgruppe · Dienstplanung"
        title={t(lang, 'nextWeekAvailabilityBtn')}
        context={
          <span>
            {lang === 'de' ? 'Planungszeitraum:' : 'Planning week:'}{' '}
            <strong>
              {formatShortDate(planningWindow.weekStartIso, lang)} – {formatShortDate(planningWindow.weekEndIso, lang)}
            </strong>
          </span>
        }
        stats={[
          {
            label: lang === 'de' ? 'Ausgewählte Tage' : 'Selected Days',
            value: `${selectedDates.length} / 7`,
          },
          {
            label: lang === 'de' ? 'Status' : 'Status',
            value: isLocked
              ? lang === 'de'
                ? 'Geschlossen'
                : 'Closed'
              : lang === 'de'
                ? 'Offen'
                : 'Open',
          },
          {
            label: lang === 'de' ? 'Dienste nächste Woche' : 'Next Week Shifts',
            value: nextWeekShifts.length,
          },
          {
            label: lang === 'de' ? 'Alle meine Dienste' : 'All My Shifts',
            value: myShifts.length,
          },
        ]}
        actions={
          <>
            {myShifts.length > 0 && (
              <button
                type="button"
                className="btn btn--orange btn--lg"
                onClick={handleDownloadNextWeekPdf}
              >
                <Download size={16} aria-hidden="true" /> {t(lang, 'downloadSchedulePdf')}
              </button>
            )}
            <button
              type="button"
              className="btn btn--secondary btn--lg"
              onClick={() => onNavigate('dashboard')}
            >
              <ArrowLeft size={16} aria-hidden="true" /> {t(lang, 'myShift')}
            </button>
          </>
        }
      />

      {/* Admin-Controlled Availability Status Banner */}
      <div className={`mm-avail-deadline-box ${isLocked ? 'is-locked' : ''}`} role="status">
        <div className="mm-avail-deadline-main">
          {isLocked ? (
            <Lock size={20} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          ) : (
            <Unlock size={20} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          )}
          <div>
            <h2 className="mm-avail-deadline-title">
              {isLocked
                ? lang === 'de'
                  ? 'Verfügbarkeit vom Büro geschlossen'
                  : 'Availability closed by Office'
                : lang === 'de'
                  ? 'Verfügbarkeit ist offen — Tage für nächste Woche auswählen'
                  : 'Availability is open — select your days for next week'}
            </h2>
            <p className="mm-avail-deadline-text">
              {isLocked ? t(lang, 'availabilityLockedNotice') : t(lang, 'availabilityDeadlineRule')}
            </p>
          </div>
        </div>

        <span className={`badge ${isLocked ? 'badge--danger' : 'badge--success'}`}>
          {isLocked ? <Lock size={12} aria-hidden="true" /> : <Check size={12} aria-hidden="true" />}
          {isLocked
            ? lang === 'de'
              ? 'Geschlossen (Admin)'
              : 'Closed (Admin)'
            : lang === 'de'
              ? 'Offen'
              : 'Open'}
        </span>
      </div>

      {savedToast && (
        <div className="ui-alert ui-alert--success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{t(lang, 'availabilitySavedMsg')}</span>
        </div>
      )}

      {/* Interactive Dark-Green M&M Calendar — Click Next-Week Days to Select Availability */}
      <section className="mm-cal-card" aria-label={t(lang, 'mmCalendar')}>
        <div className="mm-cal-head">
          <div className="mm-cal-title-wrap">
            <span className="mm-cal-icon-box" aria-hidden="true">
              <CalendarCheck2 size={17} />
            </span>
            <div>
              <h2 className="mm-cal-title">{renderMmText(t(lang, 'mmCalendar'))}</h2>
              <span className="mm-cal-subtitle">
                {isLocked
                  ? lang === 'de'
                    ? 'Vom Büro geschlossen — nur Ansicht'
                    : 'Closed by Office — read-only'
                  : lang === 'de'
                    ? 'Klicke auf Tage der nächsten Woche, um deine Verfügbarkeit auszuwählen'
                    : 'Click days in next week to mark when you can work'}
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
          </div>
        </div>

        <div className="mm-cal-weekdays" role="row">
          {weekdays.map((day) => (
            <div key={day} className="mm-cal-weekday" role="columnheader">
              {day}
            </div>
          ))}
        </div>

        <div className="mm-cal-grid" role="grid" aria-label={monthTitle}>
          {monthCells.map((cell) => {
            if (!cell.inCurrentMonth) {
              return <div key={cell.isoDate} className="mm-cal-spacer" aria-hidden="true" />;
            }

            const isNextWeek = nextWeekSet.has(cell.isoDate);
            const isAvailable = selectedDates.includes(cell.isoDate);
            const isPast = cell.isoDate < planningWindow.todayIso;
            const dayShifts = shiftsByDate[cell.isoDate] ?? [];

            const classes = [
              'mm-cal-cell',
              isPast ? 'is-past' : '',
              cell.isToday ? 'is-today' : '',
              isNextWeek ? 'is-next-week' : 'is-non-target',
              isAvailable ? 'is-available' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <button
                key={cell.isoDate}
                type="button"
                className={classes}
                disabled={isLocked || !isNextWeek}
                aria-pressed={isNextWeek ? isAvailable : undefined}
                aria-label={`${formatShortDate(cell.isoDate, lang)}${
                  isAvailable ? `, ${t(lang, 'availableTag')}` : ''
                }`}
                title={
                  isNextWeek
                    ? isLocked
                      ? lang === 'de'
                        ? 'Vom Büro geschlossen'
                        : 'Closed by Office'
                      : lang === 'de'
                        ? 'Klicken zum Umschalten'
                        : 'Click to toggle availability'
                    : lang === 'de'
                      ? 'Nur Tage der nächsten Woche sind auswählbar'
                      : 'Only next week days can be selected'
                }
                onClick={() => toggleDate(cell.isoDate)}
              >
                <div className="mm-cal-cell-top">
                  <span className="mm-cal-day-num">{cell.dayNumber}</span>
                  {isAvailable && <Check size={13} aria-hidden="true" className="mm-avail-check-icon" />}
                </div>

                {isNextWeek &&
                  (isAvailable ? (
                    <span className="mm-avail-day-tag">
                      <Check size={10} aria-hidden="true" />
                      <span className="mm-avail-day-label">{t(lang, 'availableTag')}</span>
                    </span>
                  ) : (
                    !isLocked && (
                      <span className="mm-avail-day-hint">
                        +<span className="mm-avail-day-label"> {lang === 'de' ? 'Wählen' : 'Select'}</span>
                      </span>
                    )
                  ))}

                {dayShifts.length > 0 && (
                  <div className="mm-cal-shifts">
                    {dayShifts.map((s) => {
                      const companyKey = s.company ?? 'catering';
                      return (
                        <div
                          key={s.id}
                          className={`mm-cal-shift-pill mm-cal-shift-pill--${companyKey} is-mine`}
                          title={`${s.startTime}–${s.endTimeApprox} Uhr · ${s.client}`}
                        >
                          <span className="mm-cal-shift-time">{s.startTime}</span>
                          <span className="mm-cal-shift-client">{s.client}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="mm-cal-footer">
          <div className="mm-cal-legend">
            <span className="mm-cal-legend-item">
              <span className="mm-cal-legend-swatch" style={{ background: '#166534' }} />
              {t(lang, 'availableTag')} / {lang === 'de' ? 'Dienst' : 'Shift'}
            </span>
            <span className="mm-cal-legend-item">
              <span className="mm-cal-legend-swatch" style={{ background: '#86b99c' }} />
              {lang === 'de' ? 'Nächste Woche' : 'Next Week'}
            </span>
          </div>

          <div className="mm-cal-jumps">
            {targetMonths.map((entry) => {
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
                  {formatMonthTitle(entry.year, entry.month, lang)}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Split Row: Plan Preview Card + Notes Card */}
      <div className="mm-avail-grid">
        <section className="card card--accent-green">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">{t(lang, 'nextWeekPlanTitle')}</h2>
              <span className="ui-caption">
                {formatShortDate(planningWindow.weekStartIso, lang)} –{' '}
                {formatShortDate(planningWindow.weekEndIso, lang)} ·{' '}
                <strong>
                  {selectedDates.length}/7 {lang === 'de' ? 'Tage verfügbar' : 'days available'}
                </strong>
              </span>
            </div>
            <span className={`badge ${isLocked ? 'badge--danger' : 'badge--success'}`}>
              {isLocked
                ? lang === 'de'
                  ? 'Vom Büro geschlossen'
                  : 'Closed by Office'
                : lang === 'de'
                  ? 'Offen (änderbar)'
                  : 'Open (editable)'}
            </span>
          </div>

          <div className="mm-plan-days">
            {selectedDates.length === 0 ? (
              <div className="mm-plan-empty">
                {lang === 'de'
                  ? 'Noch keine Tage ausgewählt. Klicke oben im Kalender auf die Tage, an denen du nächste Woche arbeiten kannst.'
                  : 'No dates selected yet. Click the days in the calendar above when you can work next week.'}
              </div>
            ) : (
              selectedDates.map((iso) => {
                const dayShifts = shiftsByDate[iso] ?? [];
                return (
                  <button
                    key={iso}
                    type="button"
                    className="mm-plan-day-row is-available"
                    disabled={isLocked}
                    title={
                      isLocked
                        ? undefined
                        : lang === 'de'
                          ? 'Klicken zum Entfernen'
                          : 'Click to remove'
                    }
                    onClick={() => toggleDate(iso)}
                  >
                    <div className="mm-plan-day-left">
                      <span className="mm-plan-day-date">
                        <Check size={14} aria-hidden="true" />
                        {formatShortDate(iso, lang)}
                      </span>
                      {dayShifts.length > 0 && (
                        <span className="mm-plan-day-shift-mini">
                          {lang === 'de' ? 'Vom Büro eingeteilt:' : 'Assigned by Office:'}{' '}
                          {dayShifts.map((s) => `${s.startTime}–${s.endTimeApprox} Uhr ${s.client}`).join(' · ')}
                        </span>
                      )}
                    </div>

                    <span className="mm-plan-green-badge">
                      <Check size={12} aria-hidden="true" /> {t(lang, 'availableTag')}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {notes.trim() && (
            <div className="mm-plan-notes-preview">
              <strong style={{ display: 'block', marginBottom: 4, color: 'var(--text-strong)', fontSize: 12 }}>
                {lang === 'de' ? 'Deine Notiz:' : 'Your Note:'}
              </strong>
              {notes}
            </div>
          )}

          <div
            style={{
              padding: '0 var(--space-6) var(--space-5)',
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--text-muted)',
              lineHeight: 1.5,
            }}
          >
            {lang === 'de'
              ? 'Hinweis: Solange die Administration die Eingabe offen lässt, kannst du deine Tage jederzeit anpassen. Alle vom Büro eingeteilten Dienste erscheinen direkt unten.'
              : 'Note: As long as the Administration keeps availability open, you can update your days anytime. All shifts assigned by the office appear right below.'}
          </div>
        </section>

        {/* Notizen Space & Save / Back to Mein Dienst */}
        <section className="card">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">{t(lang, 'availabilityNotesTitle')}</h2>
              <span className="ui-caption">
                {lang === 'de'
                  ? 'Uhrzeiten, Wünsche oder Einschränkungen fürs Büro'
                  : 'Preferred times, requests, or constraints for the office'}
              </span>
            </div>
            <StickyNote size={18} aria-hidden="true" />
          </div>

          <div className="mm-avail-notes-body">
            <div className="mm-auth-field">
              <label htmlFor="mm-availability-notes">{lang === 'de' ? 'Notizen' : 'Notes'}</label>
              <textarea
                id="mm-availability-notes"
                className="mm-avail-textarea"
                disabled={isLocked}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  lang === 'de'
                    ? 'z.B. Montag erst ab 15:00 Uhr verfügbar, Mittwoch nur Frühschicht, Donnerstag frei wegen Uni…'
                    : 'e.g. Monday available from 15:00, Wednesday morning shift only, Thursday off…'
                }
              />
            </div>

            {!isLocked && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setSelectedDates([...planningWindow.weekDates])}
                >
                  {lang === 'de' ? 'Alle 7 Tage wählen' : 'Select all 7 days'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setSelectedDates([])}
                >
                  {lang === 'de' ? 'Auswahl leeren' : 'Clear days'}
                </button>
              </div>
            )}

            <div className="mm-avail-actions">
              <button
                type="button"
                className="btn btn--orange btn--lg"
                disabled={isLocked}
                onClick={handleSave}
              >
                {isLocked ? (
                  <>
                    <Lock size={15} aria-hidden="true" />
                    {lang === 'de' ? 'Vom Büro geschlossen' : 'Closed by Office'}
                  </>
                ) : (
                  <>
                    <Save size={15} aria-hidden="true" /> {t(lang, 'availabilitySaveBtn')}
                  </>
                )}
              </button>

              <button
                type="button"
                className="btn btn--secondary btn--lg"
                onClick={() => onNavigate('dashboard')}
              >
                <ArrowLeft size={15} aria-hidden="true" /> {t(lang, 'myShift')}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Live Admin-Assigned Shifts for Next Week (and any other assigned shifts) directly on screen */}
      <section className="card card--accent-orange">
        <div className="ui-card-head">
          <div>
            <h2 className="ui-section-title">
              {t(lang, 'nextWeekShiftsTitle')} ({nextWeekShifts.length})
            </h2>
            <span className="ui-caption">
              {lang === 'de'
                ? 'Alle Dienste, die die Administration für dich eingeteilt hat, erscheinen live hier inkl. Karte, Aufgaben & Warnungen.'
                : 'Every shift scheduled for you by the Administration appears live here with real map, tasks, and notices.'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {myShifts.length > 0 && (
              <button
                type="button"
                className="btn btn--orange btn--sm"
                onClick={handleDownloadNextWeekPdf}
              >
                <Download size={14} aria-hidden="true" /> {t(lang, 'downloadSchedulePdf')}
              </button>
            )}
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => onNavigate('dashboard')}
            >
              <ArrowLeft size={14} aria-hidden="true" /> {t(lang, 'myShift')}
            </button>
          </div>
        </div>

        <div style={{ padding: 'var(--space-5) var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          {nextWeekShifts.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13.5 }}>
              {lang === 'de'
                ? 'Für nächste Woche wurde vom Büro noch kein Dienst eingeteilt. Sobald der Admin dich einteilt, erscheint der Dienst sofort hier und unter „Mein Dienst“.'
                : 'No shift has been assigned by the office for next week yet. As soon as Admin schedules you, it appears immediately here and under "My Shift".'}
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 360px), 1fr))', gap: 'var(--space-4)' }}>
              {nextWeekShifts.map(renderAssignedShiftCard)}
            </div>
          )}

          {otherAssignedShifts.length > 0 && (
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 'var(--space-5)' }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 800, color: 'var(--text-strong)' }}>
                {lang === 'de'
                  ? `Weitere eingeteilte Dienste (${otherAssignedShifts.length})`
                  : `Other Scheduled Shifts (${otherAssignedShifts.length})`}
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 360px), 1fr))', gap: 'var(--space-4)' }}>
                {otherAssignedShifts.map(renderAssignedShiftCard)}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
