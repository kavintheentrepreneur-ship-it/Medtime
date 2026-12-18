# MedTime — Intelligent Clinic Queue Prediction Platform

MedTime is a full-stack, two-sided clinic queue tracking and patient arrival prediction web application. It calculates real-time "leave-by" times using live OpenRouteService travel calculations and a Gemini-powered prediction engine, alerting patients exactly when to leave home to minimize waiting room crowding.

---

## What the Project Is

MedTime solves the long, uncertain waits typical of walk-in clinics and outpatient consultations.
- **For Patients (`/clinics`, `/track`)**: Book digital tokens, see real-time queue position ("patients ahead"), receive precise "Leave by [time]" calculations tailored to their exact home location and transport mode, and get instant push alerts ("Leave now" or "No rush" delay notices).
- **For Staff & Nurses (`/clinic`)**: Fast token calling, consultation time tracking, doctor arrival delay toggling, and clinic session timing controls protected by clinic PIN authentication.

---

## Setup Steps

### 1. Prerequisites
- **Node.js**: v18.17+ or v20+
- **Supabase**: A Supabase project with PostgreSQL database
- **Firebase**: A Firebase project configured for Web Auth (Google Sign-In) and Cloud Messaging (FCM)
- **External APIs**: Google Gemini API key and OpenRouteService API key

### 2. Installation
Clone the repository and install dependencies:
```bash
git clone <repository-url>
cd medtime
npm install
```

### 3. Environment Configuration
Copy the template file to `.env.local`:
```bash
cp .env.example .env.local
```
Fill in your actual API credentials and secrets in `.env.local` (refer to the environment variables section below).

### 4. Database Setup
Run the SQL migrations in order from `supabase/migrations/` using the Supabase SQL Editor or Supabase CLI:
1. `0001_initial_schema.sql` — Base tables, RLS policies, indexes.
2. `0002_booking.sql` — `book_token` transactional RPC.
3. `0003_drop_otp.sql` — Deprecate legacy phone OTP tables.
4. `0004_prediction.sql` — Phase 4 prediction columns and queue triggers.
5. `0005_delay_notify.sql` — Phase 5 delay notification tracking columns.
6. `0006_cleanup.sql` — Final cleanup and schema drift documentation.

### 5. Running Locally
Start the development server:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 6. Production Build
Verify the production build:
```bash
npm run build
npm run start
```

---

## Required Environment Variables (Names Only)

Populate these variable names in your `.env.local` (for development) and in your Vercel Project Settings (for production):

### Supabase
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

### Auth & Security
- `SESSION_SECRET`
- `CRON_SECRET`
- `NURSE_PIN`

### AI & Prediction
- `GEMINI_API_KEY`
- `GEMINI_MODEL` (Optional, defaults to `gemini-3.5-flash-lite`)

### Travel & Routing
- `ORS_API_KEY`

### Firebase (Client & Web Push)
- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_FIREBASE_VAPID_KEY`

### Firebase Admin (Server-Side Push)
- `FIREBASE_SERVICE_ACCOUNT_JSON`

### General App Configuration
- `APP_TIMEZONE` (Optional, defaults to `Asia/Kolkata`)
- `SMS_DRY_RUN` (Optional, boolean)
- `FAST2SMS_API_KEY` (Optional)

---

## Post-Deploy pg_cron Setup

Once deployed to production on Vercel, schedule the background safety-net worker in your Supabase SQL Editor:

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
*(Replace `<YOUR_DEPLOYED_URL>` with your live production URL, e.g. `https://medtime.vercel.app`, and `<CRON_SECRET>` with your secret value.)*
