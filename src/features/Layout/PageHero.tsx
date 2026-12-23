import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { renderMmText } from '../../components/MmBrand';
import './PageHero.css';

export interface HeroTab<T extends string> {
  id: T;
  label: string;
  icon?: LucideIcon;
}

export interface HeroStat {
  label: string;
  value: number | string;
  suffix?: string;
  icon?: ReactNode;
}

interface PageHeroProps<T extends string> {
  title: string;
  eyebrow?: ReactNode;
  context?: ReactNode;
  actions?: ReactNode;
  stats?: HeroStat[];
  tabs?: HeroTab<T>[];
  activeTab?: T;
  onTab?: (tab: T) => void;
  tabsLabel?: string;
  variant?: 'default' | 'compact';
}

/**
 * M&M Connect PageHero:
 * Clean #F4F4F2 light-gray surface, 4-color M&M group bar, ExtraBold Montserrat title
 * with 70% "&" scaling in M&M, flat KPI tiles, and angular tabs.
 */
export default function PageHero<T extends string>({
  title,
  eyebrow,
  context,
  actions,
  stats,
  tabs,
  activeTab,
  onTab,
  tabsLabel,
  variant = 'default',
}: PageHeroProps<T>) {
  const classes = ['page-hero', `page-hero--${variant}`, tabs?.length ? 'has-tabs' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <header className={classes}>
      <div className="page-hero-bar" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>

      <div className="page-hero-main">
        <div className="page-hero-text">
          {eyebrow && <span className="page-hero-eyebrow">{renderMmText(eyebrow)}</span>}
          <h1 className="page-hero-title">{renderMmText(title)}</h1>
          {context && <div className="page-hero-context">{context}</div>}
        </div>
        {actions && <div className="page-hero-actions">{actions}</div>}
      </div>

      {stats && stats.length > 0 && (
        <dl className="page-hero-stats">
          {stats.map((stat) => (
            <div key={stat.label} className="page-hero-stat">
              <dt>
                {stat.icon && <span className="page-hero-stat-icon">{stat.icon}</span>}
                <span className="page-hero-stat-label">{stat.label}</span>
              </dt>
              <dd>{`${stat.value}${stat.suffix ?? ''}`}</dd>
            </div>
          ))}
        </dl>
      )}

      {tabs && tabs.length > 0 && (
        <div className="page-hero-tabs" role="tablist" aria-label={tabsLabel ?? `${title} sections`}>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => onTab?.(tab.id)}
              >
                {Icon && <Icon size={16} aria-hidden="true" />}
                {tab.label}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
}
