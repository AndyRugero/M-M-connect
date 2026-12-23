-- M&M Connect Initial Schema: Authentication, RBAC/Admin, 2FA/QR, Settings & Audit Logs
-- Catering operational tables (shifts, time_entries, vacations) can be added in subsequent migrations.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('admin', 'staff')),
  departments TEXT[] NOT NULL DEFAULT ARRAY['Service']::TEXT[],
  preferred_language TEXT NOT NULL DEFAULT 'de' CHECK (preferred_language IN ('de', 'en')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  two_factor_secret TEXT,
  two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  qr_token_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username));

CREATE TABLE IF NOT EXISTS company_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name TEXT NOT NULL DEFAULT 'M&M Connect',
  hours_report_email TEXT NOT NULL DEFAULT 'stunden@m-m.co.at',
  logo_url TEXT NOT NULL DEFAULT '/brand/MM_Connect_Logo_weiss.svg',
  departments TEXT[] NOT NULL DEFAULT ARRAY[
    'Abwasch',
    'Service',
    'Küchenhilfe',
    'Koch',
    'Logistik',
    'Büro',
    'Hostess',
    'Garderobe'
  ]::TEXT[],
  dress_code_templates TEXT[] NOT NULL DEFAULT ARRAY[
    'Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe',
    'Komplett Schwarz (Service-Uniform, gepflegte Schuhe)',
    'Kochjacke weiß, Sicherheitsschuhe, Schürze',
    'M&M Polo-Shirt, Arbeitshose, Sicherheitsschuhe (Logistik)',
    'Business Elegant (Anzug / Kostüm, Hostess)'
  ]::TEXT[],
  auto_send_monthly_hours BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO company_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS company_notices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'announcement' CHECK (type IN ('shift_change', 'announcement')),
  mandatory_popup BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notice_acknowledgements (
  notice_id UUID NOT NULL REFERENCES company_notices(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (notice_id, user_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  ip_address TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs (timestamp DESC);

