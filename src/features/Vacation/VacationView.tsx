import { useState } from 'react';
import { CalendarDays, CheckCircle2, Clock, Palmtree, Plus, XCircle } from 'lucide-react';
import { formatShortDate, type AppLanguage } from '@mm/shared';
import { fullName, type StaffUser, type VacationRequest } from '../../types/mmTypes';
import { t } from '../../lib/i18n';
import PageHero from '../Layout/PageHero';

interface VacationViewProps {
  me: StaffUser;
  lang: AppLanguage;
  vacations: VacationRequest[];
  onRequestVacation: (req: Omit<VacationRequest, 'id' | 'status' | 'createdAt'>) => void;
}

export default function VacationView({ me, lang, vacations, onRequestVacation }: VacationViewProps) {
  const [startDate, setStartDate] = useState('2027-01-20');
  const [endDate, setEndDate] = useState('2027-01-24');
  const [reason, setReason] = useState('');

  const myVacations = vacations
    .filter((v) => v.userId === me.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const calcDays = () => {
    const s = new Date(startDate).getTime();
    const e = new Date(endDate).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
    return Math.floor((e - s) / (24 * 60 * 60 * 1000)) + 1;
  };

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    onRequestVacation({
      userId: me.id,
      staffName: fullName(me),
      startDate,
      endDate,
      days: calcDays(),
      reason: reason.trim() || (lang === 'de' ? 'Urlaub' : 'Annual leave'),
    });
    setReason('');
  };

  const statusBadge = (status: VacationRequest['status']) => {
    if (status === 'approved') {
      return (
        <span className="badge badge--success">
          <CheckCircle2 size={12} /> {t(lang, 'statusApproved')}
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="badge badge--danger">
          <XCircle size={12} /> {t(lang, 'statusRejected')}
        </span>
      );
    }
    return (
      <span className="badge badge--warning">
        <Clock size={12} /> {t(lang, 'statusPending')}
      </span>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      <PageHero
        eyebrow="M&M Team"
        title={t(lang, 'vacation')}
        context={
          <span>
            {lang === 'de'
              ? 'Trag deinen gewünschten Urlaub direkt hier ein und sieh sofort, sobald er freigegeben ist.'
              : 'Request your vacation days right here and see updates as soon as they are approved.'}
          </span>
        }
        stats={[
          { label: t(lang, 'statusPending'), value: myVacations.filter((v) => v.status === 'pending').length },
          { label: t(lang, 'statusApproved'), value: myVacations.filter((v) => v.status === 'approved').length },
          { label: t(lang, 'statusRejected'), value: myVacations.filter((v) => v.status === 'rejected').length },
        ]}
      />

      <div className="mm-dash-row">
        <section className="card">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">{t(lang, 'requestVacation')}</h2>
              <span className="ui-caption">
                <Palmtree size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                {calcDays()} {lang === 'de' ? 'Tage ausgewählt' : 'days selected'}
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmit} style={{ padding: 'var(--space-6)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 16 }}>
            <div className="mm-auth-field">
              <label>{t(lang, 'fromDate')}</label>
              <input className="ui-input" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="mm-auth-field">
              <label>{t(lang, 'toDate')}</label>
              <input className="ui-input" type="date" required min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
              <label>{t(lang, 'reason')}</label>
              <input className="ui-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={lang === 'de' ? 'Kurze Notiz fürs Büro (optional)…' : 'Optional note for the office…'} />
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn--primary">
                <Plus size={16} aria-hidden="true" /> {t(lang, 'requestVacation')}
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">{lang === 'de' ? 'Deine Anfragen' : 'Your Requests'}</h2>
              <span className="ui-caption">{lang === 'de' ? 'Aktueller Stand' : 'Current status'}</span>
            </div>
          </div>
          <div className="mm-list-pad">
            {myVacations.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                {lang === 'de' ? 'Du hast aktuell noch keinen Urlaub eingetragen.' : 'You have not submitted any vacation requests yet.'}
              </p>
            ) : (
              myVacations.map((v) => (
                <div key={v.id} className="mm-mini-row">
                  <div>
                    <strong style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-strong)' }}>
                      <CalendarDays size={14} aria-hidden="true" />
                      {formatShortDate(v.startDate, lang)} – {formatShortDate(v.endDate, lang)}
                    </strong>
                    <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                      {v.days} {lang === 'de' ? 'Tage' : 'days'} · {v.reason}
                    </span>
                  </div>
                  {statusBadge(v.status)}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
