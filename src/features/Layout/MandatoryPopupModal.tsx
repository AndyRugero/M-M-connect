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
            background: 'linear-gradient(135deg, #1d3c47 0%, #26505e 60%, #1e4d47 100%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            {notice.type === 'shift_change' ? (
              <AlertTriangle size={20} aria-hidden="true" style={{ marginTop: 2, flexShrink: 0 }} />
            ) : (
              <BellRing size={20} aria-hidden="true" style={{ marginTop: 2, flexShrink: 0 }} />
            )}
            <div>
              <h2 className="ui-dialog-title" id="mandatory-notice-title">
                {t(lang, 'mandatoryTitle')}
              </h2>
              <span style={{ display: 'inline-block', marginTop: 4, fontSize: 12, color: 'var(--ink-muted)' }}>
                {notice.type === 'shift_change' ? t(lang, 'shiftChangeTag') : t(lang, 'announcementTag')} · {renderMmText(notice.createdBy)}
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
