import { useEffect, useState } from 'react';
import { Globe, Lock, LogOut, Moon, Plus, Save, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { MM_COMPANY_LIST, fullName, type CompanySettings, type StaffUser } from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
import TimePicker24 from '../../components/TimePicker24';
import { t } from '../../lib/i18n';
import PageHero from '../Layout/PageHero';

interface SettingsViewProps {
  me: StaffUser;
  lang: AppLanguage;
  onToggleLang: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  settings: CompanySettings;
  onSaveSettings: (next: CompanySettings) => void;
  onLogout: () => void;
}

const WEEKDAYS_DE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function SettingsView({
  me,
  lang,
  onToggleLang,
  theme,
  onToggleTheme,
  settings,
  onSaveSettings,
  onLogout,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<CompanySettings>(settings);
  const [newDept, setNewDept] = useState('');
  const [newDress, setNewDress] = useState('');
  const [saved, setSaved] = useState(false);

  const isAdmin = me.role === 'admin';

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSaveSettings(draft);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      <PageHero
        eyebrow="M&M Connect"
        title={t(lang, 'settings')}
        context={
          <span>
            {isAdmin
              ? lang === 'de'
                ? 'Sprache, Ansicht, Firmen-Optionen, Systemregeln sowie Konto-Abmeldung verwalten.'
                : 'Manage language, appearance, company options, system rules, and sign-out.'
              : lang === 'de'
                ? 'Sprache, Ansicht und deine dauerhafte Anmeldung verwalten.'
                : 'Manage language, appearance, and your persistent login session.'}
          </span>
        }
      />

      {/* Personal Preferences */}
      <section className="card">
        <div className="ui-card-head">
          <div>
            <h2 className="ui-section-title">{lang === 'de' ? 'Deine Anzeige' : 'Your Preferences'}</h2>
            <span className="ui-caption">Deutsch / English · Hell / Dunkel</span>
          </div>
        </div>
        <div style={{ padding: 'var(--space-6)', display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <button type="button" className="btn btn--secondary" onClick={onToggleLang}>
            <Globe size={16} /> {t(lang, 'languageLabel')}:{' '}
            <strong>{lang === 'de' ? 'Deutsch (Österreich)' : 'English (EN)'}</strong>
          </button>
          <button type="button" className="btn btn--secondary" onClick={onToggleTheme}>
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} {t(lang, 'themeLabel')}:{' '}
            <strong>
              {theme === 'dark'
                ? lang === 'de'
                  ? 'Dunkel'
                  : 'Dark'
                : lang === 'de'
                  ? 'Hell (Standard)'
                  : 'Light (Default)'}
            </strong>
          </button>
        </div>
      </section>

      {/* Admin Company Settings (Admin-Only) */}
      {isAdmin && (
        <section className="card">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">
                {renderMmText(lang === 'de' ? 'M&M Gruppen-Optionen & Systemregeln' : 'M&M Group Options & System Rules')}
              </h2>
              <span className="ui-caption">
                {lang === 'de'
                  ? 'Nur für Admins bearbeitbar · Stunden-E-Mail · Bereiche · Kleidung · Frist & Konten-Sperre'
                  : 'Admin-only · Hours email · Departments · Dress codes · Cutoff & registration lock'}
              </span>
            </div>
            {saved ? (
              <span className="badge badge--success">{lang === 'de' ? 'Gespeichert' : 'Saved'}</span>
            ) : (
              <span className="badge badge--ink">
                <ShieldCheck size={12} aria-hidden="true" /> Admin-Only
              </span>
            )}
          </div>

          <form onSubmit={handleSave} style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
              <div className="mm-auth-field">
                <label>{lang === 'de' ? 'App- / Gruppenname' : 'App / Group Name'}</label>
                <input
                  className="ui-input"
                  value={draft.companyName}
                  onChange={(e) => setDraft({ ...draft, companyName: e.target.value })}
                />
              </div>
              <div className="mm-auth-field">
                <label>{lang === 'de' ? 'E-Mail für Stundenberichte' : 'Hours Report Email'}</label>
                <input
                  className="ui-input"
                  type="email"
                  value={draft.hoursReportEmail}
                  onChange={(e) => setDraft({ ...draft, hoursReportEmail: e.target.value })}
                />
              </div>
              <div className="mm-auth-field">
                <label>{renderMmText('M&M Logo-Pfad')}</label>
                <input
                  className="ui-input"
                  value={draft.logoUrl}
                  onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })}
                />
              </div>
            </div>

            {/* System Governance Toggles & Availability Cutoff */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <label className="mm-detail-box" style={{ cursor: 'pointer', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong style={{ display: 'block', fontSize: 13, color: 'var(--text-strong)' }}>
                    {lang === 'de' ? 'Auto Monats-Versand' : 'Auto Month-End Email'}
                  </strong>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {lang === 'de' ? 'Offene Stunden automatisch mailen' : 'Auto-send open hours at month-end'}
                  </span>
                </div>
                <input
                  className="ui-checkbox"
                  type="checkbox"
                  checked={draft.autoSendMonthlyHours}
                  onChange={(e) => setDraft({ ...draft, autoSendMonthlyHours: e.target.checked })}
                />
              </label>

              <label className="mm-detail-box" style={{ cursor: 'pointer', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong style={{ display: 'block', fontSize: 13, color: 'var(--text-strong)' }}>
                    <Lock size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} aria-hidden="true" />
                    {lang === 'de' ? 'Admin-Only Konten' : 'Admin-Only Accounts'}
                  </strong>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {lang === 'de' ? 'Öffentliche Registrierung sperren' : 'Disable public self-registration'}
                  </span>
                </div>
                <input
                  className="ui-checkbox"
                  type="checkbox"
                  checked={!draft.allowSelfRegistration}
                  onChange={(e) => setDraft({ ...draft, allowSelfRegistration: !e.target.checked })}
                />
              </label>

              <label className="mm-detail-box" style={{ cursor: 'pointer', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong style={{ display: 'block', fontSize: 13, color: 'var(--text-strong)' }}>
                    <Lock size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} aria-hidden="true" />
                    {lang === 'de' ? 'Verfügbarkeit schließen' : 'Close Availability'}
                  </strong>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {lang === 'de'
                      ? 'Nur der Admin sperrt oder öffnet die Eingabe für nächste Woche'
                      : 'Only Admin locks or unlocks next-week availability'}
                  </span>
                </div>
                <input
                  className="ui-checkbox"
                  type="checkbox"
                  checked={Boolean(draft.availabilityLocked)}
                  onChange={(e) => setDraft({ ...draft, availabilityLocked: e.target.checked })}
                />
              </label>

              <div className="mm-detail-box" style={{ gap: 8 }}>
                <strong style={{ fontSize: 13, color: 'var(--text-strong)' }}>
                  {lang === 'de' ? 'Verfügbarkeits-Frist (Wien)' : 'Availability Cutoff (Vienna)'}
                </strong>
                <div style={{ display: 'flex', gap: 8 }}>
                  <select
                    className="ui-select"
                    style={{ flex: 1 }}
                    value={draft.availabilityCutoffDay}
                    onChange={(e) => setDraft({ ...draft, availabilityCutoffDay: Number(e.target.value) })}
                  >
                    {(lang === 'de' ? WEEKDAYS_DE : WEEKDAYS_EN).map((dayLabel, idx) => (
                      <option key={dayLabel} value={idx}>
                        {dayLabel}
                      </option>
                    ))}
                  </select>
                  <div style={{ width: 138 }}>
                    <TimePicker24
                      value={draft.availabilityCutoffTime}
                      onChange={(next) => setDraft({ ...draft, availabilityCutoffTime: next })}
                      lang={lang}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Editable Departments */}
            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Bereiche / Rollen (frei anpassbar)' : 'Departments / Roles (customizable)'}</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {draft.departments.map((d) => (
                  <span key={d} className="mm-dept-pill" style={{ gap: 6 }}>
                    {d}
                    <button
                      type="button"
                      onClick={() =>
                        draft.departments.length > 1 &&
                        setDraft({ ...draft, departments: draft.departments.filter((x) => x !== d) })
                      }
                      style={{
                        border: 'none',
                        background: 'none',
                        cursor: 'pointer',
                        padding: 0,
                        color: 'inherit',
                        display: 'inline-flex',
                      }}
                      aria-label={`Remove ${d}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, maxWidth: 360, marginTop: 6 }}>
                <input
                  className="ui-input"
                  placeholder={lang === 'de' ? 'Neuer Bereich…' : 'New department…'}
                  value={newDept}
                  onChange={(e) => setNewDept(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    const cleaned = newDept.trim();
                    if (!cleaned || draft.departments.includes(cleaned)) return;
                    setDraft({ ...draft, departments: [...draft.departments, cleaned] });
                    setNewDept('');
                  }}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            {/* Editable Dress Code Templates */}
            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Arbeitskleidung-Vorlagen' : 'Dress Code Templates'}</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {draft.dressCodeTemplates.map((dc) => (
                  <div key={dc} className="mm-mini-row">
                    <span style={{ fontSize: 13.5 }}>{renderMmText(dc)}</span>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() =>
                        draft.dressCodeTemplates.length > 1 &&
                        setDraft({ ...draft, dressCodeTemplates: draft.dressCodeTemplates.filter((x) => x !== dc) })
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <input
                  className="ui-input"
                  style={{ flex: 1 }}
                  placeholder={lang === 'de' ? 'Neue Kleidungsvorlage…' : 'New dress code template…'}
                  value={newDress}
                  onChange={(e) => setNewDress(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    const cleaned = newDress.trim();
                    if (!cleaned) return;
                    setDraft({ ...draft, dressCodeTemplates: [...draft.dressCodeTemplates, cleaned] });
                    setNewDress('');
                  }}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn--primary">
                <Save size={15} /> {lang === 'de' ? 'Optionen speichern' : 'Save Options'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Group Companies Overview */}
      <section className="card">
        <div className="ui-card-head">
          <div>
            <h2 className="ui-section-title">
              {renderMmText(lang === 'de' ? 'Firmen in M&M Connect' : 'Companies in M&M Connect')}
            </h2>
            <span className="ui-caption">
              {renderMmText(
                lang === 'de'
                  ? 'M&M Unternehmensgruppe aus Vösendorf · offizielle Firmenlogos & Firmenfarben'
                  : 'M&M Group from Vösendorf · official company logos & brand colors'
              )}
            </span>
          </div>
        </div>
        <div
          style={{
            padding: 'var(--space-6)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 'var(--space-4)',
          }}
        >
          {MM_COMPANY_LIST.map((c) => (
            <div
              key={c.id}
              style={{
                padding: 'var(--space-5)',
                background: '#ffffff',
                color: '#202328',
                borderRadius: 'var(--radius-tile)',
                border: '1px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <div style={{ minHeight: 54, display: 'flex', alignItems: 'center' }}>
                <img
                  src={c.logoUrl}
                  alt={c.name}
                  style={{ maxHeight: 46, width: 'auto', maxWidth: '100%', objectFit: 'contain' }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <CompanyBadge company={c.id} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Account & Logout */}
      <section className="card">
        <div className="ui-card-head">
          <div>
            <h2 className="ui-section-title">{lang === 'de' ? 'Konto' : 'Account'}</h2>
            <span className="ui-caption">
              {fullName(me)} (@{me.username}) · {isAdmin ? 'Administration' : 'Mitarbeiter'}
            </span>
          </div>
          <button type="button" className="btn btn--danger" onClick={onLogout}>
            <LogOut size={16} aria-hidden="true" /> {t(lang, 'logout')}
          </button>
        </div>
      </section>
    </div>
  );
}
