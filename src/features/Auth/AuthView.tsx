import { ArrowRight, Globe, Moon, ShieldCheck, Sun, User } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { DEMO_ADMIN, DEMO_STAFF } from '../../lib/mmStore';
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
  localStaff,
  onToggleLang,
  onToggleTheme,
  onAuthenticated,
}: AuthViewProps) {
  const logoSrc = theme === 'dark' ? '/brand/MM_Connect_Logo_weiss.svg' : '/brand/MM_Connect_Logo.svg';

  // Trial mode: clicking Mitarbeiter or Administration enters directly without credentials
  const enterStaff = () => {
    const staffUser = localStaff.find((u) => u.role === 'staff' && u.isActive) ?? DEMO_STAFF;
    onAuthenticated(staffUser, true);
  };

  const enterAdmin = () => {
    const adminUser = localStaff.find((u) => u.role === 'admin' && u.isActive) ?? DEMO_ADMIN;
    onAuthenticated(adminUser, true);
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
          <div className="mm-portal-grid">
            <button type="button" className="mm-portal-btn" onClick={enterStaff}>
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

            <button type="button" className="mm-portal-btn" onClick={enterAdmin}>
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
        </div>
      </div>
    </div>
  );
}
