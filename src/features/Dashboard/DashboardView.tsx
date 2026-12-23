import {
  ArrowRight,
  Bell,
  Briefcase,
  Building2,
  CalendarCheck2,
  CalendarDays,
  Clock,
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
  HoursEntry,
  MandatoryNotice,
  ShiftItem,
  StaffUser,
  VacationRequest,
} from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import { localizeDepartment, t } from '../../lib/i18n';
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
  onNavigate: (view: View) => void;
}

export default function DashboardView({
  me,
  lang,
  shifts,
  hours,
  vacations,
  notices,
  onNavigate,
}: DashboardViewProps) {
  const myShifts = shifts
    .filter((s) => me.role === 'admin' || s.assignedStaffIds.includes(me.id))
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));

  const nextShift = myShifts[0] ?? null;

  const myHours = hours.filter((h) => h.userId === me.id);
  const totalMinutes = myHours.reduce(
    (sum, h) => sum + calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes),
    0
  );

  const myPendingVacations = vacations.filter((v) => v.userId === me.id && v.status === 'pending').length;
  const unreadNotices = notices.filter((n) => !n.acknowledgedByIds.includes(me.id)).length;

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
              </div>
              <div className="mm-hero-shift-schedule">
                <span className="mm-hero-shift-date">
                  <CalendarDays size={15} aria-hidden="true" />
                  {formatShortDate(nextShift.date, lang)}
                </span>
                <span className="mm-hero-shift-time">
                  <Clock size={15} aria-hidden="true" />
                  {t(lang, 'fromToApprox', { start: nextShift.startTime, end: nextShift.endTimeApprox })}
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
            <button type="button" className="btn btn--orange btn--lg" onClick={() => onNavigate('hours')}>
              {t(lang, 'sendHours')} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </>
        }
      />

      {/* Quick Action KPI Tiles — selective single-color accent on Hours (orange) & Calendar (green), others clean */}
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
                  href={nextShift.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--secondary btn--sm"
                >
                  <MapPin size={14} aria-hidden="true" /> {t(lang, 'openMaps')} <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
            )}
          </div>

          {nextShift ? (
            <div className="mm-shift-details">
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
                  {t(lang, 'fromToApprox', { start: nextShift.startTime, end: nextShift.endTimeApprox })}
                </span>
              </div>

              <div className="mm-detail-box mm-detail-box--wide">
                <span className="mm-detail-label">
                  <MapPin size={13} aria-hidden="true" /> {t(lang, 'location')}
                </span>
                <span className="mm-detail-value">{renderMmText(nextShift.location)}</span>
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
                <div>
                  <span className="mm-dept-pill">{localizeDepartment(nextShift.department, lang)}</span>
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

              {nextShift.notes && (
                <div className="mm-detail-box mm-detail-box--wide">
                  <span className="mm-detail-label">{t(lang, 'notesLabel')}</span>
                  <span style={{ fontSize: 13.5, color: 'var(--text-body)' }}>{renderMmText(nextShift.notes)}</span>
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
              {t(lang, 'noUpcomingShift')}
            </div>
          )}
        </section>

        {/* Right Panel: Upcoming Shifts & Team Notices */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          <section className="card">
            <div className="ui-card-head">
              <div>
                <h2 className="ui-section-title">{t(lang, 'upcomingShifts')}</h2>
                <span className="ui-caption">{renderMmText('M&M Unternehmensgruppe')}</span>
              </div>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onNavigate('calendar')}
              >
                {t(lang, 'calendar')}
              </button>
            </div>
            <div className="mm-list-pad">
              {myShifts.map((s) => (
                <div key={s.id} className="mm-mini-row">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <CompanyBadge company={s.company} short />
                      <span className="mm-dept-pill">{localizeDepartment(s.department, lang)}</span>
                    </div>
                    <strong style={{ color: 'var(--text-strong)', fontSize: 14 }}>{renderMmText(s.client)}</strong>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {formatShortDate(s.date, lang)} · {s.startTime}–{s.endTimeApprox}
                    </span>
                  </div>
                </div>
              ))}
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
                    <span className={`badge ${n.type === 'shift_change' ? 'badge--accent' : 'badge--neutral'}`}>
                      {n.type === 'shift_change' ? t(lang, 'shiftChangeTag') : 'Info'}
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
