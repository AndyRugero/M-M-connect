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
import { DEMO_STAFF } from '../../lib/mmStore';
import { t } from '../../lib/i18n';
import { CompanyBadge, MmFourColorBar, renderMmText } from '../../components/MmBrand';
import { fullName, type StaffUser } from '../../types/mmTypes';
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
  localStaff,
  onToggleLang,
  onToggleTheme,
  onAuthenticated,
}: AuthViewProps) {
  const [portal, setPortal] = useState<'select' | 'admin'>('select');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [needs2FA, setNeeds2FA] = useState(false);
  const [busy, setBusy] = useState(false);
  const [caution, setCaution] = useState<string | null>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const logoSrc = theme === 'dark' ? '/brand/MM_Connect_Logo_weiss.svg' : '/brand/MM_Connect_Logo.svg';

  const activeStaffOptions = localStaff.filter((u) => u.role === 'staff' && u.isActive);
  const defaultLukas =
    activeStaffOptions.find((u) => u.id === DEMO_STAFF.id) ??
    activeStaffOptions.find((u) => u.username.toLowerCase() === 'lukas') ??
    activeStaffOptions[0] ??
    DEMO_STAFF;
  const [selectedStaffId, setSelectedStaffId] = useState<string>(defaultLukas.id);
  const chosenStaff =
    activeStaffOptions.find((u) => u.id === selectedStaffId) ?? defaultLukas;

  // Staff entry defaults directly to Lukas Steindl (or whichever worker is picked below for testing)
  const enterStaff = () => {
    onAuthenticated(chosenStaff, true);
  };

  // Administration strictly requires real backend-verified email + password (no registration, no bypass)
  const openAdminLogin = () => {
    setPortal('admin');
    setCaution(null);
    setPassword('');
    setTwoFactorCode('');
    setNeeds2FA(false);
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
              <button type="button" className="mm-portal-btn" onClick={enterStaff}>
                <span className="mm-portal-btn-left">
                  <span className="mm-portal-icon" aria-hidden="true">
                    <User size={22} />
                  </span>
                  <span className="mm-portal-text">
                    <span className="mm-portal-title">{t(lang, 'staffPortal')}</span>
                    <span className="mm-portal-desc">
                      {fullName(chosenStaff)} ·{' '}
                      {lang === 'de'
                        ? 'Mein Dienstplan, Verfügbarkeit & Stunden'
                        : 'My Schedule, availability & hours'}
                    </span>
                  </span>
                </span>
                <ArrowRight size={20} className="mm-portal-arrow" aria-hidden="true" />
              </button>

              {activeStaffOptions.length > 1 && (
                <div className="mm-auth-staff-switch">
                  <label htmlFor="mm-staff-picker" className="mm-auth-staff-switch-label">
                    {lang === 'de' ? 'Als Mitarbeiter öffnen:' : 'Open as worker:'}
                  </label>
                  <select
                    id="mm-staff-picker"
                    className="ui-select mm-auth-staff-select"
                    value={chosenStaff.id}
                    onChange={(e) => setSelectedStaffId(e.target.value)}
                  >
                    {activeStaffOptions.map((u) => (
                      <option key={u.id} value={u.id}>
                        {fullName(u)} (@{u.username})
                      </option>
                    ))}
                  </select>
                </div>
              )}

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
