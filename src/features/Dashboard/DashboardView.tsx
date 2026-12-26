import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Briefcase,
  CalendarCheck2,
  CalendarDays,
  Clock,
  Download,
  ExternalLink,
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
  buildGoogleMapsSearchUrl,
} from '../../components/LocationMapEmbed';
import { isNextDayTime } from '../../components/TimePicker24';
import { localizeDepartment, t } from '../../lib/i18n';
import { getIsoWeekFromIso } from '../../lib/kwUtils';
import { extractShiftTaskAndWarning, openPersonalShiftsPdf } from '../../lib/pdfExport';
import PageHero from '../Layout/PageHero';
import type { View } from '../Layout/navigation';
import './DashboardView.css';

interface DashboardViewProps {
  me: StaffUser;
  lang: AppLanguage;
  shifts: ShiftItem[];
  hours: HoursEntry[];
  vacations: VacationRequest[];
  notices: MandatoryNotice[];
  settings: CompanySettings;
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
  onNavigate,
}: DashboardViewProps) {
  const myShifts = shifts
    .filter((s) => me.role === 'admin' || s.assignedStaffIds.includes(me.id))
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));

  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(null);
  const nextShift = myShifts[0] ?? null;
  const focusedShift = myShifts.find((s) => s.id === selectedShiftId) ?? nextShift;
  const nextParsed = nextShift ? extractShiftTaskAndWarning(nextShift) : null;
  const focusedParsed = focusedShift ? extractShiftTaskAndWarning(focusedShift) : null;

  const myHours = hours.filter((h) => h.userId === me.id);
  const totalMinutes = myHours.reduce(
    (sum, h) => sum + calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes),
    0
  );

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

  return (
    <div className="mm-dash">
      <PageHero
        eyebrow={`${lang === 'de' ? 'Servus' : 'Hello'}, ${me.firstName}`}
        title={t(lang, 'myShift')}
        context={
          nextShift ? (
            <div className="mm-hero-shift">
              <div className="mm-hero-shift-top">
                <CompanyBadge company={nextShift.company} short />
                <strong className="mm-hero-shift-client">{renderMmText(nextShift.client)}</strong>
                {nextParsed?.specialTask && (
                  <span className="badge badge--accent">{nextParsed.specialTask}</span>
                )}
              </div>
              <div className="mm-hero-shift-schedule">
                <span className="mm-hero-shift-date">
                  <CalendarDays size={15} aria-hidden="true" />
                  {formatShortDate(nextShift.date, lang)}
                </span>
                <span className="mm-hero-shift-time">
                  <Clock size={15} aria-hidden="true" />
                  {nextShift.startTime}–{nextShift.endTimeApprox} Uhr
                  {isNextDayTime(nextShift.startTime, nextShift.endTimeApprox) && (
                    <span className="badge badge--warning" style={{ marginLeft: 4 }}>
                      {lang === 'de' ? '+1 Tag' : '+1 day'}
                    </span>
                  )}
                </span>
              </div>
            </div>
          ) : (
            <span>{t(lang, 'noUpcomingShift')}</span>
          )
        }
        stats={[
          { label: t(lang, 'hoursThisMonth'), value: formatWorkedHours(totalMinutes) },
          { label: t(lang, 'upcomingShifts'), value: myShifts.length },
          { label: t(lang, 'openVacations'), value: myPendingVacations },
          { label: t(lang, 'unreadNotices'), value: unreadNotices },
        ]}
        actions={
          <>
            <button
              type="button"
              className="btn btn--ink btn--lg"
              onClick={() => onNavigate('availability')}
            >
              <CalendarCheck2 size={16} aria-hidden="true" /> {t(lang, 'nextWeekAvailabilityBtn')}
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--lg"
              disabled={myShifts.length === 0}
              onClick={() => handleDownloadSchedule()}
            >
              <Download size={16} aria-hidden="true" /> {t(lang, 'downloadSchedulePdf')}
            </button>
            <button type="button" className="btn btn--orange btn--lg" onClick={() => onNavigate('hours')}>
              {t(lang, 'sendHours')} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </>
        }
      />

      {/* Quick Action KPI Tiles */}
      <div className="mm-quick-grid">
        <button type="button" className="mm-quick-tile mm-quick-tile--orange" onClick={() => onNavigate('hours')}>
          <span className="mm-quick-tile-label">
            <Clock size={15} aria-hidden="true" /> {t(lang, 'hours')}
          </span>
          <span className="mm-quick-tile-val">{formatWorkedHours(totalMinutes)}</span>
        </button>
        <button type="button" className="mm-quick-tile mm-quick-tile--green" onClick={() => onNavigate('calendar')}>
          <span className="mm-quick-tile-label">
            <CalendarDays size={15} aria-hidden="true" /> {t(lang, 'calendar')}
          </span>
          <span className="mm-quick-tile-val">{myShifts.length}</span>
        </button>
        <button type="button" className="mm-quick-tile" onClick={() => onNavigate('vacation')}>
          <span className="mm-quick-tile-label">
            <Palmtree size={15} aria-hidden="true" /> {t(lang, 'vacation')}
          </span>
          <span className="mm-quick-tile-val">{myPendingVacations}</span>
        </button>
        <button type="button" className="mm-quick-tile" onClick={() => onNavigate('notifications')}>
          <span className="mm-quick-tile-label">
            <Bell size={15} aria-hidden="true" /> {t(lang, 'notifications')}
          </span>
          <span className="mm-quick-tile-val">{notices.length}</span>
        </button>
      </div>

      <div className="mm-dash-row mm-dash-row--plan">
        {/* BIG Primary Column: Full Dienstplan / Upcoming Shifts List */}
        <section className="card card--accent-orange">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">
                {lang === 'de' ? 'Anstehende Dienste · Dein Dienstplan' : 'Upcoming Shifts · Your Schedule'}
              </h2>
              <span className="ui-caption">
                {renderMmText('M&M Unternehmensgruppe')} · {myShifts.length}{' '}
                {lang === 'de' ? (myShifts.length === 1 ? 'Dienst' : 'Dienste') : myShifts.length === 1 ? 'shift' : 'shifts'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn--orange btn--sm"
                disabled={myShifts.length === 0}
                onClick={() => handleDownloadSchedule()}
              >
                <Download size={14} aria-hidden="true" />{' '}
                {lang === 'de' ? 'Dienst herunterladen' : 'Download PDF'}
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onNavigate('calendar')}
              >
                <CalendarDays size={14} aria-hidden="true" /> {t(lang, 'calendar')}
              </button>
            </div>
          </div>

          <div className="mm-plan-list">
            {myShifts.length === 0 ? (
              <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
                {t(lang, 'noUpcomingShift')}
              </div>
            ) : (
              myShifts.map((s, idx) => {
                const parsed = extractShiftTaskAndWarning(s);
                const isSelected = focusedShift?.id === s.id;
                const isNext = idx === 0;
                return (
                  <div
                    key={s.id}
                    className={`mm-plan-item ${isSelected ? 'is-selected' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedShiftId(s.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedShiftId(s.id);
                      }
                    }}
                  >
                    <div className="mm-plan-item-main">
                      <div className="mm-plan-item-badges">
                        {isNext && (
                          <span className="mm-plan-next-pill">
                            {lang === 'de' ? 'Nächster Dienst' : 'Next Shift'}
                          </span>
                        )}
                        <span className="badge badge--neutral">{getIsoWeekFromIso(s.date).label}</span>
                        <CompanyBadge company={s.company} short />
                        <span className="mm-dept-pill">{localizeDepartment(s.department, lang)}</span>
                        {parsed.specialTask && <span className="badge badge--accent">{parsed.specialTask}</span>}
                        {parsed.warningNote && (
                          <span className="badge badge--danger">
                            <AlertTriangle size={11} aria-hidden="true" />{' '}
                            {lang === 'de' ? 'Warnung' : 'Notice'}
                          </span>
                        )}
                      </div>

                      <div className="mm-plan-item-title">{renderMmText(s.client)}</div>

                      <div className="mm-plan-item-schedule">
                        <span className="mm-plan-date">
                          <CalendarDays size={14} aria-hidden="true" />
                          {formatShortDate(s.date, lang)}
                        </span>
                        <span className="mm-plan-time">
                          <Clock size={14} aria-hidden="true" />
                          {s.startTime}–{s.endTimeApprox} Uhr
                          {isNextDayTime(s.startTime, s.endTimeApprox) && (
                            <span className="badge badge--warning" style={{ marginLeft: 4 }}>
                              {lang === 'de' ? '+1 Tag' : '+1 day'}
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="mm-plan-item-meta">
                        <span className="mm-plan-meta-row">
                          <MapPin size={13} aria-hidden="true" />
                          <span>{renderMmText(s.location)}</span>
                        </span>
                        {s.dressCode && (
                          <span className="mm-plan-meta-row">
                            <Shirt size={13} aria-hidden="true" />
                            <span>{renderMmText(s.dressCode)}</span>
                          </span>
                        )}
                        {(s.contactPerson || s.contactPhone) && (
                          <span className="mm-plan-meta-row">
                            <UserCheck size={13} aria-hidden="true" />
                            <span>
                              {[s.contactPerson, s.contactPhone].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                        )}
                      </div>

                      {parsed.warningNote && (
                        <div className="mm-plan-warning">
                          <AlertTriangle size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
                          <span>{parsed.warningNote}</span>
                        </div>
                      )}
                    </div>

                    <div className="mm-plan-item-actions">
                      <a
                        href={buildGoogleMapsSearchUrl(s.location)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn--secondary btn--sm"
                        onClick={(e) => e.stopPropagation()}
                        title={`${lang === 'de' ? 'Standort in Google Maps öffnen' : 'Open location in Google Maps'}: ${s.location}`}
                      >
                        <MapPin size={14} aria-hidden="true" />
                        <span>{lang === 'de' ? 'Karte' : 'Map'}</span>
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* COMPACT Right Column: Small Next Shift Card + Important Notices */}
        <div className="mm-dash-side">
          <section className="card mm-next-compact-card">
            <div className="ui-card-head mm-next-compact-head">
              <div style={{ minWidth: 0 }}>
                <h2 className="ui-section-title" style={{ fontSize: 15.5 }}>
                  {focusedShift?.id === nextShift?.id
                    ? t(lang, 'nextShift')
                    : lang === 'de'
                      ? 'Ausgewählter Dienst'
                      : 'Selected Shift'}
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
            <div className="ui-card-head">
              <div>
                <h2 className="ui-section-title">
                  {lang === 'de' ? 'Wichtige Mitteilungen' : 'Important Notices'}
                </h2>
                <span className="ui-caption">{lang === 'de' ? 'Aktuelle Infos fürs Team' : 'Latest team updates'}</span>
              </div>
              <button
                type="button"
                className="btn btn--orange btn--sm"
                onClick={() => onNavigate('notifications')}
              >
                {lang === 'de' ? 'Alle ansehen' : 'View all'} <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>
            <div className="mm-list-pad">
              {notices.slice(0, 3).map((n) => (
                <div key={n.id} className="mm-mini-row" style={{ alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <strong style={{ fontSize: 13.5, color: 'var(--text-strong)' }}>{renderMmText(n.title)}</strong>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{renderMmText(n.createdBy)}</span>
                  </div>
                  {n.company ? (
                    <CompanyBadge company={n.company} short />
                  ) : (
                    <span className={`badge ${n.type === 'shift_change' ? 'badge--accent' : n.type === 'warning' ? 'badge--danger' : 'badge--neutral'}`}>
                      {n.type === 'shift_change'
                        ? t(lang, 'shiftChangeTag')
                        : n.type === 'warning'
                          ? t(lang, 'warningTag')
                          : 'Info'}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
