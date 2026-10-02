-- ==============================================================================
-- ClinicQ - Phase 4 Database Schema Migration
-- Migration: 0004_prediction.sql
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

-- 4. Cleanup: Drop legacy OTP table (Google Sign-In is now the sole customer auth path)
DROP TABLE IF EXISTS otp_codes;

-- 5. Helpful index for active waiting tokens
CREATE INDEX IF NOT EXISTS idx_tokens_waiting_date ON tokens(clinic_id, token_date, status, token_no) WHERE status = 'waiting';

/*
-- ==============================================================================
-- POST-DEPLOY MANUAL SETUP: pg_cron Safety Net
-- Run manually in Supabase SQL Editor once your deployed domain is known.
-- NOTE: Confirm pg_cron and pg_net are available on your Supabase plan before running.
-- ==============================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'check-leave-now',
  '* * * * *',
  $$ select net.http_post(
       url:='<YOUR_DEPLOYED_URL>/api/cron/check-leave-now',
       headers:='{"x-cron-secret":"<CRON_SECRET>"}'::jsonb
     ) $$
);
*/
