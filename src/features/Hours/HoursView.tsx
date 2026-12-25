import { useId, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Mail, Plus, Send } from 'lucide-react';
import {
  calculateNetMinutes,
  formatShortDate,
  formatWorkedHours,
  minutesToDecimalHours,
  type AppLanguage,
} from '@mm/shared';
import {
  MM_COMPANIES,
  MM_COMPANY_LIST,
  fullName,
  resolveMmCompanyId,
  type CompanySettings,
  type HoursEntry,
  type ShiftItem,
  type StaffUser,
} from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import TimePicker24, { isNextDayTime } from '../../components/TimePicker24';
import { localizeDepartment, t } from '../../lib/i18n';
import PageHero from '../Layout/PageHero';
import './HoursView.css';

interface HoursViewProps {
  me: StaffUser;
  lang: AppLanguage;
  hours: HoursEntry[];
  shifts: ShiftItem[];
  settings: CompanySettings;
  onAddHours: (entry: Omit<HoursEntry, 'id' | 'sentToCompany'>) => void;
  onSendHours: (userId: string) => void;
}

interface CompanySuggestion {
  label: string;
  color?: string;
}

export default function HoursView({
  me,
  lang,
  hours,
  shifts,
  settings,
  onAddHours,
  onSendHours,
}: HoursViewProps) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [companyInput, setCompanyInput] = useState('');
  const [companyFocused, setCompanyFocused] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0);
  const [startTime, setStartTime] = useState('14:30');
  const [breakMinutes, setBreakMinutes] = useState(30);
  const [endTime, setEndTime] = useState('23:00');
  const [department, setDepartment] = useState(me.departments[0] || settings.departments[0] || 'Service');
  const [location, setLocation] = useState('Marktstraße 5, 2331 Vösendorf');
  const [notes, setNotes] = useState('');
  const [sentToast, setSentToast] = useState(false);
  const suggestionListId = useId();

  // Build unique suggestion pool: official M&M companies + previously entered companies + shift clients
  const allCompanySuggestions = useMemo<CompanySuggestion[]>(() => {
    const seen = new Set<string>();
    const list: CompanySuggestion[] = [];

    const add = (label: string, color?: string) => {
      const trimmed = label.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push({ label: trimmed, color });
    };

    for (const c of MM_COMPANY_LIST) {
      add(c.name, c.color);
    }
    for (const h of hours) {
      if (h.companyName) add(h.companyName);
    }
    for (const s of shifts) {
      if (s.client) add(s.client);
    }

    return list;
  }, [hours, shifts]);

  const filteredSuggestions = useMemo(() => {
    const q = companyInput.trim().toLowerCase();
    if (!q) return [];
    return allCompanySuggestions.filter(
      (item) => item.label.toLowerCase().includes(q) && item.label.toLowerCase() !== q
    );
  }, [allCompanySuggestions, companyInput]);

  const showSuggestions = companyFocused && filteredSuggestions.length > 0;

  const myHours = hours
    .filter((h) => h.userId === me.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  const totalMinutes = myHours.reduce(
    (sum, h) => sum + calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes),
    0
  );
  const unsentCount = myHours.filter((h) => !h.sentToCompany).length;
  const previewMinutes = calculateNetMinutes(startTime, endTime, breakMinutes);

  const pickSuggestion = (label: string) => {
    setCompanyInput(label);
    setCompanyFocused(false);
    setActiveSuggestionIdx(0);
  };

  const handleCompanyKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggestionIdx((i) => (i + 1) % filteredSuggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestionIdx((i) => (i - 1 + filteredSuggestions.length) % filteredSuggestions.length);
    } else if (e.key === 'Enter') {
      const hit = filteredSuggestions[activeSuggestionIdx];
      if (hit) {
        e.preventDefault();
        pickSuggestion(hit.label);
      }
    } else if (e.key === 'Escape') {
      setCompanyFocused(false);
    }
  };

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedCompany = companyInput.trim();
    if (!trimmedCompany) return;
    const matchedCompanyId = resolveMmCompanyId(trimmedCompany);

    onAddHours({
      company: matchedCompanyId,
      companyName: matchedCompanyId ? MM_COMPANIES[matchedCompanyId].name : trimmedCompany,
      userId: me.id,
      staffName: fullName(me),
      department,
      date,
      startTime,
      breakMinutes,
      endTime,
      location,
      notes,
    });
    setCompanyInput('');
    setNotes('');
  };

  const handleSendAll = () => {
    onSendHours(me.id);
    setSentToast(true);
    window.setTimeout(() => setSentToast(false), 3500);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      <PageHero
        eyebrow={t(lang, 'hoursThisMonth')}
        title={t(lang, 'hours')}
        context={
          <span>
            {t(lang, 'autoSendInfo')} <strong>{settings.hoursReportEmail}</strong>
          </span>
        }
        stats={[
          { label: t(lang, 'hoursThisMonth'), value: formatWorkedHours(totalMinutes) },
          { label: lang === 'de' ? 'Dezimalstunden' : 'Decimal Hours', value: `${minutesToDecimalHours(totalMinutes)} h` },
          { label: lang === 'de' ? 'Einträge' : 'Entries', value: myHours.length },
          { label: lang === 'de' ? 'Offen zum Versand' : 'Ready to Send', value: unsentCount },
        ]}
        actions={
          <button
            type="button"
            className="btn btn--orange btn--lg"
            disabled={unsentCount === 0}
            onClick={handleSendAll}
          >
            <Send size={16} aria-hidden="true" /> {t(lang, 'sendHours')} ({unsentCount})
          </button>
        }
      />

      {sentToast && (
        <div className="ui-alert ui-alert--success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>
            {lang === 'de'
              ? `Deine Stunden wurden an ${settings.hoursReportEmail} geschickt.`
              : `Your hours report was sent to ${settings.hoursReportEmail}.`}
          </span>
        </div>
      )}

      <div className="mm-dash-row">
        {/* Entry Form */}
        <section className="card">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">{t(lang, 'addHoursTitle')}</h2>
              <span className="ui-caption">
                {lang === 'de' ? 'Automatische Zeitsumme inkl. Nachtschicht' : 'Automatic net time incl. overnight shifts'}
              </span>
            </div>
            <span className="badge badge--ink">
              <Clock size={13} aria-hidden="true" />
              {formatWorkedHours(previewMinutes)} ({minutesToDecimalHours(previewMinutes)} h)
            </span>
          </div>

          <form onSubmit={handleSubmit} className="mm-form-grid-hours">
            <div className="mm-auth-field mm-company-combo">
              <label htmlFor="mm-hours-company">{t(lang, 'company')}</label>
              <input
                id="mm-hours-company"
                className="ui-input"
                type="text"
                role="combobox"
                required
                autoComplete="off"
                aria-expanded={showSuggestions}
                aria-controls={suggestionListId}
                aria-autocomplete="list"
                value={companyInput}
                placeholder={lang === 'de' ? 'Firma eintippen…' : 'Type company name…'}
                onChange={(e) => {
                  setCompanyInput(e.target.value);
                  setCompanyFocused(true);
                  setActiveSuggestionIdx(0);
                }}
                onFocus={() => setCompanyFocused(true)}
                onBlur={() => window.setTimeout(() => setCompanyFocused(false), 120)}
                onKeyDown={handleCompanyKeyDown}
              />
              {showSuggestions && (
                <ul id={suggestionListId} className="mm-company-suggestions" role="listbox">
                  {filteredSuggestions.map((item, idx) => (
                    <li
                      key={item.label}
                      role="option"
                      aria-selected={idx === activeSuggestionIdx}
                      className={`mm-company-suggestion ${idx === activeSuggestionIdx ? 'is-active' : ''}`}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        pickSuggestion(item.label);
                      }}
                    >
                      <span className="mm-company-suggestion-main">
                        {item.color && (
                          <span
                            className="mm-company-suggestion-dot"
                            style={{ background: item.color }}
                            aria-hidden="true"
                          />
                        )}
                        <span>{renderMmText(item.label)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="mm-auth-field">
              <label>{t(lang, 'date')}</label>
              <input className="ui-input" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="mm-auth-field">
              <label>{t(lang, 'startLabel')}</label>
              <TimePicker24 value={startTime} onChange={setStartTime} lang={lang} ariaLabel={t(lang, 'startLabel')} />
            </div>
            <div className="mm-auth-field">
              <label>{t(lang, 'breakLabel')}</label>
              <input className="ui-input" type="number" min={0} max={240} value={breakMinutes} onChange={(e) => setBreakMinutes(Number(e.target.value))} />
            </div>
            <div className="mm-auth-field">
              <label>{t(lang, 'endLabel')}</label>
              <TimePicker24
                value={endTime}
                onChange={setEndTime}
                compareStartTime={startTime}
                lang={lang}
                ariaLabel={t(lang, 'endLabel')}
              />
            </div>
            <div className="mm-auth-field">
              <label>{t(lang, 'department')}</label>
              <select className="ui-select" style={{ width: '100%' }} value={department} onChange={(e) => setDepartment(e.target.value)}>
                {settings.departments.map((d) => (
                  <option key={d} value={d}>{localizeDepartment(d, lang)}</option>
                ))}
              </select>
            </div>
            <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
              <label>{t(lang, 'location')}</label>
              <input className="ui-input" value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
            <div className="mm-auth-field" style={{ gridColumn: '1 / -1' }}>
              <label>{t(lang, 'notesLabel')}</label>
              <input className="ui-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={lang === 'de' ? 'z.B. DON Catering, Tagesbetrieb, Aufbau…' : 'e.g. DON Catering, setup…'} />
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn--orange">
                <Plus size={16} aria-hidden="true" /> {t(lang, 'saveEntry')}
              </button>
            </div>
          </form>
        </section>

        {/* Automatic Month-End Mail Info */}
        <section className="card card--accent-orange">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">{lang === 'de' ? 'Versand ans Büro' : 'Office Email Delivery'}</h2>
              <span className="ui-caption">{renderMmText('M&M Abrechnung')}</span>
            </div>
          </div>
          <div style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="mm-detail-box">
              <span className="mm-detail-label"><Mail size={13} aria-hidden="true" /> {lang === 'de' ? 'Empfänger' : 'Recipient'}</span>
              <span className="mm-detail-value">{settings.hoursReportEmail}</span>
            </div>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-body)', lineHeight: 1.6 }}>
              {lang === 'de'
                ? 'Klick auf „Stunden schicken“, um deine aktuellen Einträge direkt ans Büro zu senden. Am Monatsende gehen offene Stunden zusätzlich automatisch raus.'
                : 'Click "Send Hours" to submit your current entries directly to the office. Any remaining entries are also sent automatically at month-end.'}
            </p>
            <button type="button" className="btn btn--orange btn--block" disabled={unsentCount === 0} onClick={handleSendAll}>
              <Send size={15} aria-hidden="true" /> {t(lang, 'sendHours')}
            </button>
          </div>
        </section>
      </div>

      {/* Running Overview Table */}
      <section className="card">
        <div className="ui-card-head">
          <div>
            <h2 className="ui-section-title">{t(lang, 'hoursThisMonth')}</h2>
            <span className="ui-caption">{myHours.length} {lang === 'de' ? 'Einträge' : 'entries'}</span>
          </div>
        </div>
        <div style={{ padding: 'var(--space-5) var(--space-6)', overflowX: 'auto' }}>
          <table className="ui-table ui-table--stack">
            <thead>
              <tr>
                <th>{t(lang, 'date')}</th>
                <th>{t(lang, 'company')}</th>
                <th>{t(lang, 'time')}</th>
                <th>{t(lang, 'breakLabel')}</th>
                <th>{lang === 'de' ? 'Netto' : 'Net'}</th>
                <th>{t(lang, 'department')}</th>
                <th>{t(lang, 'location')}</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {myHours.map((h) => {
                const net = calculateNetMinutes(h.startTime, h.endTime, h.breakMinutes);
                return (
                  <tr key={h.id}>
                    <td data-label={t(lang, 'date')}><strong>{formatShortDate(h.date, lang)}</strong></td>
                    <td data-label={t(lang, 'company')}>
                      {h.company ? (
                        <CompanyBadge company={h.company} short />
                      ) : (
                        <span className="badge badge--neutral">{renderMmText(h.companyName || '—')}</span>
                      )}
                    </td>
                    <td data-label={t(lang, 'time')}>
                      {h.startTime} – {h.endTime} Uhr
                      {isNextDayTime(h.startTime, h.endTime) && (
                        <span className="mm-tp-nextday" style={{ marginLeft: 6 }}>
                          {lang === 'de' ? '+1 Tag' : '+1 day'}
                        </span>
                      )}
                    </td>
                    <td data-label={t(lang, 'breakLabel')}>{h.breakMinutes} min</td>
                    <td data-label="Netto"><strong>{formatWorkedHours(net)}</strong></td>
                    <td data-label={t(lang, 'department')}><span className="mm-dept-pill">{localizeDepartment(h.department, lang)}</span></td>
                    <td data-label={t(lang, 'location')}>{renderMmText(h.location)}</td>
                    <td data-label="Status">
                      {h.sentToCompany ? (
                        <span className="badge badge--success">
                          {renderMmText(t(lang, 'hoursSentBadge'))}
                        </span>
                      ) : (
                        <span className="badge badge--neutral">{lang === 'de' ? 'Offen' : 'Draft'}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
