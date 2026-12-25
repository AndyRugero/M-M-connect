import { ExternalLink, MapPin, Navigation } from 'lucide-react';
import type { AppLanguage } from '@mm/shared';
import './LocationMapEmbed.css';

export function buildGoogleMapsSearchUrl(location: string): string {
  const q = location.trim() || 'Wien, Austria';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function buildGoogleMapsDirectionsUrl(location: string): string {
  const q = location.trim() || 'Wien, Austria';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;
}

export function buildGoogleMapsEmbedUrl(location: string, lang: AppLanguage): string {
  const q = location.trim() || 'Wien, Austria';
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&hl=${lang === 'de' ? 'de' : 'en'}&z=15&output=embed`;
}

interface LocationMapEmbedProps {
  location: string;
  lang: AppLanguage;
  compact?: boolean;
  label?: string;
}

export default function LocationMapEmbed({
  location,
  lang,
  compact = false,
  label,
}: LocationMapEmbedProps) {
  const cleanLocation = location.trim();
  if (!cleanLocation) return null;

  const embedSrc = buildGoogleMapsEmbedUrl(cleanLocation, lang);
  const searchUrl = buildGoogleMapsSearchUrl(cleanLocation);
  const directionsUrl = buildGoogleMapsDirectionsUrl(cleanLocation);

  return (
    <div className={`mm-real-map ${compact ? 'is-compact' : ''}`}>
      <div className="mm-real-map-bar">
        <span className="mm-real-map-address">
          <MapPin size={13} aria-hidden="true" />
          <span>{label || cleanLocation}</span>
        </span>
        <div className="mm-real-map-actions">
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--orange btn--sm"
          >
            <Navigation size={12} aria-hidden="true" />
            {lang === 'de' ? 'Route starten' : 'Directions'}
          </a>
          <a
            href={searchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--secondary btn--sm"
          >
            <ExternalLink size={12} aria-hidden="true" />
            Google Maps
          </a>
        </div>
      </div>

      <iframe
        className="mm-real-map-frame"
        title={`Google Maps: ${cleanLocation}`}
        src={embedSrc}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
      />
    </div>
  );
}
