-- ==============================================================================
-- ClinicQ - Phase 6 Database Cleanup
-- Migration: 0006_cleanup.sql
-- ==============================================================================

-- 1. DROP OTP_CODES
-- Legacy table from Phase 1 OTP auth, replaced entirely by Firebase Google Auth.
DROP TABLE IF EXISTS otp_codes;

-- 2. SCHEMA DRIFT DOCUMENTATION (Comment only)
/*
  The following columns were added to the `customers` table outside the 
  migration history to support Google Sign-In:
  
  ALTER TABLE customers ADD COLUMN email TEXT NULL;
  ALTER TABLE customers ADD COLUMN auth_user_id TEXT NULL;

  These columns already exist in the live database, so no DDL is executed here,
  but this comment ensures future audits account for their presence.
*/
