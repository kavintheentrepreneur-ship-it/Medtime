-- ==============================================================================
-- ClinicQ - Phase 4 Database Schema Migration
-- Migration: 0003_prediction.sql
-- ==============================================================================

-- 1. Add fcm_token column to customers (for push notifications)
ALTER TABLE customers ADD COLUMN IF NOT EXISTS fcm_token TEXT NULL;

-- 2. Add prediction columns to tokens
ALTER TABLE tokens ADD COLUMN IF NOT EXISTS travel_minutes_cached INT NULL;
ALTER TABLE tokens ADD COLUMN IF NOT EXISTS prediction_source TEXT NULL;
ALTER TABLE tokens ADD COLUMN IF NOT EXISTS last_notified_leave_by_at TIMESTAMPTZ NULL;
ALTER TABLE tokens ADD COLUMN IF NOT EXISTS last_notified_leave_now BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Add check constraint for prediction_source
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'tokens_prediction_source_check'
  ) THEN
    ALTER TABLE tokens ADD CONSTRAINT tokens_prediction_source_check
      CHECK (prediction_source IS NULL OR prediction_source IN ('gemini','fallback'));
  END IF;
END $$;

-- 4. Drop phone UNIQUE constraint (phone is optional now, Google Auth is primary)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'customers_phone_key'
  ) THEN
    ALTER TABLE customers DROP CONSTRAINT customers_phone_key;
  END IF;
END $$;

-- 5. Make phone nullable (it already was in practice, just ensure the column allows NULL)
ALTER TABLE customers ALTER COLUMN phone DROP NOT NULL;

-- 6. Drop legacy OTP table
DROP TABLE IF EXISTS otp_codes;

-- 7. Index for fcm_token lookups
CREATE INDEX IF NOT EXISTS idx_customers_fcm_token ON customers(fcm_token) WHERE fcm_token IS NOT NULL;

-- 8. Index for prediction sweep queries (leave-now cron)
CREATE INDEX IF NOT EXISTS idx_tokens_waiting_date ON tokens(token_date, status) WHERE status = 'waiting';
