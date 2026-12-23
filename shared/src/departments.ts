export const DEFAULT_DEPARTMENTS = [
  'Abwasch',
  'Service',
  'Küchenhilfe',
  'Koch',
  'Logistik',
  'Büro',
  'Hostess',
  'Garderobe',
] as const;

export type Department = (typeof DEFAULT_DEPARTMENTS)[number] | string;

export const DEPARTMENT_LABELS_EN: Record<string, string> = {
  Abwasch: 'Dishwashing',
  Service: 'Service',
  Küchenhilfe: 'Kitchen Assistant',
  Koch: 'Chef',
  Logistik: 'Logistics',
  Büro: 'Office',
  Hostess: 'Hostess',
  Garderobe: 'Cloakroom',
};

export const DEFAULT_DRESS_CODES = [
  'Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe',
  'Komplett Schwarz (Service-Uniform, gepflegte Schuhe)',
  'Kochjacke weiß, Sicherheitsschuhe, Schürze',
  'M&M Polo-Shirt, Arbeitshose, Sicherheitsschuhe (Logistik)',
  'Business Elegant (Anzug / Kostüm, Hostess)',
] as const;

export type AppLanguage = 'de' | 'en';
export type UserRole = 'admin' | 'staff';

