import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Globe,
  KeyRound,
  Lock,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
  User,
  UserPlus,
} from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { apiFetch, setAuthToken } from '../../lib/api';
import { t } from '../../lib/i18n';
import { CompanyBadge, MmFourColorBar, renderMmText } from '../../components/MmBrand';
import type { StaffUser } from '../../types/mmTypes';
import './AuthView.css';

export type AuthPortal = 'staff' | 'admin';

interface AuthViewProps {
  lang: AppLanguage;
  theme?: 'light' | 'dark';
  allowSelfRegistration: boolean;
  localStaff: StaffUser[];
  onToggleLang: () => void;
  onToggleTheme?: () => void;
  onAuthenticated: (user: StaffUser, isDemo?: boolean) => void;
  onRegisterLocalStaff?: (user: StaffUser) => void;
}

export default function AuthView({
  lang,
  theme = 'light',
  allowSelfRegistration,
  localStaff,
  onToggleLang,
  onToggleTheme,
  onAuthenticated,
  onRegisterLocalStaff,
}: AuthViewProps) {
  const [portal, setPortal] = useState<AuthPortal | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [serverAllowsSelfReg, setServerAllowsSelfReg] = useState<boolean>(allowSelfRegistration);

  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [needs2FA, setNeeds2FA] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const logoSrc = theme === 'dark' ? '/brand/MM_Connect_Logo_weiss.svg' : '/brand/MM_Connect_Logo.svg';

  useEffect(() => {
    setServerAllowsSelfReg(allowSelfRegistration);
  }, [allowSelfRegistration]);

  useEffect(() => {
    apiFetch<{ allowSelfRegistration: boolean }>('/settings/public', { auth: false }).then((res) => {
      if (res.ok) setServerAllowsSelfReg(Boolean(res.data.allowSelfRegistration));
    });
  }, []);

  const canRegister = portal === 'staff' && serverAllowsSelfReg;

  const openPortal = (nextPortal: AuthPortal) => {
    setPortal(nextPortal);
    setMode('login');
    setError(null);
    setNeeds2FA(false);
    setTwoFactorCode('');
    setUsername('');
    setPin('');
  };

  const handlePinChange = (raw: string) => {
    // Only allow numeric digits (0-9), max 12 digits
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 12);
    setPin(digitsOnly);
  };

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!portal) return;
    setError(null);

    const cleanUser = username.trim().toLowerCase();
    const cleanPin = pin.trim();

    if (cleanUser.length < 2) {
      setError(lang === 'de' ? 'Bitte gib deinen kurzen Benutzernamen ein.' : 'Please enter your short username.');
      return;
    }

    if (!/^\d{4,12}$/.test(cleanPin)) {
      setError(
        lang === 'de'
          ? 'Das Passwort besteht aus 4 bis 12 Zahlen (0–9).'
          : 'The password must be 4 to 12 numbers (0–9).'
      );
      return;
    }

    setBusy(true);

    if (mode === 'login') {
      const res = await apiFetch<{ token?: string; user?: StaffUser; requires2FA?: boolean }>('/auth/login', {
        method: 'POST',
        auth: false,
        body: {
          email: cleanUser,
          password: cleanPin,
          portal,
          twoFactorCode: needs2FA ? twoFactorCode : undefined,
        },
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

      // Offline / local workspace fallback when Express server (port 5002) is not running
      if (!res.ok && res.status === 0) {
        const match = localStaff.find(
          (u) =>
            (u.username.toLowerCase() === cleanUser || u.email.toLowerCase() === cleanUser) &&
            (u.localPin || '123456') === cleanPin
        );
        if (!match) {
          setError(
            lang === 'de'
              ? 'Benutzername oder Zahlen-Passwort stimmt nicht (Demo: "andy" oder "anna", PIN: 123456).'
              : 'Invalid username or numeric password (Demo: "andy" or "anna", PIN: 123456).'
          );
          return;
        }
        if (!match.isActive) {
          setError(
            lang === 'de'
              ? 'Dieses Konto wurde von der Administration deaktiviert.'
              : 'This account has been deactivated by an administrator.'
          );
          return;
        }
        if (portal === 'admin' && match.role !== 'admin') {
          setError(
            lang === 'de'
              ? 'Nur Administratoren dürfen sich im Bereich Administration anmelden.'
              : 'Only administrators can sign in to the Administration portal.'
          );
          return;
        }
        onAuthenticated(match, true);
        return;
      }

      if (!res.ok) {
        setError(res.error);
      }
      return;
    }

    // Registration (short username + numeric password)
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    if (!cleanFirst || !cleanLast) {
      setBusy(false);
      setError(lang === 'de' ? 'Bitte Vor- und Nachname eingeben.' : 'Please enter first and last name.');
      return;
    }

    const res = await apiFetch<{ token: string; user: StaffUser }>('/auth/register', {
      method: 'POST',
      auth: false,
      body: {
        username: cleanUser,
        password: cleanPin,
        firstName: cleanFirst,
        lastName: cleanLast,
        preferredLanguage: lang,
        departments: ['Service'],
      },
    });
    setBusy(false);

    if (res.ok && res.data.token && res.data.user) {
      setAuthToken(res.data.token);
      onAuthenticated(res.data.user, false);
    } else if (!res.ok && res.status === 0) {
      if (!serverAllowsSelfReg) {
        setError(
          lang === 'de'
            ? 'Registrierung ist nur durch die Administration freigeschaltet.'
            : 'Registration is managed exclusively by the Administration.'
        );
        return;
      }
      const duplicate = localStaff.some((u) => u.username.toLowerCase() === cleanUser);
      if (duplicate) {
        setError(lang === 'de' ? 'Dieser Benutzername existiert bereits.' : 'That username already exists.');
        return;
      }
      const created: StaffUser = {
        id: `local-${Date.now()}`,
        username: cleanUser,
        email: `${cleanUser}@m-m.co.at`,
        firstName: cleanFirst,
        lastName: cleanLast,
        phone: '',
        role: 'staff',
        departments: ['Service'],
        preferredLanguage: lang,
        isActive: true,
        twoFactorEnabled: false,
        localPin: cleanPin,
      };
      onRegisterLocalStaff?.(created);
      onAuthenticated(created, true);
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
            <img className="mm-auth-logo" src={logoSrc} alt="M&M Connect Logo" width={209} height={52} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              {onToggleTheme && (
                <button
                  type="button"
                  className="btn-icon btn-icon--ringed"
                  style={{ width: 34, height: 34 }}
                  onClick={onToggleTheme}
                  aria-label={
                    theme === 'dark'
                      ? lang === 'de'
                        ? 'Helle Ansicht'
                        : 'Light mode'
                      : lang === 'de'
                        ? 'Dunkle Ansicht'
                        : 'Dark mode'
                  }
                >
                  {theme === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
                </button>
              )}
              <button type="button" className="btn btn--secondary btn--sm" onClick={onToggleLang}>
                <Globe size={14} aria-hidden="true" /> {lang.toUpperCase()}
              </button>
            </div>
          </div>

          <p className="mm-auth-subtitle">
            {renderMmText(
              lang === 'de'
                ? 'Willkommen bei M&M Connect. Wähle deinen Bereich, um dich dauerhaft anzumelden.'
                : 'Welcome to M&M Connect. Choose your portal to stay signed in.'
            )}
          </p>

          <div className="mm-auth-companies" aria-label={lang === 'de' ? 'Unsere Firmen' : 'Our companies'}>
            <CompanyBadge company="management" short />
            <CompanyBadge company="catering" short />
            <CompanyBadge company="foodworks" short />
          </div>
        </div>

        <div className="mm-auth-body">
          {/* MAIN WINDOW: Two Black Buttons with ALL WHITE FONT */}
          {portal === null ? (
            <>
              <div className="mm-portal-grid">
                <button
                  type="button"
                  className="mm-portal-btn"
                  onClick={() => openPortal('staff')}
                >
                  <span className="mm-portal-btn-left">
                    <span className="mm-portal-icon" aria-hidden="true">
                      <User size={22} />
                    </span>
                    <span className="mm-portal-text">
                      <span className="mm-portal-title">{t(lang, 'staffPortal')}</span>
                      <span className="mm-portal-desc">
                        {lang === 'de'
                          ? 'Dienste, Verfügbarkeit, Stunden & Urlaub'
                          : 'Shifts, availability, hours & vacation'}
                      </span>
                    </span>
                  </span>
                  <ArrowRight size={20} className="mm-portal-arrow" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className="mm-portal-btn"
                  onClick={() => openPortal('admin')}
                >
                  <span className="mm-portal-btn-left">
                    <span className="mm-portal-icon" aria-hidden="true">
                      <ShieldCheck size={22} />
                    </span>
                    <span className="mm-portal-text">
                      <span className="mm-portal-title">{t(lang, 'adminPortal')}</span>
                      <span className="mm-portal-desc">
                        {lang === 'de'
                          ? 'Büro & Leitung · Team, Dienstplan & Exporte'
                          : 'Office & Management · Staff, shifts & exports'}
                      </span>
                    </span>
                  </span>
                  <ArrowRight size={20} className="mm-portal-arrow" aria-hidden="true" />
                </button>
              </div>

              <p className="mm-stay-note">{t(lang, 'stayLoggedInHint')}</p>
            </>
          ) : (
            <>
              <div className="mm-auth-portal-bar">
                <span className="mm-auth-portal-bar-title">
                  {portal === 'admin' ? <ShieldCheck size={16} /> : <User size={16} />}
                  {portal === 'admin' ? t(lang, 'adminPortal') : t(lang, 'staffPortal')}
                </span>
                <button type="button" className="mm-auth-back-btn" onClick={() => setPortal(null)}>
                  <ArrowLeft size={13} aria-hidden="true" />
                  {lang === 'de' ? 'Zurück' : 'Back'}
                </button>
              </div>

              {canRegister && (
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
              )}

              {error && (
                <div className="ui-alert ui-alert--danger" role="alert">
                  <span>{error}</span>
                </div>
              )}

              <form className="mm-auth-form" onSubmit={handleSubmit}>
                {mode === 'register' && canRegister && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div className="mm-auth-field">
                      <label>{lang === 'de' ? 'Vorname' : 'First Name'}</label>
                      <input
                        className="ui-input"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                      />
                    </div>
                    <div className="mm-auth-field">
                      <label>{lang === 'de' ? 'Nachname' : 'Last Name'}</label>
                      <input
                        className="ui-input"
                        required
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                <div className="mm-auth-field">
                  <label>
                    {lang === 'de' ? 'Kurzer Benutzername' : 'Short Username'}
                  </label>
                  <input
                    className="ui-input"
                    type="text"
                    required
                    autoComplete="username"
                    autoCapitalize="none"
                    maxLength={24}
                    placeholder={portal === 'admin' ? 'z.B. andy' : 'z.B. anna'}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>

                <div className="mm-auth-field">
                  <label>
                    <KeyRound size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} aria-hidden="true" />
                    {lang === 'de' ? 'Zahlen-Passwort (nur Ziffern)' : 'Numeric Password (numbers only)'}
                  </label>
                  <input
                    className="ui-input mm-pin-input"
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]{4,12}"
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    required
                    minLength={4}
                    maxLength={12}
                    placeholder="••••••"
                    value={pin}
                    onChange={(e) => handlePinChange(e.target.value)}
                  />
                </div>

                {needs2FA && (
                  <div className="mm-auth-field">
                    <label>2FA-Code (6-stellig)</label>
                    <input
                      className="ui-input mm-pin-input"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={twoFactorCode}
                      onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                    />
                  </div>
                )}

                <button type="submit" className="mm-auth-submit-black" disabled={busy}>
                  <Lock size={15} aria-hidden="true" />
                  {busy ? '…' : mode === 'login' ? t(lang, 'signIn') : t(lang, 'register')}
                </button>
              </form>

              {portal === 'staff' && !serverAllowsSelfReg && (
                <p className="mm-stay-note">
                  {lang === 'de'
                    ? 'Zugänge werden ausschließlich von der Administration erstellt (kurzer Benutzername + Zahlen-Passwort).'
                    : 'Accounts are created exclusively by the Administration (short username + numeric password).'}
                </p>
              )}

              <div className="mm-auth-divider">
                {lang === 'de' ? 'Dauerhafte Anmeldung' : 'Persistent Session'}
              </div>
              <p className="mm-stay-note">{t(lang, 'stayLoggedInHint')}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
