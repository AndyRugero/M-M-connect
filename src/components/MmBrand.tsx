import { Fragment, type ReactNode } from 'react';
import { MM_COMPANIES, type MmCompanyId } from '../types/mmTypes';

/**
 * Formats any text containing "M&M" so that the "&" is scaled to ~70% (0.7em),
 * as specified in Design-Handbuch_MM_Connect.pdf ("Das „&“ in M&M ist auf ca. 70 %
 * verkleinert, überall dort, wo M&M groß steht. Dieses Detail ist uns wichtig.").
 */
export function renderMmText(node: ReactNode): ReactNode {
  if (typeof node !== 'string') return node;
  if (!node.includes('M&M')) return node;

  const parts = node.split('M&M');
  return parts.map((part, idx) => (
    <Fragment key={idx}>
      {idx > 0 && (
        <>
          M<span className="mm-amp">&amp;</span>M
        </>
      )}
      {part}
    </Fragment>
  ));
}

interface CompanyBadgeProps {
  company?: MmCompanyId;
  short?: boolean;
}

/**
 * Renders an angular company badge in the official Firmenfarbe with exact contrast rules:
 * - M&M Management GmbH: #2F5D6B, white text
 * - M&M Catering GmbH:   #B8553A, bold white text
 * - M&M Foodworks:       #FC6A22, dark #202328 text (never white)
 */
export function CompanyBadge({ company = 'catering', short = false }: CompanyBadgeProps) {
  const meta = MM_COMPANIES[company] ?? MM_COMPANIES.catering;
  const label = short ? meta.shortName : meta.name;
  return (
    <span className={`mm-company-badge mm-company-badge--${meta.id}`}>
      {renderMmText(label)}
    </span>
  );
}

/** Four-segment group color bar matching the official M&M Connect logo bar. */
export function MmFourColorBar() {
  return (
    <div className="mm-four-color-bar" aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}
