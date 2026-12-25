import { useState } from 'react';
import { AlertTriangle, Bell, CheckCircle2, MessageSquarePlus, Send } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import type { MandatoryNotice, StaffUser, WorkerMessage, WorkerMessageCategory } from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import { t } from '../../lib/i18n';
import PageHero from '../Layout/PageHero';

interface NotificationsViewProps {
  me: StaffUser;
  lang: AppLanguage;
  notices: MandatoryNotice[];
  mySentMessages: WorkerMessage[];
  onAcknowledge: (noticeId: string) => void;
  onSendMessageToAdmin: (msg: {
    category: WorkerMessageCategory;
    subject: string;
    body: string;
  }) => void;
}

export default function NotificationsView({
  me,
  lang,
  notices,
  mySentMessages,
  onAcknowledge,
  onSendMessageToAdmin,
}: NotificationsViewProps) {
  const [category, setCategory] = useState<WorkerMessageCategory>('note');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sentToast, setSentToast] = useState(false);

  const unreadCount = notices.filter((n) => !n.acknowledgedByIds.includes(me.id)).length;

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!body.trim()) return;
    onSendMessageToAdmin({
      category,
      subject: subject.trim(),
      body: body.trim(),
    });
    setSubject('');
    setBody('');
    setSentToast(true);
    window.setTimeout(() => setSentToast(false), 3000);
  };

  const categoryLabel = (cat: WorkerMessageCategory) => {
    switch (cat) {
      case 'late_or_sick':
        return lang === 'de' ? 'Verspätung / Krankmeldung' : 'Running Late / Sick';
      case 'shift_question':
        return lang === 'de' ? 'Frage zum Dienst' : 'Shift Question';
      case 'reminder':
        return lang === 'de' ? 'Erinnerung' : 'Reminder';
      default:
        return lang === 'de' ? 'Allgemeine Notiz' : 'General Note';
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      <PageHero
        eyebrow="M&M Team-Infos"
        title={t(lang, 'notifications')}
        context={
          <span>
            {lang === 'de'
              ? 'Alle Infos aus dem Büro — und direkter Draht für deine Notizen an die Leitung.'
              : 'All updates from the office — plus direct notes to the Administration.'}
          </span>
        }
        stats={[
          { label: t(lang, 'notifications'), value: notices.length },
          { label: t(lang, 'unreadNotices'), value: unreadCount },
          { label: lang === 'de' ? 'Meine Notizen' : 'My Sent Notes', value: mySentMessages.length },
        ]}
      />

      {sentToast && (
        <div className="ui-alert ui-alert--success" role="status">
          <CheckCircle2 size={17} />
          <span>
            {lang === 'de'
              ? 'Deine Notiz wurde direkt an die Administration gesendet.'
              : 'Your note was sent directly to the Administration.'}
          </span>
        </div>
      )}

      {/* Worker -> Admin Note Composer */}
      <section className="card">
        <div className="ui-card-head">
          <div>
            <h2 className="ui-section-title">
              {lang === 'de' ? 'Notiz an die Administration senden' : 'Send a Note to Administration'}
            </h2>
            <span className="ui-caption">
              {lang === 'de'
                ? 'z.B. Verspätung, Krankmeldung, Frage zum Dienst oder kurzer Hinweis ans Büro'
                : 'e.g. running late, sick note, shift question, or a quick note to the office'}
            </span>
          </div>
          <MessageSquarePlus size={18} aria-hidden="true" />
        </div>

        <form
          onSubmit={handleSubmit}
          style={{ padding: 'var(--space-5) var(--space-6)', display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Kategorie' : 'Category'}</label>
              <select
                className="ui-select"
                style={{ width: '100%' }}
                value={category}
                onChange={(e) => setCategory(e.target.value as WorkerMessageCategory)}
              >
                <option value="note">{categoryLabel('note')}</option>
                <option value="late_or_sick">{categoryLabel('late_or_sick')}</option>
                <option value="shift_question">{categoryLabel('shift_question')}</option>
                <option value="reminder">{categoryLabel('reminder')}</option>
              </select>
            </div>
            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Betreff (optional)' : 'Subject (optional)'}</label>
              <input
                className="ui-input"
                placeholder={lang === 'de' ? 'z.B. Dienst am Samstag' : 'e.g. Saturday shift'}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
          </div>

          <textarea
            className="ui-input"
            rows={3}
            required
            style={{ height: 'auto', padding: '10px 14px' }}
            placeholder={lang === 'de' ? 'Schreib deine Notiz ans Büro…' : 'Write your note to the office…'}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn--primary">
              <Send size={15} /> {lang === 'de' ? 'Notiz absenden' : 'Send Note'}
            </button>
          </div>
        </form>

        {mySentMessages.length > 0 && (
          <div className="mm-list-pad" style={{ borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ fontSize: 12.5, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {lang === 'de' ? 'Deine gesendeten Notizen' : 'Your Sent Notes'}
            </strong>
            {mySentMessages.map((m) => (
              <div key={m.id} className="mm-mini-row" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ flex: '1 1 240px' }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 3 }}>
                    <span className="badge badge--neutral">{categoryLabel(m.category)}</span>
                    {m.subject && <strong style={{ fontSize: 13 }}>{m.subject}</strong>}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-body)' }}>{m.body}</div>
                </div>
                <span className={`badge ${m.readByAdmin ? 'badge--success' : 'badge--neutral'}`}>
                  {m.readByAdmin
                    ? lang === 'de'
                      ? 'Vom Büro gelesen ✓'
                      : 'Read by office ✓'
                    : lang === 'de'
                      ? 'Gesendet'
                      : 'Sent'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Incoming Notices from Admin */}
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
