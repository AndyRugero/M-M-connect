import { useState } from 'react';
import { Globe, Lock, LogIn, Moon, ShieldCheck, Sun, User, UserPlus } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { apiFetch, setAuthToken } from '../../lib/api';
import { DEMO_ADMIN, DEMO_STAFF } from '../../lib/mmStore';
import { t } from '../../lib/i18n';
import { CompanyBadge, MmFourColorBar, renderMmText } from '../../components/MmBrand';
import type { StaffUser } from '../../types/mmTypes';
import './AuthView.css';

interface AuthViewProps {
  lang: AppLanguage;
  theme?: 'light' | 'dark';
  onToggleLang: () => void;
  onToggleTheme?: () => void;
  onAuthenticated: (user: StaffUser, isDemo?: boolean) => void;
}

export default function AuthView({
  lang,
  theme = 'light',
  onToggleLang,
  onToggleTheme,
  onAuthenticated,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('andruge70@gmail.com');
  const [password, setPassword] = useState('password123');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [needs2FA, setNeeds2FA] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const logoSrc = theme === 'dark' ? '/brand/MM_Connect_Logo_weiss.svg' : '/brand/MM_Connect_Logo.svg';

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError(null);

    if (mode === 'login') {
      const res = await apiFetch<{ token?: string; user?: StaffUser; requires2FA?: boolean }>('/auth/login', {
        method: 'POST',
        auth: false,
        body: { email, password, twoFactorCode: needs2FA ? twoFactorCode : undefined },
      });
      setBusy(false);

      if (res.ok) {
        if (res.data.requires2FA) {
          setNeeds2FA(true);
          return;
        }
        if (res.data.token && res.data.user) {
          setAuthToken(res.data.token);
          onAuthenticated(res.data.user, false);
          return;
        }
      }

      if (!res.ok && res.status === 0) {
        setError(
          lang === 'de'
            ? 'Server (Port 5002) ist gerade nicht aktiv. Starte "npm run server" oder nutz unten direkt den Demo-Zugang.'
            : 'Backend API (port 5002) is offline. Run "npm run server" or use Quick Demo Access below.'
        );
      } else if (!res.ok) {
        setError(res.error);
      }
      return;
    }

    const res = await apiFetch<{ token: string; user: StaffUser }>('/auth/register', {
      method: 'POST',
      auth: false,
      body: {
        email,
        username: username || email.split('@')[0],
        password,
        firstName,
        lastName,
        preferredLanguage: lang,
        departments: ['Service'],
      },
    });
    setBusy(false);

    if (res.ok && res.data.token && res.data.user) {
      setAuthToken(res.data.token);
      onAuthenticated(res.data.user, false);
    } else if (!res.ok && res.status === 0) {
      setError(
        lang === 'de'
          ? 'Server (Port 5002) ist gerade nicht aktiv. Nutz unten direkt den Demo-Zugang.'
          : 'Backend API (port 5002) is offline. Use Quick Demo Access below.'
      );
    } else if (!res.ok) {
      setError(res.error);
    }
  };

  return (
    <div className="mm-auth-shell">
      <div className="mm-auth-card">
        <MmFourColorBar />

        <div className="mm-auth-hero">
          <div className="mm-auth-top">
            <img
              className="mm-auth-logo"
              src={logoSrc}
              alt="M&M Connect Logo"
              width={209}
              height={52}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              {onToggleTheme && (
                <button
                  type="button"
                  className="btn-icon btn-icon--ringed"
                  style={{ width: 34, height: 34 }}
                  onClick={onToggleTheme}
                  aria-label={theme === 'dark' ? (lang === 'de' ? 'Helle Ansicht' : 'Light mode') : (lang === 'de' ? 'Dunkle Ansicht' : 'Dark mode')}
                >
                  {theme === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
                </button>
              )}
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={onToggleLang}
              >
                <Globe size={14} aria-hidden="true" /> {lang.toUpperCase()}
              </button>
            </div>
          </div>

          <p className="mm-auth-subtitle">
            {renderMmText(
              lang === 'de'
                ? 'Willkommen bei M&M Connect — Dienste, Zeiten und Infos unserer Gruppe an einem Ort.'
                : 'Welcome to M&M Connect — shifts, hours, and updates across our group in one place.'
            )}
          </p>

          <div className="mm-auth-companies" aria-label={lang === 'de' ? 'Unsere Firmen' : 'Our companies'}>
            <CompanyBadge company="management" short />
            <CompanyBadge company="catering" short />
            <CompanyBadge company="foodworks" short />
          </div>
        </div>

        <div className="mm-auth-body">
          <div className="segmented" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              style={{ flex: 1 }}
            >
              <LogIn size={14} aria-hidden="true" /> {t(lang, 'signIn')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              style={{ flex: 1 }}
            >
              <UserPlus size={14} aria-hidden="true" /> {t(lang, 'register')}
            </button>
          </div>

          {error && (
            <div className="ui-alert ui-alert--danger" role="alert">
              <span>{error}</span>
            </div>
          )}

          <form className="mm-auth-form" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="mm-auth-field">
                    <label>{lang === 'de' ? 'Vorname' : 'First Name'}</label>
                    <input className="ui-input" required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                  </div>
                  <div className="mm-auth-field">
                    <label>{lang === 'de' ? 'Nachname' : 'Last Name'}</label>
                    <input className="ui-input" required value={lastName} onChange={(e) => setLastName(e.target.value)} />
                  </div>
                </div>
                <div className="mm-auth-field">
                  <label>{lang === 'de' ? 'Benutzername' : 'Username'}</label>
                  <input className="ui-input" required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="anna.huber" />
                </div>
              </>
            )}

            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'E-Mail oder Benutzername' : 'Email or Username'}</label>
              <input className="ui-input" type="text" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>

            <div className="mm-auth-field">
              <label>{lang === 'de' ? 'Passwort' : 'Password'}</label>
              <input className="ui-input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>

            {needs2FA && (
              <div className="mm-auth-field">
                <label>2FA-Code (6-stellig)</label>
                <input
                  className="ui-input"
                  maxLength={6}
                  required
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value)}
                  placeholder="123456"
                />
              </div>
            )}

            <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy}>
              <Lock size={15} aria-hidden="true" />
              {busy ? '…' : mode === 'login' ? t(lang, 'signIn') : t(lang, 'register')}
            </button>
          </form>

          <div className="mm-auth-divider">
            {lang === 'de' ? 'Schnell-Zugang (Demo)' : 'Quick Access (Demo)'}
          </div>

          <div className="mm-demo-grid">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => onAuthenticated(DEMO_ADMIN, true)}
            >
              <ShieldCheck size={15} aria-hidden="true" /> Admin (Büro)
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => onAuthenticated(DEMO_STAFF, true)}
            >
              <User size={15} aria-hidden="true" /> {lang === 'de' ? 'Team / Dienst' : 'Staff'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
