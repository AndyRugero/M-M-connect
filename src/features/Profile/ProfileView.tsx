import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, KeyRound, Mail, Phone, QrCode, RefreshCw, ShieldCheck } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import { apiFetch } from '../../lib/api';
import { fullName, initialsOf, type StaffUser } from '../../types/mmTypes';
import { localizeDepartment, t } from '../../lib/i18n';
import PageHero from '../Layout/PageHero';

interface ProfileViewProps {
  me: StaffUser;
  lang: AppLanguage;
  isDemo: boolean;
}

export default function ProfileView({ me, lang, isDemo }: ProfileViewProps) {
  const [badgeQr, setBadgeQr] = useState<string>('');
  const [badgeNote, setBadgeNote] = useState<string>('');
  const [twoFaQr, setTwoFaQr] = useState<string>('');
  const [twoFaSecret, setTwoFaSecret] = useState<string>('');
  const [twoFaCode, setTwoFaCode] = useState<string>('');
  const [twoFaEnabled, setTwoFaEnabled] = useState<boolean>(me.twoFactorEnabled);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const generateLocalFallbackQr = async () => {
    const payload = JSON.stringify({
      type: 'mm_staff_qr',
      userId: me.id,
      email: me.email,
      role: me.role,
      departments: me.departments,
      issuedAt: new Date().toISOString(),
    });
    const url = await QRCode.toDataURL(payload, {
      width: 220,
      margin: 2,
      color: { dark: '#202328', light: '#FFFFFF' },
    });
    setBadgeQr(url);
    setBadgeNote(lang === 'de' ? 'Lokaler Vorschau-QR (Demo-Modus)' : 'Local preview QR (Demo mode)');
  };

  useEffect(() => {
    if (isDemo) {
      generateLocalFallbackQr();
      return;
    }
    apiFetch<{ qrCodeUrl: string; token: string }>('/qr/badge').then((res) => {
      if (res.ok) {
        setBadgeQr(res.data.qrCodeUrl);
        setBadgeNote('JWT-signierter QR-Ausweis · Backend API');
      } else {
        generateLocalFallbackQr();
      }
    });
  }, [me.id, isDemo]);

  const handleRotateQr = async () => {
    if (isDemo) {
      await generateLocalFallbackQr();
      setStatusMsg(lang === 'de' ? 'Dein QR-Ausweis wurde erneuert.' : 'Your staff QR badge was rotated.');
      return;
    }
    const res = await apiFetch<{ qrCodeUrl: string; version: number }>('/qr/rotate', { method: 'POST' });
    if (res.ok) {
      setBadgeQr(res.data.qrCodeUrl);
      setStatusMsg(`QR rotated to v${res.data.version}`);
    }
  };

  const handleSetup2FA = async () => {
    setStatusMsg(null);
    if (isDemo) {
      const demoSecret = 'MMCONNECT2FASECRET2026';
      const uri = `otpauth://totp/M%26M%20Connect:${encodeURIComponent(me.email)}?secret=${demoSecret}&issuer=M%26M%20Connect`;
      setTwoFaSecret(demoSecret);
      setTwoFaQr(
        await QRCode.toDataURL(uri, {
          width: 200,
          margin: 2,
          color: { dark: '#202328', light: '#FFFFFF' },
        })
      );
      return;
    }
    const res = await apiFetch<{ qrCodeUrl: string; secret: string }>('/2fa/setup', { method: 'POST' });
    if (res.ok) {
      setTwoFaQr(res.data.qrCodeUrl);
      setTwoFaSecret(res.data.secret);
    } else {
      setStatusMsg(res.error);
    }
  };

  const handleVerify2FA = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isDemo) {
      if (twoFaCode.trim().length === 6) {
        setTwoFaEnabled(true);
        setTwoFaQr('');
        setTwoFaCode('');
        setStatusMsg(lang === 'de' ? '2FA ist jetzt aktiv (Demo).' : '2FA enabled successfully (Demo).');
      }
      return;
    }
    const res = await apiFetch<{ message: string }>('/2fa/verify', {
      method: 'POST',
      body: { code: twoFaCode },
    });
    if (res.ok) {
      setTwoFaEnabled(true);
      setTwoFaQr('');
      setTwoFaCode('');
      setStatusMsg(res.data.message);
    } else {
      setStatusMsg(res.error);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      <PageHero
        eyebrow={me.role === 'admin' ? 'Admin · Büro & Leitung' : 'M&M Connect Team'}
        title={fullName(me)}
        context={
          <>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Mail size={14} /> {me.email}
            </span>
            {me.phone && (
              <>
                <span aria-hidden="true">·</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Phone size={14} /> {me.phone}
                </span>
              </>
            )}
          </>
        }
        stats={[
          { label: lang === 'de' ? 'Rolle' : 'Role', value: me.role === 'admin' ? 'Admin' : 'Team' },
          { label: lang === 'de' ? 'Bereiche' : 'Departments', value: me.departments.length },
          { label: '2FA', value: twoFaEnabled ? 'Aktiv' : 'Aus' },
        ]}
      />

      {statusMsg && (
        <div className="ui-alert ui-alert--success" role="status">
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="mm-dash-row">
        {/* Staff JWT QR Badge Card */}
        <section className="card">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">{t(lang, 'qrBadgeTitle')}</h2>
              <span className="ui-caption">{badgeNote || 'Check-In beim Dienst'}</span>
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={handleRotateQr}
            >
              <RefreshCw size={13} /> {lang === 'de' ? 'Erneuern' : 'Rotate'}
            </button>
          </div>

          <div style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' }}>
            <div className="avatar avatar--lg">
              {initialsOf(me)}
            </div>
            {badgeQr && (
              <div style={{ padding: 14, background: '#ffffff', borderRadius: 'var(--radius-tile)', border: '1px solid var(--border)' }}>
                <img src={badgeQr} alt="Staff QR Code" width={200} height={200} style={{ display: 'block' }} />
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
              {me.departments.map((d) => (
                <span key={d} className="mm-dept-pill">{localizeDepartment(d, lang)}</span>
              ))}
            </div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', maxWidth: 360, lineHeight: 1.55 }}>
              {lang === 'de'
                ? 'Zeig deinen QR-Code einfach kurz bei der Dienstleitung vor, wenn du beim Dienst ankommst.'
                : 'Simply show your QR badge to the shift lead when you arrive on site.'}
            </p>
          </div>
        </section>

        {/* 2FA TOTP QR Setup Card */}
        <section className="card">
          <div className="ui-card-head">
            <div>
              <h2 className="ui-section-title">{t(lang, 'twoFactorTitle')}</h2>
              <span className="ui-caption">Google Authenticator / Microsoft Authenticator</span>
            </div>
            <ShieldCheck size={20} aria-hidden="true" />
          </div>

          <div style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="mm-detail-box">
              <span className="mm-detail-label"><KeyRound size={13} /> Status</span>
              <span className="mm-detail-value" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {twoFaEnabled ? (
                  <>
                    <CheckCircle2 size={16} style={{ color: 'var(--success-600)' }} />
                    {lang === 'de' ? 'Aktiviert & geschützt' : 'Enabled & protected'}
                  </>
                ) : (
                  lang === 'de' ? 'Noch nicht eingerichtet' : 'Not yet enabled'
                )}
              </span>
            </div>

            {!twoFaEnabled && !twoFaQr && (
              <button type="button" className="btn btn--primary" onClick={handleSetup2FA}>
                <QrCode size={16} /> {lang === 'de' ? '2FA einrichten' : 'Set up 2FA'}
              </button>
            )}

            {twoFaQr && (
              <form onSubmit={handleVerify2FA} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
                <div style={{ padding: 12, background: '#ffffff', borderRadius: 'var(--radius-tile)', border: '1px solid var(--border)' }}>
                  <img src={twoFaQr} alt="2FA QR Code" width={180} height={180} style={{ display: 'block' }} />
                </div>
                <code style={{ fontSize: 12, padding: '6px 10px', borderRadius: 'var(--radius-xs)', background: 'var(--surface-elevated)', border: '1px solid var(--border)' }}>
                  {twoFaSecret}
                </code>
                <div style={{ display: 'flex', gap: 8, width: '100%', flexWrap: 'wrap' }}>
                  <input
                    className="ui-input"
                    maxLength={6}
                    required
                    value={twoFaCode}
                    onChange={(e) => setTwoFaCode(e.target.value)}
                    placeholder="6-stelliger Code"
                    style={{ flex: '1 1 160px' }}
                  />
                  <button type="submit" className="btn btn--orange">
                    {lang === 'de' ? 'Bestätigen' : 'Verify'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
