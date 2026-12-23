import { useState } from 'react';
import { Globe, Moon, Plus, Save, Sun, Trash2 } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { MM_COMPANY_LIST, type CompanySettings, type StaffUser } from '../../types/mmTypes';
import { CompanyBadge, renderMmText } from '../../components/MmBrand';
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
}

export default function SettingsView({
  me,
  lang,
  onToggleLang,
  theme,
  onToggleTheme,
  settings,
  onSaveSettings,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<CompanySettings>(settings);
  const [newDept, setNewDept] = useState('');
  const [newDress, setNewDress] = useState('');
  const [saved, setSaved] = useState(false);

  const isAdmin = me.role === 'admin';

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
            {lang === 'de'
              ? 'Sprache, Ansicht sowie Firmen-Optionen, Bereiche und Kleidungsvorlagen verwalten.'
              : 'Manage language, appearance, company settings, departments, and dress codes.'}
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
            <Globe size={16} /> {t(lang, 'languageLabel')}: <strong>{lang === 'de' ? 'Deutsch (Österreich)' : 'English (EN)'}</strong>
          </button>
          <button type="button" className="btn btn--secondary" onClick={onToggleTheme}>
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} {t(lang, 'themeLabel')}: <strong>{theme === 'dark' ? (lang === 'de' ? 'Dunkel' : 'Dark') : (lang === 'de' ? 'Hell (Standard)' : 'Light (Default)')}</strong>
          </button>
        </div>
      </section>

      {/* Official M&M Connect Branding & Typography Preview */}
      <section className="card">
        <div className="ui-card-head">
          <div>
            <h2 className="ui-section-title">
              {renderMmText(lang === 'de' ? 'M&M Connect Design & Schrift' : 'M&M Connect Brand & Typography')}
            </h2>
            <span className="ui-caption">
              {lang === 'de'
                ? 'Offizielle Logos (Hell & Dunkel) und Schriftart Montserrat aus dem Design-Paket'
                : 'Official logos (light & dark) and Montserrat typeface from the Design Package'}
            </span>
          </div>
          <span className="badge badge--ink">Montserrat</span>
        </div>
        <div
          style={{
            padding: 'var(--space-6)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 'var(--space-4)',
          }}
        >
          <div
            style={{
              padding: 'var(--space-5)',
              background: '#ffffff',
              color: '#202328',
              borderRadius: 'var(--radius-tile)',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 14,
            }}
          >
            <img
              src="/brand/MM_Connect_Logo.svg"
              alt="M&M Connect Logo (Hell)"
              width={185}
              height={46}
              style={{ height: 42, width: 'auto', maxWidth: '100%', objectFit: 'contain', alignSelf: 'flex-start' }}
            />
            <span style={{ fontSize: 12, fontWeight: 600, color: '#5c626d' }}>
              {lang === 'de' ? 'Logo Dunkel · für helle Flächen (#FFFFFF)' : 'Dark logo · for light surfaces (#FFFFFF)'}
            </span>
          </div>

          <div
            style={{
              padding: 'var(--space-5)',
              background: '#202328',
              color: '#ffffff',
              borderRadius: 'var(--radius-tile)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 14,
            }}
          >
            <img
              src="/brand/MM_Connect_Logo_weiss.svg"
              alt="M&M Connect Logo (Weiß)"
              width={185}
              height={46}
              style={{ height: 42, width: 'auto', maxWidth: '100%', objectFit: 'contain', alignSelf: 'flex-start' }}
            />
            <span style={{ fontSize: 12, fontWeight: 600, color: '#b5bac3' }}>
              {lang === 'de' ? 'Logo Weiß · für dunkle Flächen (#202328)' : 'White logo · for dark surfaces (#202328)'}
            </span>
          </div>

          <div
            style={{
              padding: 'var(--space-5)',
              background: '#ffffff',
              color: '#202328',
              borderRadius: 'var(--radius-tile)',
              border: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              gap: 16,
            }}
          >
            <img
              src="/brand/MM_Connect_Icon.svg"
              alt="M&M Connect Icon"
              width={52}
              height={52}
              style={{ width: 52, height: 52, border: '1px solid #e2e2dc', borderRadius: 2, flexShrink: 0 }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <strong style={{ fontSize: 14, fontWeight: 800, color: '#202328' }}>Montserrat</strong>
              <span style={{ fontSize: 12, fontWeight: 500, color: '#5c626d' }}>
                Regular · Medium · SemiBold · Bold · ExtraBold
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Group Companies Overview (3 active companies from Design-Handbuch) */}
      <section className="card">
        <div className="ui-card-head">
          <div>
            <h2 className="ui-section-title">{renderMmText(lang === 'de' ? 'Firmen in M&M Connect' : 'Companies in M&M Connect')}</h2>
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
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <CompanyBadge company={c.id} />
                <code style={{ fontSize: 11, fontWeight: 700, color: '#5c626d' }}>{c.color}</code>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Admin Company Settings */}
      {isAdmin && (
        <section className="card">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">{renderMmText(lang === 'de' ? 'M&M Gruppen-Optionen' : 'M&M Group Options')}</h2>
              <span className="ui-caption">{lang === 'de' ? 'Stunden-E-Mail · Bereiche · Kleidungsvorlagen' : 'Hours email · Departments · Dress codes'}</span>
            </div>
            {saved && <span className="badge badge--success">{lang === 'de' ? 'Gespeichert' : 'Saved'}</span>}
          </div>

          <form onSubmit={handleSave} style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
              <div className="mm-auth-field">
                <label>{lang === 'de' ? 'App- / Gruppenname' : 'App / Group Name'}</label>
                <input className="ui-input" value={draft.companyName} onChange={(e) => setDraft({ ...draft, companyName: e.target.value })} />
              </div>
              <div className="mm-auth-field">
                <label>{lang === 'de' ? 'E-Mail für Stundenberichte' : 'Hours Report Email'}</label>
                <input className="ui-input" type="email" value={draft.hoursReportEmail} onChange={(e) => setDraft({ ...draft, hoursReportEmail: e.target.value })} />
              </div>
              <div className="mm-auth-field">
                <label>{renderMmText('M&M Logo-Pfad')}</label>
                <input className="ui-input" value={draft.logoUrl} onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })} />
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
                      onClick={() => setDraft({ ...draft, departments: draft.departments.filter((x) => x !== d) })}
                      style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 0, color: 'inherit', display: 'inline-flex' }}
                      aria-label={`Remove ${d}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, maxWidth: 360, marginTop: 6 }}>
                <input className="ui-input" placeholder={lang === 'de' ? 'Neuer Bereich…' : 'New department…'} value={newDept} onChange={(e) => setNewDept(e.target.value)} />
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    if (!newDept.trim()) return;
                    setDraft({ ...draft, departments: [...draft.departments, newDept.trim()] });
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
                      onClick={() => setDraft({ ...draft, dressCodeTemplates: draft.dressCodeTemplates.filter((x) => x !== dc) })}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <input className="ui-input" style={{ flex: 1 }} placeholder={lang === 'de' ? 'Neue Kleidungsvorlage…' : 'New dress code template…'} value={newDress} onChange={(e) => setNewDress(e.target.value)} />
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    if (!newDress.trim()) return;
                    setDraft({ ...draft, dressCodeTemplates: [...draft.dressCodeTemplates, newDress.trim()] });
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
    </div>
  );
}
