-- ==============================================================================
-- ClinicQ - Phase 5 Database Schema Migration
-- Migration: 0005_delay_notify.sql
-- ==============================================================================

-- 1. Add delay-aware follow-up notification tracking columns to tokens
ALTER TABLE tokens ADD COLUMN IF NOT EXISTS last_notified_predicted_serve_at TIMESTAMPTZ NULL;
ALTER TABLE tokens ADD COLUMN IF NOT EXISTS last_delay_message TEXT NULL;
ALTER TABLE tokens ADD COLUMN IF NOT EXISTS last_delay_notified_at TIMESTAMPTZ NULL;