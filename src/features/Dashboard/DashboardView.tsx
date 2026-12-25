import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Briefcase,
  Building2,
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

  const nextShift = myShifts[0] ?? null;
  const nextParsed = nextShift ? extractShiftTaskAndWarning(nextShift) : null;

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

      <div className="mm-dash-row">
        {/* Main Next Assignment Card — single warm orange top border */}
        <section className="card card--accent-orange">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">{t(lang, 'nextShift')}</h2>
              <span className={nextShift ? 'mm-next-shift-client' : 'ui-caption'}>
                {nextShift ? renderMmText(nextShift.client) : t(lang, 'noUpcomingShift')}
              </span>
            </div>
            {nextShift && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <CompanyBadge company={nextShift.company} />
                <a
                  href={buildGoogleMapsDirectionsUrl(nextShift.location)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--secondary btn--sm"
                  title={nextShift.location}
                >
                  <MapPin size={14} aria-hidden="true" /> {t(lang, 'openMaps')}{' '}
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
            )}
          </div>

          {nextShift ? (
            <div className="mm-shift-details">
              {nextParsed?.warningNote && (
                <div
                  className="mm-detail-box mm-detail-box--wide"
                  style={{
                    borderColor: '#b8553a',
                    background: 'rgba(252, 106, 34, 0.1)',
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    gap: 10,
                  }}
                >
                  <AlertTriangle size={18} color="#b8553a" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                  <div>
                    <strong style={{ display: 'block', fontSize: 12, color: '#9c2b23', textTransform: 'uppercase' }}>
                      {lang === 'de' ? 'Wichtige Notiz / Warnung vom Büro' : 'Important Notice / Warning from Office'}
                    </strong>
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-strong)' }}>
                      {nextParsed.warningNote}
                    </span>
                  </div>
                </div>
              )}

              <div className="mm-detail-box">
                <span className="mm-detail-label">
                  <CalendarDays size={13} aria-hidden="true" /> {t(lang, 'date')}
                </span>
                <span className="mm-detail-value mm-detail-value--prominent">
                  {formatShortDate(nextShift.date, lang)}
                </span>
              </div>

              <div className="mm-detail-box">
                <span className="mm-detail-label">
                  <Clock size={13} aria-hidden="true" /> {t(lang, 'time')}
                </span>
                <span className="mm-detail-value mm-detail-value--prominent">
                  {nextShift.startTime}–{nextShift.endTimeApprox} Uhr
                  {isNextDayTime(nextShift.startTime, nextShift.endTimeApprox) && (
                    <span className="badge badge--warning" style={{ marginLeft: 8, verticalAlign: 'middle' }}>
                      {lang === 'de' ? '+1 Tag' : '+1 day'}
                    </span>
                  )}
                </span>
              </div>

              <div className="mm-detail-box mm-detail-box--wide">
                <span className="mm-detail-label">
                  <MapPin size={13} aria-hidden="true" /> {t(lang, 'location')}
                </span>
                <span className="mm-detail-value">{renderMmText(nextShift.location)}</span>
              </div>

              {/* Real interactive Google Map for the exact shift venue */}
              <div className="mm-detail-box--wide">
                <LocationMapEmbed location={nextShift.location} lang={lang} />
              </div>

              <div className="mm-detail-box">
                <span className="mm-detail-label">
                  <Building2 size={13} aria-hidden="true" /> {t(lang, 'client')}
                </span>
                <span className="mm-detail-value">{renderMmText(nextShift.client)}</span>
              </div>

              <div className="mm-detail-box">
                <span className="mm-detail-label">
                  <Briefcase size={13} aria-hidden="true" /> {t(lang, 'department')}
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <span className="mm-dept-pill">{localizeDepartment(nextShift.department, lang)}</span>
                  {nextParsed?.specialTask && (
                    <span className="badge badge--accent">{nextParsed.specialTask}</span>
                  )}
                </div>
              </div>

              {(nextShift.contactPerson || nextShift.contactPhone || nextShift.contactEmail) && (
                <div className="mm-detail-box">
                  <span className="mm-detail-label">
                    <UserCheck size={13} aria-hidden="true" /> {t(lang, 'contactPerson')}
                  </span>
                  {nextShift.contactPerson && <span className="mm-detail-value">{nextShift.contactPerson}</span>}
                  {nextShift.contactPhone && (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Phone size={11} aria-hidden="true" /> {nextShift.contactPhone}
                    </span>
                  )}
                  {nextShift.contactEmail && (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Mail size={11} aria-hidden="true" /> {nextShift.contactEmail}
                    </span>
                  )}
                </div>
              )}

              <div className="mm-detail-box">
                <span className="mm-detail-label">
                  <Shirt size={13} aria-hidden="true" /> {t(lang, 'dressCode')}
                </span>
                <span className="mm-detail-value" style={{ fontSize: 13.5, fontWeight: 500 }}>
                  {renderMmText(nextShift.dressCode)}
                </span>
              </div>

              {nextParsed?.cleanNotes && (
                <div className="mm-detail-box mm-detail-box--wide">
                  <span className="mm-detail-label">{t(lang, 'notesLabel')}</span>
                  <span style={{ fontSize: 13.5, color: 'var(--text-body)' }}>{renderMmText(nextParsed.cleanNotes)}</span>
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
              {t(lang, 'noUpcomingShift')}
            </div>
          )}
        </section>

        {/* Right Panel: Upcoming Shifts (with PDF Download) & Team Notices */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          <section className="card">
            <div className="ui-card-head">
              <div>
                <h2 className="ui-section-title">{t(lang, 'upcomingShifts')}</h2>
                <span className="ui-caption">{renderMmText('M&M Unternehmensgruppe')}</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn--orange btn--sm"
                  disabled={myShifts.length === 0}
                  onClick={() => handleDownloadSchedule()}
                >
                  <Download size={13} aria-hidden="true" />{' '}
                  {lang === 'de' ? 'Dienst herunterladen' : 'Download PDF'}
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => onNavigate('calendar')}
                >
                  {t(lang, 'calendar')}
                </button>
              </div>
            </div>
            <div className="mm-list-pad">
              {myShifts.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>{t(lang, 'noUpcomingShift')}</p>
              ) : (
                myShifts.map((s) => {
                  const parsed = extractShiftTaskAndWarning(s);
                  return (
                    <div key={s.id} className="mm-mini-row">
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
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
                        <strong style={{ color: 'var(--text-strong)', fontSize: 14 }}>{renderMmText(s.client)}</strong>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {formatShortDate(s.date, lang)} · {s.startTime}–{s.endTimeApprox} Uhr
                          {isNextDayTime(s.startTime, s.endTimeApprox)
                            ? ` (${lang === 'de' ? '+1 Tag' : '+1 day'})`
                            : ''}
                        </span>
                        <span style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <MapPin size={11} aria-hidden="true" style={{ flexShrink: 0 }} />
                          <span>{renderMmText(s.location)}</span>
                        </span>
                        {parsed.warningNote && (
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#9c2b23' }}>
                            ⚠️ {parsed.warningNote}
                          </span>
                        )}
                      </div>
                      <a
                        href={buildGoogleMapsSearchUrl(s.location)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn--secondary btn--sm"
                        title={`${lang === 'de' ? 'Standort in Google Maps öffnen' : 'Open location in Google Maps'}: ${s.location}`}
                        aria-label={`${lang === 'de' ? 'Standort öffnen' : 'Open location'}: ${s.location}`}
                      >
                        <MapPin size={14} aria-hidden="true" />
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    </div>
                  );
                })
              )}
            </div>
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
