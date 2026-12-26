import type { MmCompanyId } from '../types/mmTypes';

export interface KundenDirectoryEntry {
  /** Kunden- / Projektname (erscheint im Scroll-Auswahlfeld) */
  client: string;
  /** Passende Adresse / Einsatzstandort (wird automatisch ins Standort-Feld übernommen) */
  address: string;
  /** Zugehöriger M&M Unternehmensbereich */
  company: MmCompanyId;
  /** Übergeordneter Kundenname (falls ein Kunde mehrere Standorte hat) */
  parentCustomer?: string;
  /** Standort-spezifische Abteilungen / Einsatzbereiche (z.B. Warme Küche, Halal, Patisserie, Pre-Cut) */
  abteilungen?: string[];
}

/**
 * M&M Connect — Vollständige Kunden- und Standortliste
 * Importiert aus: MM_Kunden_und_Einsatzstandorte (2) (1).xlsx
 * (54 Kunden, 88 Standorte + 23 Kunden mit offenem Standort)
 *
 * So fügst du später weitere Kunden oder Adressen hinzu:
 * Einfach eine neue Zeile im Format:
 *   { client: 'Kundenname', address: 'Straße, PLZ Ort', company: 'catering' },
 * eintragen (company: 'management' | 'catering' | 'foodworks').
 */
export const KUNDEN_DIRECTORY: KundenDirectoryEntry[] = [
  // ==================== M&M INTERN ====================
  { client: 'M&M Catering GmbH', address: 'Marktstraße 5, 2331 Vösendorf', company: 'catering' },

  // ==================== MM MANAGEMENT (K001–K016 · 55 Standorte) ====================
  { client: 'Clarion Hotel Vienna South', address: 'Clarion Hotel Vienna South, Wien', company: 'management' },
  { client: 'Cuisino Betriebs GmbH · Casino Baden', address: 'Casino Baden, Baden', company: 'management', parentCustomer: 'Cuisino Betriebs GmbH' },

  // DoN (K003 · 29 Standorte)
  { client: 'DoN · Am Cobenzl', address: 'Am Cobenzl, Wien', company: 'management', parentCustomer: 'DoN', abteilungen: ['Gartensalon', 'Panoramaloft', 'Rondell', 'Weitsicht', 'Weitsicht – Produktion'] },
  { client: 'DoN · Belvedere 21 – Lucy Bar', address: 'Belvedere 21 – Lucy Bar, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Burgtheater', address: 'Burgtheater, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Börsensäle', address: 'Börsensäle, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Congress Innsbruck', address: 'Congress Innsbruck, Innsbruck', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · DC Tower', address: 'DC Tower, Wien', company: 'management', parentCustomer: 'DoN', abteilungen: ['Catering', 'Küche', 'Produktion', 'RUN'] },
  { client: 'DoN · EuroPlaza', address: 'EuroPlaza, Wien', company: 'management', parentCustomer: 'DoN', abteilungen: ['Catering'] },
  { client: 'DoN · Flughafen Schweiz', address: 'Flughafen Schweiz, Schweiz', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Flughafen Wien', address: 'Flughafen Wien', company: 'management', parentCustomer: 'DoN', abteilungen: ['GAC VIP Terminal', 'Sky/OS Lounge', 'T2/T3'] },
  { client: 'DoN · Gloriette Wien', address: 'Gloriette Wien, Wien', company: 'management', parentCustomer: 'DoN', abteilungen: ['Catering'] },
  { client: 'DoN · JVI', address: 'JVI, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Kasino am Schwarzenbergplatz', address: 'Kasino am Schwarzenbergplatz, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Kitzbühel – Romy Gala', address: 'Kitzbühel – Romy Gala, Kitzbühel', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · LKW Walter', address: 'LKW Walter, Wiener Neudorf', company: 'management', parentCustomer: 'DoN', abteilungen: ['Academy', 'Betriebskantine – Küche'] },
  { client: 'DoN · MAK', address: 'MAK, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Messe Innsbruck', address: 'Messe Innsbruck, Innsbruck', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · MQ Libelle', address: 'MQ Libelle, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Oberes Belvedere', address: 'Oberes Belvedere, Wien', company: 'management', parentCustomer: 'DoN', abteilungen: ['Schlosscafé'] },
  { client: 'DoN · Obersiebenbrunn', address: 'Obersiebenbrunn', company: 'management', parentCustomer: 'DoN', abteilungen: ['CGC Catering'] },
  { client: 'DoN · OPEC', address: 'OPEC, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Ottakringer Brauerei', address: 'Ottakringer Brauerei, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Palais Niederösterreich', address: 'Palais Niederösterreich, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Restaurant Amador', address: 'Restaurant Amador, Wien', company: 'management', parentCustomer: 'DoN', abteilungen: ['Catering'] },
  { client: 'DoN · Staatsoper Wien', address: 'Staatsoper Wien, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Theater an der Wien', address: 'Theater an der Wien, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Unteres Belvedere – Parkcafé', address: 'Unteres Belvedere – Parkcafé, Wien', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Villa Tugendhat', address: 'Villa Tugendhat', company: 'management', parentCustomer: 'DoN' },
  { client: 'DoN · Walters Restaurant', address: 'Walters Restaurant, Wien', company: 'management', parentCustomer: 'DoN', abteilungen: ['Catering', 'Service/Küche', 'ÖBB-/Flughafenproduktion'] },
  { client: 'DoN · Westlicht', address: 'Westlicht, Wien', company: 'management', parentCustomer: 'DoN' },

  { client: 'Donauturm Restaurant', address: 'Donauturm Restaurant, Wien', company: 'management' },

  // ISS Food Services GmbH (K005 · 5 Standorte)
  { client: 'ISS Food Services GmbH · Best Secret', address: 'Best Secret, 2331 Vösendorf', company: 'management', parentCustomer: 'ISS Food Services GmbH' },
  { client: 'ISS Food Services GmbH · Compact Electric', address: 'Compact Electric', company: 'management', parentCustomer: 'ISS Food Services GmbH' },
  { client: 'ISS Food Services GmbH · Knorr-Bremse', address: 'Knorr-Bremse', company: 'management', parentCustomer: 'ISS Food Services GmbH' },
  { client: 'ISS Food Services GmbH · Lassallestraße', address: 'Lassallestraße, Wien', company: 'management', parentCustomer: 'ISS Food Services GmbH' },
  { client: 'ISS Food Services GmbH · Novomatic', address: 'Novomatic', company: 'management', parentCustomer: 'ISS Food Services GmbH' },

  { client: 'Litus Event GmbH · Naturhistorisches Museum', address: 'Naturhistorisches Museum, Wien', company: 'management', parentCustomer: 'Litus Event GmbH' },

  // Litus Group (K007 · 4 Standorte)
  { client: 'Litus Group · Augenweide', address: 'Augenweide, Wien', company: 'management', parentCustomer: 'Litus Group' },
  { client: 'Litus Group · Blumenwiese', address: 'Blumenwiese, Wien', company: 'management', parentCustomer: 'Litus Group' },
  { client: 'Litus Group · Freiherz', address: 'Freiherz, Wien', company: 'management', parentCustomer: 'Litus Group' },
  { client: 'Litus Group · Otto will Meer', address: 'Otto will Meer, Wien', company: 'management', parentCustomer: 'Litus Group' },

  // Motto Catering (K008 · 3 Standorte)
  { client: 'Motto Catering · ACV', address: 'Austria Center Vienna (ACV), Wien', company: 'management', parentCustomer: 'Motto Catering', abteilungen: ['Warme Küche – Produktion', 'Kalte Küche – Produktion', 'PAT – Produktion', 'Abwasch', 'Lager – Produktion', 'Logistik/Fahrer', 'VA/Küche'] },
  { client: 'Motto Catering · Hofburg', address: 'Hofburg, Wien', company: 'management', parentCustomer: 'Motto Catering', abteilungen: ['Catering'] },
  { client: 'Motto Catering · Orangerie Schönbrunn', address: 'Orangerie Schönbrunn, Wien', company: 'management', parentCustomer: 'Motto Catering', abteilungen: ['Catering'] },

  // Rainer Hotel Management GmbH (K009 · 3 Standorte)
  { client: 'Rainer Hotel Management GmbH · RHM 1100', address: 'RHM 1100, Wien 1100', company: 'management', parentCustomer: 'Rainer Hotel Management GmbH' },
  { client: 'Rainer Hotel Management GmbH · RHM 1170', address: 'RHM 1170, Wien 1170', company: 'management', parentCustomer: 'Rainer Hotel Management GmbH' },
  { client: 'Rainer Hotel Management GmbH · RHM 21', address: 'RHM 21, Wien', company: 'management', parentCustomer: 'Rainer Hotel Management GmbH' },

  { client: 'Restaurant Amador', address: 'Restaurant Amador, Wien', company: 'management' },
  { client: 'Restaurant Salon Albert', address: 'Restaurant Salon Albert, Wien', company: 'management' },
  { client: 'Restaurant zum Gogosch', address: 'Restaurant zum Gogosch', company: 'management' },
  { client: 'SHI Group · Gloriette Wien', address: 'Gloriette Wien, Wien', company: 'management', parentCustomer: 'SHI Group' },
  { client: 'Strandhotel Weissensee', address: 'Strandhotel Weissensee, Weissensee', company: 'management' },
  { client: 'Tauroa Spielberg GmbH · Hofwirt Seckau', address: 'Hofwirt Seckau, Seckau', company: 'management', parentCustomer: 'Tauroa Spielberg GmbH' },
  { client: 'TopGolf Wien', address: 'TopGolf Wien, Brunn am Gebirge', company: 'management' },

  // ==================== MM CATERING (K017–K053 · 29 Standorte + 23 Kunden Standort offen) ====================
  { client: 'Abu Dhabi Music Foundation · Botschaft VAE', address: 'Botschaft Vereinigte Arabische Emirate, Wien', company: 'catering', parentCustomer: 'Abu Dhabi Music Foundation' },
  { client: 'Adina Hotels Vienna Two GmbH', address: 'Adina Hotels Vienna Two, Wien', company: 'catering' },

  // DO & CO (K027 · 16 Standorte)
  { client: 'DO & CO · AKH Henry', address: 'AKH Henry, Wien', company: 'catering', parentCustomer: 'DO & CO' },
  { client: 'DO & CO · Albertina', address: 'Albertina, Wien', company: 'catering', parentCustomer: 'DO & CO' },
  { client: 'DO & CO · BDO', address: 'BDO, Wien', company: 'catering', parentCustomer: 'DO & CO' },
  { client: 'DO & CO · Demel', address: 'Demel, Wien', company: 'catering', parentCustomer: 'DO & CO' },
  { client: 'DO & CO · DMG (Dampfmühlgasse)', address: 'Dampfmühlgasse 5, 1110 Wien', company: 'catering', parentCustomer: 'DO & CO', abteilungen: ['Warme Küche', 'Halal', 'Patisserie / Bäckerei', 'Pre-Cut', 'Kalte Küche', 'Produktion', 'Abwasch', 'Dispatch/ALO', 'FMA Rezeption', 'GKC', 'GKH'] },
  { client: 'DO & CO · FC Red Bull Salzburg', address: 'FC Red Bull Salzburg, Salzburg', company: 'catering', parentCustomer: 'DO & CO' },
  { client: 'DO & CO · Flughafen Salzburg', address: 'Flughafen Salzburg, Salzburg', company: 'catering', parentCustomer: 'DO & CO' },
  { client: 'DO & CO · Haas Haus Wien', address: 'Haas Haus Wien, Wien', company: 'catering', parentCustomer: 'DO & CO' },
  { client: 'DO & CO · Hangar 7', address: 'Hangar 7, Salzburg', company: 'catering', parentCustomer: 'DO & CO' },
  { client: 'DO & CO · Mahlerstraße 9', address: 'Mahlerstraße 9, 1010 Wien', company: 'catering', parentCustomer: 'DO & CO' },
  { client: 'DO & CO · OPR', address: 'OPR, Wien', company: 'catering', parentCustomer: 'DO & CO' },
  { client: 'DO & CO · Red Bull Base Elsbethen', address: 'Red Bull Base Elsbethen, Elsbethen', company: 'catering', parentCustomer: 'DO & CO', abteilungen: ['Kantine'] },
  { client: 'DO & CO · Red Bull Krieau', address: 'Red Bull Krieau, Wien', company: 'catering', parentCustomer: 'DO & CO' },
  { client: 'DO & CO · Spielberg', address: 'Spielberg', company: 'catering', parentCustomer: 'DO & CO', abteilungen: ['Event'] },
  { client: 'DO & CO · Stadthalle Wien', address: 'Stadthalle Wien, Wien', company: 'catering', parentCustomer: 'DO & CO', abteilungen: ['EBO'] },
  { client: 'DO & CO · UNIQA Tower Wien', address: 'UNIQA Tower Wien, Wien', company: 'catering', parentCustomer: 'DO & CO', abteilungen: ['Küche', 'Service'] },

  { client: 'Erste Bank AG · Flyeralarm Lounge Wien', address: 'Flyeralarm Lounge Wien, Wien', company: 'catering', parentCustomer: 'Erste Bank AG' },
  { client: 'Fontana Restaurant GmbH', address: 'Fontana Restaurant', company: 'catering' },
  { client: 'Gasthaus Ziegelwerk', address: 'Gasthaus Ziegelwerk', company: 'catering' },
  { client: 'HTL Mödling · Schulball', address: 'HTL Mödling, Mödling', company: 'catering', parentCustomer: 'HTL Mödling', abteilungen: ['Catering'] },
  { client: 'Leila Cornips · Universität Wien', address: 'Universität Wien, Wien', company: 'catering', parentCustomer: 'Leila Cornips', abteilungen: ['Tageskonferenz'] },
  { client: 'MiniBären Kinderkrippe', address: 'MiniBären Kinderkrippe', company: 'catering', abteilungen: ['Betriebsverpflegung'] },
  { client: 'Passion4sports GmbH · Flyeralarm Lounge Wien', address: 'Flyeralarm Lounge Wien, Wien', company: 'catering', parentCustomer: 'Passion4sports GmbH' },
  { client: 'SCM-Network · WU Wien', address: 'WU Wien, Wien', company: 'catering', parentCustomer: 'SCM-Network' },
  { client: 'Systemair · Flyeralarm Lounge Wien', address: 'Flyeralarm Lounge Wien, Wien', company: 'catering', parentCustomer: 'Systemair' },
  { client: 'Talentegarten Mödling', address: 'Talentegarten Mödling, Mödling', company: 'catering', abteilungen: ['Betriebsverpflegung'] },
  { client: 'Volkstheater GmbH · Volkstheater', address: 'Volkstheater, Wien', company: 'catering', parentCustomer: 'Volkstheater GmbH' },

  // MM Catering — Kunden mit offenem Standort (Adressen kannst du hier jederzeit nachtragen)
  { client: 'Abacus Consulting', address: '', company: 'catering' },
  { client: 'Able Catering GbR – Josef Able & Söhne', address: '', company: 'catering' },
  { client: 'AD Personal e.U.', address: '', company: 'catering' },
  { client: 'AURA Group', address: '', company: 'catering' },
  { client: 'BrandTrust Austria GmbH', address: '', company: 'catering' },
  { client: 'Comecer', address: '', company: 'catering' },
  { client: 'Currycom communication partners GmbH', address: '', company: 'catering' },
  { client: 'CWS Hygiene Österreich GmbH', address: '', company: 'catering' },
  { client: 'Doni Dach GmbH', address: '', company: 'catering' },
  { client: 'Fürst – Art', address: '', company: 'catering' },
  { client: 'Glanzverleih GmbH', address: '', company: 'catering' },
  { client: 'Heat Holding', address: '', company: 'catering' },
  { client: 'HRWorks', address: '', company: 'catering' },
  { client: 'Istvan Gyanti', address: '', company: 'catering' },
  { client: 'Kalt-Warm-Süß – Krötz Walter & Sohn GmbH', address: '', company: 'catering' },
  { client: 'msg life Austria Ges.m.b.H.', address: '', company: 'catering' },
  { client: 'SHV – Heinz Schanta', address: '', company: 'catering' },
  { client: 'Simon Kucher', address: '', company: 'catering' },
  { client: 'TERUMO Deutschland GmbH', address: '', company: 'catering' },
  { client: 'TON Österreich GmbH', address: '', company: 'catering' },
  { client: 'WMF in Österreich GmbH', address: '', company: 'catering' },
  { client: 'Xocolat Schokoladenkontor e.U.', address: '', company: 'catering' },
  { client: 'zerothird GmbH', address: '', company: 'catering' },

  // ==================== M&M FOODWORKS (K054 · 4 eigene Betriebsstandorte) ====================
  { client: 'M&M Foodworks · HTL Wien Kantine', address: 'HTL Wien Kantine, Wien', company: 'foodworks', parentCustomer: 'M&M Foodworks' },
  { client: 'M&M Foodworks · HAK Baden Kantine', address: 'HAK Baden Kantine, Baden', company: 'foodworks', parentCustomer: 'M&M Foodworks' },
  { client: 'M&M Foodworks · TFZ Kantine', address: 'TFZ Kantine, Wiener Neustadt', company: 'foodworks', parentCustomer: 'M&M Foodworks' },
  { client: 'M&M Foodworks · Coffee Atelier Vienna', address: 'Coffee Atelier Vienna, Wien', company: 'foodworks', parentCustomer: 'M&M Foodworks' },
];

/** Flache Liste aller Kundennamen */
export const KUNDEN_LIST: string[] = KUNDEN_DIRECTORY.map((entry) => entry.client);

/** Eindeutige Liste aller bekannten Adressen / Einsatzstandorte */
export const STANDORTE_LIST: string[] = Array.from(
  new Set(KUNDEN_DIRECTORY.map((e) => e.address.trim()).filter(Boolean))
);

/** Findet den passenden Eintrag (inkl. Adresse & Firma) zu einem Kundennamen */
export function findKundenEntry(clientName: string): KundenDirectoryEntry | undefined {
  const key = (clientName || '').trim().toLowerCase();
  if (!key) return undefined;
  return KUNDEN_DIRECTORY.find((entry) => entry.client.toLowerCase() === key);
}

/** Gibt die passende Adresse für einen Kunden zurück (oder '' wenn Standort offen) */
export function findAddressForKunde(clientName: string): string {
  return findKundenEntry(clientName)?.address ?? '';
}

/** Allgemeine Standard-Abteilungen (inkl. Küche, Halal, Patisserie, Pre-Cut) */
export const GENERAL_ABTEILUNGEN: string[] = [
  'Warme Küche',
  'Kalte Küche',
  'Halal',
  'Patisserie / Bäckerei',
  'Pre-Cut',
  'Produktion',
  'Service',
  'Koch',
  'Küchenhilfe',
  'Abwasch',
  'Logistik',
  'Garderobe',
  'Büro',
];

/** Liefert zuerst die standort-spezifischen Abteilungen des Kunden und danach alle Standard-Abteilungen */
export function getAbteilungenForKunde(
  clientName: string,
  extraDepts: string[] = []
): { venueSpecific: string[]; general: string[] } {
  const entry = findKundenEntry(clientName);
  const venueSpecific = entry?.abteilungen ? [...entry.abteilungen] : [];
  const seen = new Set(venueSpecific.map((d) => d.toLowerCase()));
  const general: string[] = [];
  for (const d of [...GENERAL_ABTEILUNGEN, ...extraDepts]) {
    const clean = d.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    general.push(clean);
  }
  return { venueSpecific, general };
}
