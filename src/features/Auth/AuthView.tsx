import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { apiFetch, setAuthToken } from '../../lib/api';
import { t } from '../../lib/i18n';
import { CompanyBadge, MmFourColorBar, renderMmText } from '../../components/MmBrand';
import type { StaffUser } from '../../types/mmTypes';
import './AuthView.css';

interface AuthViewProps {
  lang: AppLanguage;
  theme?: 'light' | 'dark';
  allowSelfRegistration?: boolean;
  localStaff: StaffUser[];
  onToggleLang: () => void;
  onToggleTheme?: () => void;
  onAuthenticated: (user: StaffUser, isDemo?: boolean) => void;
  onRegisterLocalStaff?: (user: StaffUser) => void;
}

export default function AuthView({
  lang,
  theme = 'light',
  onToggleLang,
  onToggleTheme,
  onAuthenticated,
}: AuthViewProps) {
  const [portal, setPortal] = useState<'select' | 'staff' | 'admin'>('select');
  const [staffLoginId, setStaffLoginId] = useState('');
  const [staffPin, setStaffPin] = useState('');
  const [showStaffPin, setShowStaffPin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [needs2FA, setNeeds2FA] = useState(false);
  const [busy, setBusy] = useState(false);
  const [caution, setCaution] = useState<string | null>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const staffPinInputRef = useRef<HTMLInputElement>(null);

  const logoSrc = theme === 'dark' ? '/brand/MM_Connect_Logo_weiss.svg' : '/brand/MM_Connect_Logo.svg';

  const openStaffLogin = () => {
    setPortal('staff');
    setCaution(null);
    setStaffPin('');
    setTwoFactorCode('');
    setNeeds2FA(false);
  };

  // Administration strictly requires real backend-verified email + password (no registration, no bypass)
  const openAdminLogin = () => {
    setPortal('admin');
    setCaution(null);
    setPassword('');
    setTwoFactorCode('');
    setNeeds2FA(false);
  };

  const handleStaffSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!staffLoginId.trim() || !staffPin.trim()) {
      setCaution(
        lang === 'de'
          ? 'Bitte Benutzername und Zahlen-PIN eingeben.'
          : 'Please enter your username and numeric PIN.'
      );
      staffPinInputRef.current?.focus();
      return;
    }

    setBusy(true);
    setCaution(null);

    const res = await apiFetch<{ token?: string; user?: StaffUser; requires2FA?: boolean }>('/auth/login', {
      method: 'POST',
      auth: false,
      body: {
        email: staffLoginId.trim(),
        password: staffPin.trim(),
        portal: 'staff',
        twoFactorCode: needs2FA ? twoFactorCode.trim() : undefined,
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
      setCaution(
        lang === 'de'
          ? 'Benutzername oder PIN ungültig.'
          : 'Invalid username or PIN.'
      );
      staffPinInputRef.current?.focus();
      return;
    }

    if (res.status === 0) {
      setCaution(t(lang, 'adminServerOffline'));
    } else if (res.status === 401 || res.status === 403) {
      setCaution(
        lang === 'de'
          ? 'Benutzername oder PIN ungültig (oder Konto gesperrt).'
          : 'Invalid username or PIN (or account disabled).'
      );
      staffPinInputRef.current?.focus();
    } else {
      setCaution(res.error);
    }
  };

  const handleAdminSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setCaution(t(lang, 'adminEmptyPassword'));
      passwordInputRef.current?.focus();
      return;
    }

    setBusy(true);
    setCaution(null);

    const res = await apiFetch<{ token?: string; user?: StaffUser; requires2FA?: boolean }>(
      '/auth/admin/login',
      {
        method: 'POST',
        auth: false,
        body: {
          email: email.trim(),
          password,
          twoFactorCode: needs2FA ? twoFactorCode.trim() : undefined,
        },
      }
    );

    setBusy(false);

    if (res.ok) {
      if (res.data.requires2FA) {
        setNeeds2FA(true);
        return;
      }
      if (res.data.token && res.data.user && res.data.user.role === 'admin') {
        setAuthToken(res.data.token);
        onAuthenticated(res.data.user, false);
        return;
      }
      setCaution(t(lang, 'adminInvalidCreds'));
      passwordInputRef.current?.focus();
      return;
    }

    if (res.status === 0) {
      setCaution(t(lang, 'adminServerOffline'));
    } else if (res.status === 401 || res.status === 403) {
      setCaution(t(lang, 'adminInvalidCreds'));
      passwordInputRef.current?.focus();
    } else {
      setCaution(res.error);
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
            {renderMmText(lang === 'de' ? 'Willkommen bei M&M Connect.' : 'Welcome to M&M Connect.')}
          </p>

          <div className="mm-auth-companies" aria-label={lang === 'de' ? 'Unsere Firmen' : 'Our companies'}>
            <CompanyBadge company="management" short />
            <CompanyBadge company="catering" short />
            <CompanyBadge company="foodworks" short />
          </div>
        </div>

        <div className="mm-auth-body">
          {portal === 'select' ? (
            <div className="mm-portal-grid">
              <button type="button" className="mm-portal-btn" onClick={openStaffLogin}>
                <span className="mm-portal-btn-left">
                  <span className="mm-portal-icon" aria-hidden="true">
                    <User size={22} />
                  </span>
                  <span className="mm-portal-text">
                    <span className="mm-portal-title">{t(lang, 'staffPortal')}</span>
                    <span className="mm-portal-desc">
                      {lang === 'de'
                        ? 'Anmeldung mit Benutzername & PIN · Live-Dienstplan'
                        : 'Sign in with username & PIN · Live schedule'}
                    </span>
                  </span>
                </span>
                <ArrowRight size={20} className="mm-portal-arrow" aria-hidden="true" />
              </button>

              <button type="button" className="mm-portal-btn" onClick={openAdminLogin}>
                <span className="mm-portal-btn-left">
                  <span className="mm-portal-icon" aria-hidden="true">
                    <ShieldCheck size={22} />
                  </span>
                  <span className="mm-portal-text">
                    <span className="mm-portal-title">{t(lang, 'adminPortal')}</span>
                    <span className="mm-portal-desc">
                      {lang === 'de'
                        ? 'Büro & Leitung · Anmeldung mit Admin-Passwort'
                        : 'Office & Management · Sign in with Admin password'}
                    </span>
                  </span>
                </span>
                <ArrowRight size={20} className="mm-portal-arrow" aria-hidden="true" />
              </button>
            </div>
          ) : portal === 'staff' ? (
            <>
              <div className="mm-auth-portal-bar">
                <span className="mm-auth-portal-bar-title">
                  <User size={17} aria-hidden="true" />
                  {lang === 'de' ? 'Mitarbeiter-Anmeldung' : 'Staff Sign In'}
                </span>
                <button
                  type="button"
                  className="mm-auth-back-btn"
                  onClick={() => {
                    setPortal('select');
                    setCaution(null);
                  }}
                >
                  <ArrowLeft size={13} aria-hidden="true" />
                  {lang === 'de' ? 'Zurück' : 'Back'}
                </button>
              </div>

              <p className="mm-stay-note">
                {lang === 'de'
                  ? 'Benutzername und Zahlen-PIN vom M&M Büro eingeben. Du bleibst dauerhaft angemeldet.'
                  : 'Enter the username and numeric PIN issued by the M&M office. You stay signed in.'}
              </p>

              {caution && (
                <div className="ui-alert ui-alert--danger mm-auth-caution" role="alert">
                  <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{caution}</span>
                </div>
              )}

              <form className="mm-auth-form" autoComplete="off" onSubmit={handleStaffSubmit}>
                <div className="mm-auth-field">
                  <label htmlFor="mm-staff-username">
                    {lang === 'de' ? 'Benutzername oder E-Mail' : 'Username or Email'}
                  </label>
                  <input
                    id="mm-staff-username"
                    name="mm_staff_login"
                    className="ui-input"
                    type="text"
                    required
                    autoFocus
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="z.B. lukas"
                    value={staffLoginId}
                    onChange={(e) => {
                      setStaffLoginId(e.target.value);
                      if (caution) setCaution(null);
                    }}
                  />
                </div>

                <div className="mm-auth-field">
                  <label htmlFor="mm-staff-pin">
                    {lang === 'de' ? 'Zahlen-PIN' : 'Numeric PIN'}
                  </label>
                  <div className="mm-auth-password-wrap">
                    <input
                      ref={staffPinInputRef}
                      id="mm-staff-pin"
                      name="mm_staff_pin"
                      className="ui-input mm-pin-input"
                      type={showStaffPin ? 'text' : 'password'}
                      inputMode="numeric"
                      required
                      autoComplete="one-time-code"
                      placeholder="••••••"
                      value={staffPin}
                      onChange={(e) => {
                        setStaffPin(e.target.value);
                        if (caution) setCaution(null);
                      }}
                    />
                    <button
                      type="button"
                      className="mm-auth-password-toggle"
                      onClick={() => setShowStaffPin((prev) => !prev)}
                      aria-label={
                        showStaffPin
                          ? lang === 'de'
                            ? 'PIN verbergen'
                            : 'Hide PIN'
                          : lang === 'de'
                            ? 'PIN anzeigen'
                            : 'Show PIN'
                      }
                    >
                      {showStaffPin ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                {needs2FA && (
                  <div className="mm-auth-field">
                    <label htmlFor="mm-staff-2fa">
                      {lang === 'de' ? '2FA-Code (6-stellig)' : '2FA Code (6 digits)'}
                    </label>
                    <input
                      id="mm-staff-2fa"
                      className="ui-input mm-pin-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      placeholder="123456"
                      value={twoFactorCode}
                      onChange={(e) => setTwoFactorCode(e.target.value)}
                    />
                  </div>
                )}

                <button type="submit" className="mm-auth-submit-black" disabled={busy}>
                  <Lock size={15} aria-hidden="true" />
                  {busy ? '…' : lang === 'de' ? 'Anmelden' : 'Sign In'}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="mm-auth-portal-bar">
                <span className="mm-auth-portal-bar-title">
                  <ShieldCheck size={17} aria-hidden="true" />
                  {t(lang, 'adminLoginTitle')}
                </span>
                <button
                  type="button"
                  className="mm-auth-back-btn"
                  onClick={() => {
                    setPortal('select');
                    setCaution(null);
                  }}
                >
                  <ArrowLeft size={13} aria-hidden="true" />
                  {lang === 'de' ? 'Zurück' : 'Back'}
                </button>
              </div>

              <p className="mm-stay-note">{t(lang, 'adminLoginHint')}</p>

              {caution && (
                <div className="ui-alert ui-alert--danger mm-auth-caution" role="alert">
                  <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{caution}</span>
                </div>
              )}

              <form className="mm-auth-form" onSubmit={handleAdminSubmit}>
                <div className="mm-auth-field">
                  <label htmlFor="mm-admin-email">{t(lang, 'adminEmailLabel')}</label>
                  <input
                    id="mm-admin-email"
                    className="ui-input"
                    type="email"
                    required
                    autoFocus
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="admin@m-m.co.at"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (caution) setCaution(null);
                    }}
                  />
                </div>

                <div className="mm-auth-field">
                  <label htmlFor="mm-admin-password">{t(lang, 'adminPasswordLabel')}</label>
                  <div className="mm-auth-password-wrap">
                    <input
                      ref={passwordInputRef}
                      id="mm-admin-password"
                      className="ui-input"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="••••••••••••"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (caution) setCaution(null);
                      }}
                    />
                    <button
                      type="button"
                      className="mm-auth-password-toggle"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? lang === 'de'
                            ? 'Passwort verbergen'
                            : 'Hide password'
                          : lang === 'de'
                            ? 'Passwort anzeigen'
                            : 'Show password'
                      }
                    >
                      {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                {needs2FA && (
                  <div className="mm-auth-field">
                    <label htmlFor="mm-admin-2fa">
                      {lang === 'de' ? '2FA-Code (6-stellig)' : '2FA Code (6 digits)'}
                    </label>
                    <input
                      id="mm-admin-2fa"
                      className="ui-input mm-pin-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      placeholder="123456"
                      value={twoFactorCode}
                      onChange={(e) => setTwoFactorCode(e.target.value)}
                    />
                  </div>
                )}

                <button type="submit" className="mm-auth-submit-black" disabled={busy}>
                  <Lock size={15} aria-hidden="true" />
                  {busy ? '…' : t(lang, 'adminSignInBtn')}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
