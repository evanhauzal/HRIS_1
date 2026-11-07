-- BAutomate HRIS Lite — skema inti (PostgreSQL)

CREATE TABLE IF NOT EXISTS employees (
  id              text PRIMARY KEY,
  name            text NOT NULL,
  position        text NOT NULL,
  department      text NOT NULL,
  email           text NOT NULL,
  phone           text NOT NULL DEFAULT '',
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  employment_type text NOT NULL DEFAULT 'Tetap',
  join_date       date NOT NULL,
  basic_salary    numeric(14, 2) NOT NULL DEFAULT 0,
  allowances      jsonb NOT NULL DEFAULT '[]'::jsonb,
  bank_account    text NOT NULL DEFAULT '',
  bank_name       text NOT NULL DEFAULT '',
  gender          text NOT NULL DEFAULT 'L' CHECK (gender IN ('L', 'P')),
  address         text NOT NULL DEFAULT '',
  photo_seed      text NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_employees_department ON employees (department);
CREATE INDEX IF NOT EXISTS idx_employees_status ON employees (status);

CREATE TABLE IF NOT EXISTS users (
  id            text PRIMARY KEY,
  employee_id   text NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  name          text NOT NULL,
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role          text NOT NULL CHECK (role IN ('admin', 'manager', 'employee')),
  position      text NOT NULL DEFAULT '',
  department    text NOT NULL DEFAULT '',
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens (user_id);

CREATE TABLE IF NOT EXISTS attendance (
  id                text PRIMARY KEY,
  employee_id       text NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  date              date NOT NULL,
  check_in          timestamptz,
  check_out         timestamptz,
  status            text NOT NULL CHECK (status IN ('hadir', 'terlambat', 'izin', 'sakit', 'alpha')),
  work_minutes      integer NOT NULL DEFAULT 0,
  overtime_minutes  integer NOT NULL DEFAULT 0,
  location          text,
  latitude          double precision,
  longitude         double precision,
  distance_meters   double precision,
  selfie_photo      text,
  is_mock_location  boolean NOT NULL DEFAULT false,
  note              text,
  approved          boolean,
  approved_by       text,
  approved_at       timestamptz,
  corrected         boolean NOT NULL DEFAULT false,
  corrected_by      text,
  corrected_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance (date);
CREATE INDEX IF NOT EXISTS idx_attendance_employee_date ON attendance (employee_id, date);

CREATE TABLE IF NOT EXISTS payroll_runs (
  id           text PRIMARY KEY,
  period       text NOT NULL UNIQUE,
  status       text NOT NULL CHECK (status IN ('draft', 'reviewed', 'processed', 'paid')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  paid_at      timestamptz,
  processed_by text
);

CREATE TABLE IF NOT EXISTS payroll_lines (
  run_id              text NOT NULL REFERENCES payroll_runs (id) ON DELETE CASCADE,
  employee_id         text NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  basic_salary        numeric(14, 2) NOT NULL DEFAULT 0,
  allowances          jsonb NOT NULL DEFAULT '[]'::jsonb,
  overtime_hours      numeric(8, 2) NOT NULL DEFAULT 0,
  overtime_amount     numeric(14, 2) NOT NULL DEFAULT 0,
  bonus               numeric(14, 2) NOT NULL DEFAULT 0,
  deductions          jsonb NOT NULL DEFAULT '[]'::jsonb,
  gross               numeric(14, 2) NOT NULL DEFAULT 0,
  net                 numeric(14, 2) NOT NULL DEFAULT 0,
  attendance_deduction numeric(14, 2) NOT NULL DEFAULT 0,
  PRIMARY KEY (run_id, employee_id)
);

CREATE TABLE IF NOT EXISTS company_profile (
  id          integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  name        text NOT NULL,
  legal_name  text NOT NULL,
  logo        text,
  address     text NOT NULL DEFAULT '',
  city        text NOT NULL DEFAULT '',
  phone       text NOT NULL DEFAULT '',
  email                 text NOT NULL DEFAULT '',
  website               text NOT NULL DEFAULT '',
  office_latitude       double precision DEFAULT -6.20880,
  office_longitude      double precision DEFAULT 106.84560,
  office_radius_meters  integer DEFAULT 50,
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS work_schedule (
  id             integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  working_days   integer[] NOT NULL DEFAULT '{1,2,3,4,5}',
  check_in       text NOT NULL DEFAULT '08:00',
  check_out      text NOT NULL DEFAULT '17:00',
  late_threshold text NOT NULL DEFAULT '08:00',
  break_minutes  integer NOT NULL DEFAULT 60,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payroll_config (
  id                          integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  overtime_hourly             numeric(14, 2) NOT NULL DEFAULT 0,
  late_deduction_per_hour     numeric(14, 2) NOT NULL DEFAULT 0,
  alpha_deduction_per_day     numeric(14, 2) NOT NULL DEFAULT 0,
  bpjs_kesehatan_rate         numeric(6, 3) NOT NULL DEFAULT 0,
  bpjs_ketenagakerjaan_rate   numeric(6, 3) NOT NULL DEFAULT 0,
  pph21_rate                  numeric(6, 3) NOT NULL DEFAULT 0,
  pph21_threshold             numeric(14, 2) NOT NULL DEFAULT 0,
  updated_at                  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id     serial PRIMARY KEY,
  at     timestamptz NOT NULL DEFAULT now(),
  actor  text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  detail text NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log (at DESC);
