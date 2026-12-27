import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Briefcase,
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Palmtree,
  Phone,
  Shirt,
  UserCheck,
} from 'lucide-react';
import {
  calculateNetMinutes,
  formatShortDate,
  formatWorkedHours,
  type AppLanguage,
} from '@mm/shared';
import type {
  CompanySettings,
  HoursEntry,
  MandatoryNotice,
  ShiftItem,
  StaffUser,
  VacationRequest,
} from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import LocationMapEmbed, {
  buildGoogleMapsDirectionsUrl,
} from '../../components/LocationMapEmbed';
import TimePicker24, { isNextDayTime } from '../../components/TimePicker24';
import { localizeDepartment, t } from '../../lib/i18n';
import { getIsoWeekFromIso } from '../../lib/kwUtils';
import { extractShiftTaskAndWarning, openPersonalShiftsPdf } from '../../lib/pdfExport';
import type { View } from '../Layout/navigation';
import PersonalKwScheduleTable from './PersonalKwScheduleTable';
import './DashboardView.css';

interface DashboardViewProps {
  me: StaffUser;
  lang: AppLanguage;
  shifts: ShiftItem[];
  hours: HoursEntry[];
  vacations: VacationRequest[];
  notices: MandatoryNotice[];
  settings: CompanySettings;
  onSaveCheckInOut: (shift: ShiftItem, checkIn: string, checkOut: string) => void;
  onNavigate: (view: View) => void;
}

export default function DashboardView({
  me,
  lang,
  shifts,
  hours,
  vacations,
  notices,
  settings,
  onSaveCheckInOut,
  onNavigate,
}: DashboardViewProps) {
  const myShifts = shifts
    .filter((s) => me.role === 'admin' || s.assignedStaffIds.includes(me.id))
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));

  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(null);
  const nextDienstCardRef = useRef<HTMLElement>(null);

  const nextShift = myShifts[0] ?? null;
  const focusedShift = myShifts.find((s) => s.id === selectedShiftId) ?? nextShift;
  const focusedParsed = focusedShift ? extractShiftTaskAndWarning(focusedShift) : null;

  const myHours = hours.filter((h) => h.userId === me.id);
  const totalMinutes = myHours.reduce(
    (sum, h) => sum + calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes),
    0
  );

  // Match any saved Check-In/Out entry per shift so confirmed shifts stay green across switches & reloads
  const savedEntryForShift = (shift: ShiftItem): HoursEntry | undefined =>
    myHours.find(
      (h) =>
        h.date === shift.date &&
        (h.notes?.includes(`[${shift.id}]`) || h.companyName === shift.client)
    );

  const confirmedShiftIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of myShifts) {
      if (savedEntryForShift(s)) set.add(s.id);
    }
    return set;
  }, [myShifts, myHours]);

  const focusedSavedEntry = focusedShift ? savedEntryForShift(focusedShift) : undefined;
  const [checkInTime, setCheckInTime] = useState<string>(
    focusedSavedEntry?.startTime ?? focusedShift?.startTime ?? '08:00'
  );
  const [checkOutTime, setCheckOutTime] = useState<string>(
    focusedSavedEntry?.endTime ?? focusedShift?.endTimeApprox ?? '16:00'
  );
  const [isDirtySinceSave, setIsDirtySinceSave] = useState(false);

  // Sync parallel Check-In & Check-Out pickers whenever user clicks a different Dienst on the calendar
  useEffect(() => {
    if (!focusedShift) return;
    const saved = savedEntryForShift(focusedShift);
    setCheckInTime(saved?.startTime ?? focusedShift.startTime);
    setCheckOutTime(saved?.endTime ?? focusedShift.endTimeApprox);
    setIsDirtySinceSave(false);
  }, [focusedShift?.id, focusedSavedEntry?.startTime, focusedSavedEntry?.endTime]);

  const isFocusedConfirmed = Boolean(focusedSavedEntry) && !isDirtySinceSave;
  const draftDurationMinutes = useMemo(
    () => calculateNetMinutes(checkInTime, checkOutTime, 0),
    [checkInTime, checkOutTime]
  );

  const handleConfirmCheckInOut = () => {
    if (!focusedShift) return;
    onSaveCheckInOut(focusedShift, checkInTime, checkOutTime);
    setIsDirtySinceSave(false);
  };

  const myPendingVacations = vacations.filter((v) => v.userId === me.id && v.status === 'pending').length;
  const unreadNotices = notices.filter((n) => !n.acknowledgedByIds.includes(me.id)).length;

  const handleDownloadSchedule = (subset?: ShiftItem[], label?: string) => {
    const list = subset && subset.length > 0 ? subset : myShifts;
    const periodLabel =
      label ||
      (list.length > 1
        ? `${formatShortDate(list[0].date, lang)} – ${formatShortDate(list[list.length - 1].date, lang)}`
        : list[0]
          ? formatShortDate(list[0].date, lang)
          : lang === 'de'
            ? 'Aktueller Dienstplan'
            : 'Current Schedule');

    openPersonalShiftsPdf({
      worker: me,
      shifts: list,
      adminNotices: notices,
      settings,
      lang,
      periodLabel,
    });
  };

  const handleSelectShiftForMap = (shift: ShiftItem) => {
    setSelectedShiftId(shift.id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      nextDienstCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="mm-dash">
      {/* COMPACT TOP BAR — Small & Clean (no Send Hours button, no duplicate giant stat rows) */}
      <header className="mm-dash-bar">
        <div className="mm-dash-bar-top">
          <div className="mm-dash-bar-left">
            <span className="mm-dash-greeting">
              {lang === 'de' ? 'Servus' : 'Hello'}, {me.firstName}
            </span>
            <h1 className="mm-dash-title">{lang === 'de' ? 'Mein Dienst' : 'My Dienst'}</h1>
            {nextShift && (
              <span className="mm-dash-next-pill">
                <CompanyBadge company={nextShift.company} short />
                <strong>{renderMmText(nextShift.client)}</strong>
                <span>
                  {formatShortDate(nextShift.date, lang)} · {nextShift.startTime}–{nextShift.endTimeApprox}
                </span>
              </span>
            )}
          </div>

          <div className="mm-dash-actions">
            <button
              type="button"
              className="btn btn--ink btn--sm"
              onClick={() => onNavigate('availability')}
            >
              <CalendarCheck2 size={14} aria-hidden="true" />
              <span>{t(lang, 'nextWeekAvailabilityBtn')}</span>
            </button>
            <button
              type="button"
              className="mm-dash-plan-btn"
              onClick={() => onNavigate('calendar')}
            >
              <CalendarDays size={14} aria-hidden="true" />
              <span>{lang === 'de' ? 'Mein Dienstplan' : 'My Dienstplan'}</span>
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={myShifts.length === 0}
              onClick={() => handleDownloadSchedule()}
            >
              <Download size={14} aria-hidden="true" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* Single Slim Compact KPI Strip */}
        <div className="mm-dash-micro-strip">
          <button type="button" className="mm-dash-micro-chip mm-dash-micro-chip--orange" onClick={() => onNavigate('hours')}>
            <Clock size={13} aria-hidden="true" />
            <strong>{formatWorkedHours(totalMinutes)}</strong>
            <span>{t(lang, 'hours')}</span>
          </button>
          <button type="button" className="mm-dash-micro-chip mm-dash-micro-chip--green" onClick={() => onNavigate('calendar')}>
            <CalendarDays size={13} aria-hidden="true" />
            <strong>{myShifts.length}</strong>
            <span>{lang === 'de' ? 'Dienste' : 'Shifts'}</span>
          </button>
          <button type="button" className="mm-dash-micro-chip" onClick={() => onNavigate('vacation')}>
            <Palmtree size={13} aria-hidden="true" />
            <strong>{myPendingVacations}</strong>
            <span>{t(lang, 'vacation')}</span>
          </button>
          <button type="button" className="mm-dash-micro-chip" onClick={() => onNavigate('notifications')}>
            <Bell size={13} aria-hidden="true" />
            <strong>{unreadNotices > 0 ? unreadNotices : notices.length}</strong>
            <span>{t(lang, 'notifications')}</span>
          </button>
        </div>
      </header>

      {/* MAIN CHARACTER WORKSPACE: Personal KW Calendar + Check-In/Out Card (left) & Next Dienst Map Card (right) */}
      <div className="mm-dash-row mm-dash-row--calendar-main">
        <div className="mm-dash-main-col">
          <PersonalKwScheduleTable
            lang={lang}
            shifts={myShifts}
            selectedShiftId={focusedShift?.id ?? null}
            confirmedShiftIds={confirmedShiftIds}
            onSelectShiftForMap={handleSelectShiftForMap}
            onOpenFullCalendar={() => onNavigate('calendar')}
            onDownloadPdf={handleDownloadSchedule}
          />

          {/* EASY CHECK-IN & CHECK-OUT CARD FOR CLICKED / NEXT DIENST */}
          {focusedShift && (
            <section className={`card mm-cio-card ${isFocusedConfirmed ? 'is-confirmed' : ''}`}>
              <div className="mm-cio-head">
                <div className="mm-cio-shift-pill">
                  <CompanyBadge company={focusedShift.company} short />
                  <strong className="mm-cio-client">{renderMmText(focusedShift.client)}</strong>
                  <span className="mm-cio-meta">
                    {getIsoWeekFromIso(focusedShift.date).label} · {formatShortDate(focusedShift.date, lang)} ·{' '}
                    {localizeDepartment(focusedShift.department, lang)}
                  </span>
                </div>
                <span className={`mm-cio-dur ${isFocusedConfirmed ? 'is-confirmed' : ''}`}>
                  {isFocusedConfirmed && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                  {formatWorkedHours(draftDurationMinutes)}
                </span>
              </div>

              <div className="mm-cio-grid">
                <div className="mm-cio-field">
                  <label className="mm-cio-label">
                    <LogIn size={14} aria-hidden="true" />
                    <span>Check-In</span>
                  </label>
                  <TimePicker24
                    value={checkInTime}
                    onChange={(val) => {
                      setCheckInTime(val);
                      setIsDirtySinceSave(true);
                    }}
                    lang={lang}
                  />
                </div>

                <div className="mm-cio-field">
                  <label className="mm-cio-label">
                    <LogOut size={14} aria-hidden="true" />
                    <span>Check-Out</span>
                  </label>
                  <TimePicker24
                    value={checkOutTime}
                    onChange={(val) => {
                      setCheckOutTime(val);
                      setIsDirtySinceSave(true);
                    }}
                    compareStartTime={checkInTime}
                    lang={lang}
                  />
                </div>
              </div>

              <button
                type="button"
                className={`mm-cio-submit-btn ${isFocusedConfirmed ? 'is-confirmed' : ''}`}
                onClick={handleConfirmCheckInOut}
              >
                <CheckCircle2 size={18} aria-hidden="true" />
                <span>
                  {isFocusedConfirmed
                    ? lang === 'de'
                      ? 'Bestätigt & Gespeichert'
                      : 'Confirmed & Saved'
                    : lang === 'de'
                      ? 'Bestätigen & Speichern'
                      : 'Confirm & Save'}
                </span>
              </button>
            </section>
          )}
        </div>

        {/* Nearby Side Card: Next Dienst + Directions & Google Maps + Compact Notices */}
        <div className="mm-dash-side">
          <section ref={nextDienstCardRef} className="card mm-next-compact-card">
            <div className="ui-card-head mm-next-compact-head">
              <div style={{ minWidth: 0 }}>
                <h2 className="ui-section-title" style={{ fontSize: 15.5 }}>
                  {focusedShift?.id === nextShift?.id
                    ? lang === 'de'
                      ? 'Nächster Dienst'
                      : 'Next Dienst'
                    : lang === 'de'
                      ? 'Ausgewählter Dienst'
                      : 'Selected Dienst'}
                </h2>
                <span className={focusedShift ? 'mm-next-compact-client' : 'ui-caption'}>
                  {focusedShift ? renderMmText(focusedShift.client) : t(lang, 'noUpcomingShift')}
                </span>
              </div>
              {focusedShift && (
                <a
                  href={buildGoogleMapsDirectionsUrl(focusedShift.location)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--secondary btn--sm"
                  title={focusedShift.location}
                >
                  <MapPin size={13} aria-hidden="true" /> {t(lang, 'openMaps')}{' '}
                  <ExternalLink size={11} aria-hidden="true" />
                </a>
              )}
            </div>

            {focusedShift ? (
              <div className="mm-next-compact-body">
                {focusedParsed?.warningNote && (
                  <div className="mm-plan-warning">
                    <AlertTriangle size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{focusedParsed.warningNote}</span>
                  </div>
                )}

                <div className="mm-compact-grid">
                  <div className="mm-compact-cell">
                    <span className="mm-compact-label">
                      <CalendarDays size={12} aria-hidden="true" /> {t(lang, 'date')}
                    </span>
                    <span className="mm-compact-val">
                      {getIsoWeekFromIso(focusedShift.date).label} · {formatShortDate(focusedShift.date, lang)}
                    </span>
                  </div>
                  <div className="mm-compact-cell">
                    <span className="mm-compact-label">
                      <Clock size={12} aria-hidden="true" /> {t(lang, 'time')}
                    </span>
                    <span className="mm-compact-val">
                      {focusedShift.startTime}–{focusedShift.endTimeApprox} Uhr
                      {isNextDayTime(focusedShift.startTime, focusedShift.endTimeApprox) ? ' (+1)' : ''}
                    </span>
                  </div>
                </div>

                <div className="mm-compact-meta">
                  <div className="mm-compact-meta-line">
                    <Briefcase size={13} aria-hidden="true" />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                      <CompanyBadge company={focusedShift.company} short />
                      <span className="mm-dept-pill">{localizeDepartment(focusedShift.department, lang)}</span>
                      {focusedParsed?.specialTask && (
                        <span className="badge badge--accent">{focusedParsed.specialTask}</span>
                      )}
                    </div>
                  </div>

                  <div className="mm-compact-meta-line">
                    <Shirt size={13} aria-hidden="true" />
                    <span>{renderMmText(focusedShift.dressCode)}</span>
                  </div>

                  {(focusedShift.contactPerson || focusedShift.contactPhone || focusedShift.contactEmail) && (
                    <div className="mm-compact-meta-line">
                      <UserCheck size={13} aria-hidden="true" />
                      <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'center' }}>
                        {focusedShift.contactPerson && <strong>{focusedShift.contactPerson}</strong>}
                        {focusedShift.contactPhone && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Phone size={11} aria-hidden="true" /> {focusedShift.contactPhone}
                          </span>
                        )}
                        {focusedShift.contactEmail && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Mail size={11} aria-hidden="true" /> {focusedShift.contactEmail}
                          </span>
                        )}
                      </span>
                    </div>
                  )}

                  {focusedParsed?.cleanNotes && (
                    <div className="mm-compact-note">{renderMmText(focusedParsed.cleanNotes)}</div>
                  )}
                </div>

                <div className="mm-compact-map-wrap">
                  <LocationMapEmbed location={focusedShift.location} lang={lang} compact />
                </div>
              </div>
            ) : (
              <div style={{ padding: 20, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
                {t(lang, 'noUpcomingShift')}
              </div>
            )}
          </section>

          <section className="card card--notice-green-slash">
            <div className="ui-card-head" style={{ padding: '12px 16px' }}>
              <div>
                <h2 className="ui-section-title" style={{ fontSize: 14.5 }}>
                  {lang === 'de' ? 'Wichtige Mitteilungen' : 'Important Notices'}
                </h2>
              </div>
              <button
                type="button"
                className="btn btn--orange btn--sm"
                onClick={() => onNavigate('notifications')}
              >
                {lang === 'de' ? 'Alle' : 'All'} <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>
            <div className="mm-list-pad" style={{ padding: '10px 14px 12px', gap: 8 }}>
              {notices.slice(0, 2).map((n) => (
                <div key={n.id} className="mm-mini-row" style={{ alignItems: 'flex-start', padding: '8px 10px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <strong style={{ fontSize: 12.5, color: 'var(--text-strong)' }}>{renderMmText(n.title)}</strong>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{renderMmText(n.createdBy)}</span>
                  </div>
                  {n.company && <CompanyBadge company={n.company} short />}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
