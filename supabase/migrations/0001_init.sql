-- ==============================================================================
-- ClinicQ - Phase 1 Database Schema Migration
-- Migration: 0001_init.sql
-- ==============================================================================

-- Enable UUID generation extension if not present
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- 1. ENUMS
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'transport_mode') THEN
    CREATE TYPE transport_mode AS ENUM ('walk', 'bike', 'car', 'public_transit');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'token_status') THEN
    CREATE TYPE token_status AS ENUM ('waiting', 'finished', 'cancelled', 'no_show');
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. TABLES
-- ------------------------------------------------------------------------------

-- Customers table
CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT UNIQUE NOT NULL,
  phone_verified BOOLEAN DEFAULT FALSE NOT NULL,
  transport_mode transport_mode NOT NULL,
  home_lat DOUBLE PRECISION NULL,
  home_lng DOUBLE PRECISION NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Clinics table
CREATE TABLE IF NOT EXISTS clinics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Clinic Sessions table (dynamic daily timings set by nurse, multiple sessions per day allowed)
CREATE TABLE IF NOT EXISTS clinic_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  session_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  CONSTRAINT clinic_sessions_valid_time_window CHECK (end_time > start_time)
);

-- Clinic Day Status table (one row per clinic per day for active operations)
CREATE TABLE IF NOT EXISTS clinic_day_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  status_date DATE NOT NULL,
  current_token_no INT NOT NULL DEFAULT 0,
  doctor_not_arrived BOOLEAN NOT NULL DEFAULT FALSE,
  avg_consult_minutes INT NOT NULL DEFAULT 10,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  CONSTRAINT clinic_day_status_clinic_date_unique UNIQUE (clinic_id, status_date),
  CONSTRAINT clinic_day_status_avg_consult_positive CHECK (avg_consult_minutes > 0)
);

-- Tokens table
CREATE TABLE IF NOT EXISTS tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  token_date DATE NOT NULL,
  token_no INT NOT NULL,
  status token_status NOT NULL DEFAULT 'waiting',
  predicted_serve_at TIMESTAMPTZ NULL,
  leave_by_at TIMESTAMPTZ NULL,
  leave_now BOOLEAN NOT NULL DEFAULT FALSE,
  prediction_updated_at TIMESTAMPTZ NULL,
  sms_sent_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  CONSTRAINT tokens_clinic_date_token_unique UNIQUE (clinic_id, token_date, token_no)
);

-- Consult Log table (tracks finished consult timestamps)
CREATE TABLE IF NOT EXISTS consult_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  token_date DATE NOT NULL,
  token_no INT NOT NULL,
  finished_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- OTP Codes table
CREATE TABLE IF NOT EXISTS otp_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- ------------------------------------------------------------------------------
-- 3. INDEXES
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_clinic_sessions_clinic_date ON clinic_sessions(clinic_id, session_date);
CREATE INDEX IF NOT EXISTS idx_clinic_day_status_clinic_date ON clinic_day_status(clinic_id, status_date);
CREATE INDEX IF NOT EXISTS idx_tokens_clinic_date ON tokens(clinic_id, token_date);
CREATE INDEX IF NOT EXISTS idx_tokens_customer_id ON tokens(customer_id);
CREATE INDEX IF NOT EXISTS idx_tokens_status ON tokens(clinic_id, token_date, status);
CREATE INDEX IF NOT EXISTS idx_consult_log_clinic_date ON consult_log(clinic_id, token_date);
CREATE INDEX IF NOT EXISTS idx_otp_codes_phone ON otp_codes(phone);
CREATE INDEX IF NOT EXISTS idx_otp_codes_expires_at ON otp_codes(expires_at);

-- ------------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS)
-- Enable RLS on all tables with NO public policies.
-- All access goes through server routes using the service-role key which bypasses RLS.
-- ------------------------------------------------------------------------------
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinic_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinic_day_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE consult_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE otp_codes ENABLE ROW LEVEL SECURITY;
