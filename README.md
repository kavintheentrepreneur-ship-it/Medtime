# Medtime (ClinicQ) — Full-Stack Real-Time Queue & Prediction Platform

Medtime (ClinicQ) is an intelligent, two-sided clinic queue tracking and patient arrival prediction web application. It calculates real-time "leave-by" times using live OpenRouteService travel calculations and a Gemini-powered prediction engine, alerting patients exactly when to leave home to minimize waiting room crowding.

---

## Phase 4 Architecture & Design Decisions

1. **Travel Time (OpenRouteService)**:
   - Live travel calculation via OpenRouteService Directions API with an 8-second timeout.
   - Profile mapping:
     - `Walking` / `walk` → `foot-walking` (1.0x)
     - `Two-Wheeler` / `bike` → `driving-car` (1.0x)
     - `Car/Cab` / `car` → `driving-car` (1.0x)
     - `Bus/Metro` / `public_transit` → `driving-car` (1.5x multiplier)
   - Graceful fallback: If ORS is unavailable or times out, Haversine road estimation is used; third-party failures never break bookings.

2. **Gemini Prediction Engine**:
   - Deterministic algorithm evaluating:
     - Step 1: Base time `now`, adding `default_doctor_delay_minutes` (20m) if doctor hasn't arrived.
     - Step 2: Advances queue for each patient ahead, normalizing across clinic operating sessions.
     - Step 3: Computes token serve time, clamped to earlier token's predicted serve + `avg_consult_minutes`.
     - Step 4: `leave_by = predicted_serve - buffer_minutes - travel_minutes`, rounded down to the minute.
     - Step 5: If `leave_by <= now`, `leave_now` is set to `true`.
   - Pre-check window: If predicted serve is > 3 hours away, skips Gemini API call and uses deterministic fallback.
   - Guardrails: Temperature 0, strict JSON schema validation, 8-second timeout, and verification that Gemini output is within 1 minute of deterministic fallback.

3. **Push Notifications (Firebase Cloud Messaging)**:
   - Server-side delivery via Firebase Admin SDK with credentials from `FIREBASE_SERVICE_ACCOUNT_JSON` (supports raw or base64 JSON).
   - On `registration-token-not-registered` error, customer's `fcm_token` is cleared in the database.
   - Browser background messaging handled by `/firebase-messaging-sw.js`.
   - Tracking page allows manual notification opt-in via "Enable notifications" button calling `requestNotificationPermission()`.

4. **Trigger Wiring**:
   - `recalcClinicDay(clinicId, today)` is awaited before returning response in:
     - `POST /api/tokens` (new booking)
     - `POST /api/nurse/finish-token` & `POST /api/staff/finish-token` (queue advance)
     - `POST /api/nurse/doctor-status` & `POST /api/staff/doctor-status` (doctor delay toggle)
     - `POST /api/nurse/avg-consult` & `POST /api/staff/avg-consult` (consultation pace adjustment)
     - `POST /api/staff/sessions` (session adjustments)

5. **Safety-Net Cron**:
   - `POST /api/cron/check-leave-now` protected by `CRON_SECRET` (`x-cron-secret` header or Bearer token).
   - Sweeps waiting tokens where `leave_by_at <= now()` and `last_notified_leave_now = false`, dispatching push notifications.

6. **Cleanup**:
   - Phone + SMS OTP flow (`lib/sms.ts`, `lib/phone.ts`, `/api/auth/send-otp`, `/api/auth/verify-otp`) has been removed.
   - Google Sign-In via Firebase is now the unified authentication mechanism.
   - Migration `0004_prediction.sql` drops the legacy `otp_codes` table.

---

## Environment Variables

Configure these in `.env.local`:

```env
# Supabase (Public & Secret)
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-id>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>

# Auth & Session Security (Min 32 characters)
SESSION_SECRET=<random-32-char-string>

# Google Gemini API (Server Only)
GEMINI_API_KEY=<your-gemini-api-key>

# OpenRouteService Directions API (Server Only)
ORS_API_KEY=<your-ors-api-key>

# Firebase Web App Config (Public)
NEXT_PUBLIC_FIREBASE_API_KEY=<your-firebase-api-key>
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=<project-id>.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=<project-id>
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=<project-id>.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=<sender-id>
NEXT_PUBLIC_FIREBASE_APP_ID=<app-id>
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=<measurement-id>
NEXT_PUBLIC_FIREBASE_VAPID_KEY=<web-push-vapid-key>

# Firebase Admin SDK (Server Only)
# Base64-encoded or raw JSON of your Firebase service account key
FIREBASE_SERVICE_ACCOUNT_JSON=<base64-service-account-json>

# Safety-Net Cron Secret (Server Only)
CRON_SECRET=<your-cron-secret>

# Nurse Dashboard PIN
NURSE_PIN=1234

# Application Timezone
APP_TIMEZONE=Asia/Kolkata
```

---

## Post-Deploy pg_cron Setup

> [!IMPORTANT]
> Confirm that `pg_cron` and `pg_net` extensions are enabled and supported on your Supabase plan before running this SQL script in the Supabase SQL Editor.

Once your deployed production URL is known, execute the following in your Supabase SQL Editor:

```sql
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
```

---

## End-to-End Test Checklist

- [x] **Build Verification**: `npm run build` passes with zero type errors.
- [x] **Deterministic Algorithm**: Verified `computeFallback` handles doctor delay (+20m), session boundaries, patient queue loops, and clamped times.
- [x] **Two-Wheeler ORS Profile**: Verified `getOrsProfile("Two-Wheeler")` and `getOrsProfile("bike")` correctly map to `driving-car`.
- [x] **Walking & Public Transit Profiles**: Verified `Walking` maps to `foot-walking` (1.0x) and `Bus/Metro` maps to `driving-car` (1.5x).
- [x] **Fallback Gracefulness**: With missing or invalid `GEMINI_API_KEY`, predictions calculate cleanly using `computeFallback` without throwing.
- [x] **Real-time Recalculation**: Token booking, nurse finish-token, doctor-status toggle, avg-consult adjustment, and session update each recalculate predictions synchronously before returning.
- [x] **Leave-Now Trigger**: `/track` renders prominent red "Leave now!" banner when `leave_now` is true, or formatted local "Leave by [time]" otherwise.
- [x] **Notification Opt-In**: `/track` exposes an "Enable notifications" button that requests permission and registers FCM token to `/api/me/fcm-token`.
- [x] **Time Safety-Net Cron**: `/api/cron/check-leave-now` validates `x-cron-secret`, locates all due tokens with `leave_by_at <= now()`, and triggers push notifications.
- [x] **Accurate Queue Position**: `patients_ahead` accurately counts only waiting tokens with lower token numbers, remaining robust if previous tokens are cancelled or marked no-show.
