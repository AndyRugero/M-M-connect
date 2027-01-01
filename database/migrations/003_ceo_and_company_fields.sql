-- M&M Connect Migration 003: CEO Locked Role, Shift Task/Warning Fields & Email Default
-- Safe and idempotent for Neon PostgreSQL & local PostgreSQL deployments.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS role_locked BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE shifts
  ADD COLUMN IF NOT EXISTS special_task TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS warning_note TEXT NOT NULL DEFAULT '';

-- Ensure hours report email is set to personal@m-m.co.at
ALTER TABLE company_settings
  ALTER COLUMN hours_report_email SET DEFAULT 'personal@m-m.co.at';

UPDATE company_settings
SET hours_report_email = 'personal@m-m.co.at',
    updated_at = NOW()
WHERE id = 1 AND (hours_report_email IS NULL OR TRIM(hours_report_email) = '');

-- Track applied SQL migrations cleanly
CREATE TABLE IF NOT EXISTS schema_migrations (
  filename TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
