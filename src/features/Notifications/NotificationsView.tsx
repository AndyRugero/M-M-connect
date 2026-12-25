import { AlertTriangle, Bell, CheckCircle2 } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import type { MandatoryNotice, StaffUser } from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import { t } from '../../lib/i18n';
import PageHero from '../Layout/PageHero';

interface NotificationsViewProps {
  me: StaffUser;
  lang: AppLanguage;
  notices: MandatoryNotice[];
  onAcknowledge: (noticeId: string) => void;
}

export default function NotificationsView({ me, lang, notices, onAcknowledge }: NotificationsViewProps) {
  const unreadCount = notices.filter((n) => !n.acknowledgedByIds.includes(me.id)).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      <PageHero
        eyebrow="M&M Team-Infos"
        title={t(lang, 'notifications')}
        context={
          <span>
            {lang === 'de'
              ? 'Alle Dienstplan-Updates und wichtigen Infos aus der Gruppe übersichtlich gesammelt.'
              : 'All schedule updates and important news across the group in one place.'}
          </span>
        }
        stats={[
          { label: t(lang, 'notifications'), value: notices.length },
          { label: t(lang, 'unreadNotices'), value: unreadCount },
        ]}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {notices.map((n) => {
          const acked = n.acknowledgedByIds.includes(me.id);
          const highlight = !acked || n.mandatoryPopup;
          const isWarn = n.type === 'warning';
          const typeLabel =
            n.type === 'warning'
              ? t(lang, 'warningTag')
              : n.type === 'reminder'
                ? t(lang, 'reminderTag')
                : n.type === 'shift_change'
                  ? t(lang, 'shiftChangeTag')
                  : t(lang, 'announcementTag');
          const audienceTag =
            n.targetScope === 'staff'
              ? lang === 'de'
                ? 'Persönlich'
                : 'Personal'
              : n.targetScope === 'department' && n.targetDepartments?.length
                ? `Team: ${n.targetDepartments.join(', ')}`
                : null;
          return (
            <article key={n.id} className={`card ${highlight ? 'card--notice-brand' : ''}`}>
              <div className="ui-card-head">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0, flex: '1 1 220px' }}>
                  {n.type === 'shift_change' || isWarn ? (
                    <AlertTriangle size={18} style={{ marginTop: 2, flexShrink: 0, color: isWarn ? '#fc6a22' : undefined }} />
                  ) : (
                    <Bell size={18} style={{ marginTop: 2, flexShrink: 0 }} />
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      {n.company && <CompanyBadge company={n.company} short />}
                      <span
                        className={`badge ${isWarn ? 'badge--danger' : 'badge--neutral'}`}
                        style={
                          highlight && !isWarn
                            ? {
                                background: 'rgba(255,255,255,0.14)',
                                borderColor: 'rgba(255,255,255,0.22)',
                                color: '#ffffff',
                              }
                            : undefined
                        }
                      >
                        {typeLabel}
                      </span>
                      {audienceTag && (
                        <span
                          className="badge badge--neutral"
                          style={
                            highlight
                              ? {
                                  background: 'rgba(255,255,255,0.12)',
                                  borderColor: 'rgba(255,255,255,0.2)',
                                  color: '#ffffff',
                                }
                              : undefined
                          }
                        >
                          {audienceTag}
                        </span>
                      )}
                    </div>
                    <h3 className="ui-section-title" style={{ overflowWrap: 'anywhere' }}>{renderMmText(n.title)}</h3>
                    <span className="ui-caption">{renderMmText(n.createdBy)}</span>
                  </div>
                </div>
                {acked ? (
                  <span className="badge badge--success">
                    <CheckCircle2 size={13} /> {lang === 'de' ? 'Bestätigt' : 'Confirmed'}
                  </span>
                ) : (
                  <button type="button" className="btn btn--orange btn--sm" onClick={() => onAcknowledge(n.id)}>
                    {t(lang, 'confirmRead')}
                  </button>
                )}
              </div>
              <div
                style={{
                  padding: 'var(--space-4) var(--space-5)',
                  color: highlight ? 'rgba(255,255,255,0.92)' : 'var(--text-body)',
                  lineHeight: 1.6,
                  overflowWrap: 'anywhere',
                }}
              >
                {renderMmText(n.body)}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
