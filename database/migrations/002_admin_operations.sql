-- M&M Connect Operational & Admin Platform Tables (Migration 002)
-- Extends company_settings and company_notices, and adds shifts, shift_assignments,
-- availability_plans, time_entries, vacation_requests, and qr_checkins.

ALTER TABLE company_settings
  ADD COLUMN IF NOT EXISTS allow_self_registration BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS availability_locked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS availability_cutoff_day INTEGER NOT NULL DEFAULT 4 CHECK (availability_cutoff_day BETWEEN 0 AND 6),
  ADD COLUMN IF NOT EXISTS availability_cutoff_time TEXT NOT NULL DEFAULT '14:30';

UPDATE company_settings
SET departments = array_remove(departments, 'Hostess')
WHERE 'Hostess' = ANY(departments);

UPDATE users
SET departments = CASE
  WHEN array_length(array_remove(departments, 'Hostess'), 1) IS NULL THEN ARRAY['Service']::TEXT[]
  ELSE array_remove(departments, 'Hostess')
END
WHERE 'Hostess' = ANY(departments);

ALTER TABLE company_notices
  ADD COLUMN IF NOT EXISTS company TEXT NOT NULL DEFAULT 'all'
    CHECK (company IN ('all', 'management', 'catering', 'foodworks')),
  ADD COLUMN IF NOT EXISTS target_scope TEXT NOT NULL DEFAULT 'all'
    CHECK (target_scope IN ('all', 'staff', 'department')),
  ADD COLUMN IF NOT EXISTS target_user_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS target_departments TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE company_notices DROP CONSTRAINT IF EXISTS company_notices_type_check;
ALTER TABLE company_notices
  ADD CONSTRAINT company_notices_type_check
  CHECK (type IN ('shift_change', 'announcement', 'warning', 'reminder'));

CREATE TABLE IF NOT EXISTS shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company TEXT NOT NULL DEFAULT 'catering' CHECK (company IN ('management', 'catering', 'foodworks')),
  shift_date DATE NOT NULL,
  start_time TEXT NOT NULL,
  end_time_approx TEXT NOT NULL,
  client TEXT NOT NULL,
  location TEXT NOT NULL,
  maps_url TEXT NOT NULL DEFAULT '',
  contact_person TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL DEFAULT '',
  dress_code TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT 'Service',
  notes TEXT NOT NULL DEFAULT '',
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shifts_date ON shifts (shift_date DESC);

CREATE TABLE IF NOT EXISTS shift_assignments (
  shift_id UUID NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (shift_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_shift_assignments_user ON shift_assignments (user_id);

CREATE TABLE IF NOT EXISTS availability_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  available_dates TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  notes TEXT NOT NULL DEFAULT '',
  admin_unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, week_start)
);

CREATE INDEX IF NOT EXISTS idx_availability_week ON availability_plans (week_start);

CREATE TABLE IF NOT EXISTS time_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company TEXT CHECK (company IS NULL OR company IN ('management', 'catering', 'foodworks')),
  company_name TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT 'Service',
  work_date DATE NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  break_minutes INTEGER NOT NULL DEFAULT 0 CHECK (break_minutes >= 0 AND break_minutes <= 480),
  location TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved')),
  sent_to_company BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at TIMESTAMPTZ,
  approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_time_entries_user_date ON time_entries (user_id, work_date DESC);

CREATE TABLE IF NOT EXISTS vacation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  days INTEGER NOT NULL DEFAULT 1 CHECK (days >= 1),
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decision_note TEXT NOT NULL DEFAULT '',
  decided_by UUID REFERENCES users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vacation_requests_status ON vacation_requests (status, created_at DESC);

CREATE TABLE IF NOT EXISTS qr_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shift_id UUID REFERENCES shifts(id) ON DELETE SET NULL,
  verified_by UUID REFERENCES users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_checkins_verified_at ON qr_checkins (verified_at DESC);

CREATE TABLE IF NOT EXISTS worker_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'note' CHECK (category IN ('note', 'late_or_sick', 'shift_question', 'reminder')),
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  read_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_worker_messages_created_at ON worker_messages (created_at DESC);
