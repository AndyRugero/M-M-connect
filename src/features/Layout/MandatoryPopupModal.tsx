import { AlertTriangle, BellRing, CheckCircle2 } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import type { MandatoryNotice } from '../../types/mmTypes';
import { CompanyBadge, MmFourColorBar, renderMmText } from '../../components/MmBrand';
import { t } from '../../lib/i18n';

interface MandatoryPopupModalProps {
  notice: MandatoryNotice;
  lang: AppLanguage;
  onAcknowledge: (noticeId: string) => void;
}

/**
 * Mandatory confirmation popup required by M&M Connect:
 * Clean, angular, high-contrast #202328 header without gradients or glow effects.
 */
export default function MandatoryPopupModal({ notice, lang, onAcknowledge }: MandatoryPopupModalProps) {
  const isWarning = notice.type === 'warning';
  const isShift = notice.type === 'shift_change';
  const isReminder = notice.type === 'reminder';
  const typeLabel = isWarning
    ? t(lang, 'warningTag')
    : isReminder
      ? t(lang, 'reminderTag')
      : isShift
        ? t(lang, 'shiftChangeTag')
        : t(lang, 'announcementTag');

  return (
    <div
      className="ui-scrim"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mandatory-notice-title"
      style={{ zIndex: 1200 }}
    >
      <div
        className="ui-dialog"
        style={{
          maxWidth: 520,
          borderRadius: 20,
          border: '1px solid rgba(255, 255, 255, 0.14)',
        }}
      >
        <MmFourColorBar />
        <div
          className="ui-dialog-head"
          style={{
            background: isWarning
              ? 'linear-gradient(135deg, #3c0e0b 0%, #7a1c15 55%, #a63a2b 100%)'
              : 'linear-gradient(135deg, #1b1211 0%, #3a1d17 52%, #5c2b20 100%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            {isWarning || isShift ? (
              <AlertTriangle size={22} aria-hidden="true" style={{ marginTop: 2, flexShrink: 0, color: isWarning ? '#fc6a22' : undefined }} />
            ) : (
              <BellRing size={20} aria-hidden="true" style={{ marginTop: 2, flexShrink: 0 }} />
            )}
            <div>
              <h2 className="ui-dialog-title" id="mandatory-notice-title">
                {isWarning
                  ? lang === 'de'
                    ? 'Wichtige Warnung · Bitte bestätigen'
                    : 'Important Warning · Please Confirm'
                  : t(lang, 'mandatoryTitle')}
              </h2>
              <span style={{ display: 'inline-block', marginTop: 4, fontSize: 12, color: 'var(--ink-muted)' }}>
                {typeLabel} · {renderMmText(notice.createdBy)}
              </span>
            </div>
          </div>
          {notice.company && <CompanyBadge company={notice.company} short />}
        </div>

        <div className="ui-dialog-body">
          <h3 style={{ margin: 0, fontSize: 'var(--fs-display-sm)', fontWeight: 800, color: 'var(--text-strong)' }}>
            {renderMmText(notice.title)}
          </h3>
          <p style={{ margin: 0, color: 'var(--text-body)', lineHeight: 1.6 }}>
            {renderMmText(notice.body)}
          </p>

          <div className="ui-alert ui-alert--warning">
            <span>{t(lang, 'confirmHint')}</span>
          </div>

          <button
            type="button"
            className="btn btn--orange btn--lg btn--block"
            onClick={() => onAcknowledge(notice.id)}
          >
            <CheckCircle2 size={18} aria-hidden="true" />
            {t(lang, 'confirmRead')}
          </button>
        </div>
      </div>
    </div>
  );
}
