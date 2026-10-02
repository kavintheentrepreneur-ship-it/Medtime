-- ==============================================================================
-- ClinicQ - Phase 2 Database Schema Migration
-- Migration: 0002_booking.sql
-- ==============================================================================

-- 1. Partial unique index: A customer can have only one token with status 'waiting' per clinic per token_date
CREATE UNIQUE INDEX IF NOT EXISTS idx_tokens_one_waiting_per_customer_clinic_date
ON tokens (clinic_id, customer_id, token_date)
WHERE status = 'waiting';

-- 2. Postgres function book_token: Concurrency-safe atomic token reservation
CREATE OR REPLACE FUNCTION book_token(
  p_clinic_id UUID,
  p_customer_id UUID,
  p_date DATE
)
RETURNS tokens
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_next_token_no INT;
  v_new_token tokens;
BEGIN
  -- 1. Take a transaction-level advisory lock keyed on clinic_id + date
  -- This guarantees that concurrent bookings for the same clinic and date are serialized
  PERFORM pg_advisory_xact_lock(
    hashtext(p_clinic_id::text),
    hashtext(p_date::text)
  );

  -- 2. Raise error if the customer already has a waiting token for this clinic and date
  IF EXISTS (\n    SELECT 1\n    FROM tokens\n    WHERE clinic_id = p_clinic_id\n      AND customer_id = p_customer_id\n      AND token_date = p_date\n      AND status = 'waiting'\n  ) THEN\n    RAISE EXCEPTION 'ALREADY_BOOKED';\n  END IF;\n\n  -- 3. Raise error if clinic_sessions has no row for this clinic and date\n  IF NOT EXISTS (\n    SELECT 1\n    FROM clinic_sessions\n    WHERE clinic_id = p_clinic_id\n      AND session_date = p_date\n  ) THEN\n    RAISE EXCEPTION 'NO_SESSIONS_TODAY';\n  END IF;\n\n  -- 4. Ensure a clinic_day_status row exists for this clinic and date (insert if missing, using defaults)\n  INSERT INTO clinic_day_status (clinic_id, status_date, current_token_no, doctor_not_arrived, avg_consult_minutes)\n  VALUES (p_clinic_id, p_date, 0, FALSE, 10)\n  ON CONFLICT (clinic_id, status_date) DO NOTHING;\n\n  -- 5. Calculate the next token number for this clinic and date: (max token_no, or 0) + 1\n  SELECT COALESCE(MAX(token_no), 0) + 1\n  INTO v_next_token_no\n  FROM tokens\n  WHERE clinic_id = p_clinic_id\n    AND token_date = p_date;\n\n  -- 6. Insert the new token with status 'waiting' and return the complete row\n  INSERT INTO tokens (\n    clinic_id,\n    customer_id,\n    token_date,\n    token_no,\n    status\n  )\n  VALUES (\n    p_clinic_id,\n    p_customer_id,\n    p_date,\n    v_next_token_no,\n    'waiting'\n  )\n  RETURNING * INTO v_new_token;\n\n  RETURN v_new_token;\nEND;\n$$;\n