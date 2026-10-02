-- ==============================================================================
-- ClinicQ - Phase 1 Seed Data
-- ==============================================================================

DO $$
DECLARE
  v_clinic_id UUID := 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
BEGIN
  -- 1. Insert seed clinic with realistic coordinates (Bengaluru, India)
  INSERT INTO clinics (id, name, address, lat, lng)
  VALUES (
    v_clinic_id,
    'Apollo Clinic - Indiranagar',
    '100 Feet Rd, HAL 2nd Stage, Indiranagar, Bengaluru, Karnataka 560038',
    12.9715987,
    77.6411545
  )
  ON CONFLICT (id) DO UPDATE
  SET name = EXCLUDED.name,
      address = EXCLUDED.address,
      lat = EXCLUDED.lat,
      lng = EXCLUDED.lng;

  -- 2. Clear existing sample sessions for today to ensure idempotency
  DELETE FROM clinic_sessions
  WHERE clinic_id = v_clinic_id AND session_date = CURRENT_DATE;

  -- 3. Today's two sample sessions (09:00-13:00 and 16:00-20:00)
  INSERT INTO clinic_sessions (clinic_id, session_date, start_time, end_time)
  VALUES
    (v_clinic_id, CURRENT_DATE, '09:00:00', '13:00:00'),
    (v_clinic_id, CURRENT_DATE, '16:00:00', '20:00:00');

  -- 4. Clinic day status for today with avg_consult_minutes = 10
  INSERT INTO clinic_day_status (clinic_id, status_date, current_token_no, doctor_not_arrived, avg_consult_minutes)
  VALUES (v_clinic_id, CURRENT_DATE, 0, FALSE, 10)
  ON CONFLICT (clinic_id, status_date) DO UPDATE
  SET current_token_no = EXCLUDED.current_token_no,
      doctor_not_arrived = EXCLUDED.doctor_not_arrived,
      avg_consult_minutes = EXCLUDED.avg_consult_minutes,
      updated_at = now();

END $$;
