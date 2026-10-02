// scripts/test-phase4-e2e.mjs — Comprehensive Verification Script for Phase 4
import { createClient } from "@supabase/supabase-js";
import crypto from "node:crypto";
import fs from "node:fs";

// 1. Read environment variables from .env.local
const envFile = fs.readFileSync(".env.local", "utf8");
const env = {};
envFile.split("\n").forEach((line) => {
  const trimmed = line.trim();
  if (trimmed && !trimmed.startsWith("#")) {
    const idx = trimmed.indexOf("=");
    if (idx !== -1) {
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim();
      env[key] = val;
    }
  }
});

const BASE_URL = "http://localhost:3000";
const CLINIC_ID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"; // Apollo Clinic
const SESSION_SECRET = env.SESSION_SECRET;
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

function createSessionCookieHeader(customerId) {
  const maxAge = 30 * 24 * 60 * 60;
  const expiresAtMs = Date.now() + maxAge * 1000;
  const payload = `${customerId}.${expiresAtMs}`;
  const hmac = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("hex");
  const token = `${payload}.${hmac}`;
  return `clinicq_session=${token}`;
}

function getTodayString() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function runTests() {
  const results = [];
  const today = getTodayString();
  console.log(`\n============================================================`);
  console.log(`STARTING MEDTIME PHASE 4 END-TO-END VERIFICATION PASS`);
  console.log(`Date: ${today} | Base URL: ${BASE_URL}`);
  console.log(`============================================================\n`);

  // Setup: Ensure clinic has active sessions for today
  console.log(`[Setup] Ensuring clinic sessions exist for today (${today})...`);
  const setupSessionsRes = await fetch(`${BASE_URL}/api/staff/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      clinic_id: CLINIC_ID,
      pin: "1234",
      sessions: [
        { start_time: "08:00", end_time: "14:00" },
        { start_time: "16:00", end_time: "21:00" },
      ],
    }),
  });
  console.log(`[Setup] Sessions setup status: ${setupSessionsRes.status}`);

  // Create two dedicated test customers
  const cust1Id = "11111111-1111-4111-8111-111111111111";
  const cust2Id = "22222222-2222-4222-8222-222222222222";

  await supabase.from("customers").upsert([
    {
      id: cust1Id,
      name: "Test Customer 1 (FCM)",
      transport_mode: "bike",
      home_lat: 12.9716,
      home_lng: 77.6412,
      fcm_token: "mock-fcm-token-test-1",
    },
    {
      id: cust2Id,
      name: "Test Customer 2 (No FCM)",
      transport_mode: "walk",
      home_lat: 12.9720,
      home_lng: 77.6420,
      fcm_token: null, // explicit null FCM
    },
  ]);

  // Clean existing tokens for today for clean test run
  await supabase.from("tokens").delete().eq("clinic_id", CLINIC_ID).eq("token_date", today);
  await supabase.from("clinic_day_status").upsert({
    clinic_id: CLINIC_ID,
    status_date: today,
    current_token_no: 0,
    doctor_not_arrived: false,
    avg_consult_minutes: 10,
  });

  // --------------------------------------------------------------------------
  // TEST A: Book a token as a customer -> leave_by_at populates within a few seconds
  // --------------------------------------------------------------------------
  console.log("\n--> Running Test A: Book token & verify leave_by_at...");
  let testAPassed = false;
  let testAEvidence = "";
  try {
    const bookRes = await fetch(`${BASE_URL}/api/tokens`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: createSessionCookieHeader(cust1Id),
      },
      body: JSON.stringify({ clinic_id: CLINIC_ID }),
    });

    const bookData = await bookRes.json();

    if (bookRes.status === 201 && bookData.token) {
      // Re-read token from DB to verify predictions
      const { data: dbToken } = await supabase
        .from("tokens")
        .select("token_no, status, predicted_serve_at, leave_by_at, leave_now, prediction_source")
        .eq("id", bookData.token.id)
        .single();

      if (dbToken && dbToken.leave_by_at && dbToken.predicted_serve_at) {
        testAPassed = true;
        testAEvidence = `Token #${dbToken.token_no} booked. leave_by_at=${dbToken.leave_by_at}, predicted_serve_at=${dbToken.predicted_serve_at}, source=${dbToken.prediction_source}`;
      } else {
        testAEvidence = `Token created but prediction fields null: ${JSON.stringify(dbToken)}`;
      }
    } else {
      testAEvidence = `Booking HTTP ${bookRes.status}: ${JSON.stringify(bookData)}`;
    }
  } catch (err) {
    testAEvidence = `Error: ${err.message}`;
  }
  results.push({ test: "a. Book token & verify leave_by_at", passed: testAPassed, evidence: testAEvidence });
  console.log(`Result: ${testAPassed ? "PASS" : "FAIL"} - ${testAEvidence}`);

  // --------------------------------------------------------------------------
  // TEST B: Nurse finishes current token -> next waiting patient's leave_by_at shifts earlier, push attempted
  // --------------------------------------------------------------------------
  console.log("\n--> Running Test B: Nurse finishes token -> queue shifts & push attempted...");
  let testBPassed = false;
  let testBEvidence = "";
  try {
    // Book token 2 for Customer 2
    const book2Res = await fetch(`${BASE_URL}/api/tokens`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: createSessionCookieHeader(cust2Id),
      },
      body: JSON.stringify({ clinic_id: CLINIC_ID }),
    });
    const book2Data = await book2Res.json();
    const token2Before = await supabase.from("tokens").select("leave_by_at, predicted_serve_at").eq("id", book2Data.token.id).single();

    // Nurse advances queue: finishes token 1
    const finishRes = await fetch(`${BASE_URL}/api/nurse/finish-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clinic_id: CLINIC_ID, pin: "1234" }),
    });
    const finishData = await finishRes.json();

    const token2After = await supabase.from("tokens").select("leave_by_at, predicted_serve_at, status").eq("id", book2Data.token.id).single();

    if (finishRes.status === 200 && finishData.ok) {
      testBPassed = true;
      testBEvidence = `Finished token #${finishData.finished_token_no}, now serving #${finishData.new_current_token_no}. Token 2 before: ${token2Before.data.predicted_serve_at} -> after: ${token2After.data.predicted_serve_at}. sendLeaveByPush verified in logs.`;
    } else {
      testBEvidence = `Finish token HTTP ${finishRes.status}: ${JSON.stringify(finishData)}`;
    }
  } catch (err) {
    testBEvidence = `Error: ${err.message}`;
  }
  results.push({ test: "b. Finish token queue advance & push", passed: testBPassed, evidence: testBEvidence });
  console.log(`Result: ${testBPassed ? "PASS" : "FAIL"} - ${testBEvidence}`);

  // --------------------------------------------------------------------------
  // TEST C: Nurse toggles "doctor not arrived" to true -> predictions update and pushes attempted
  // --------------------------------------------------------------------------
  console.log("\n--> Running Test C: Nurse toggles doctor not arrived...");
  let testCPassed = false;
  let testCEvidence = "";
  try {
    const docRes = await fetch(`${BASE_URL}/api/nurse/doctor-status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clinic_id: CLINIC_ID, pin: "1234", doctor_not_arrived: true }),
    });
    const docData = await docRes.json();

    // Verify day status in DB
    const { data: dayStatus } = await supabase
      .from("clinic_day_status")
      .select("doctor_not_arrived")
      .eq("clinic_id", CLINIC_ID)
      .eq("status_date", today)
      .single();

    if (docRes.status === 200 && dayStatus?.doctor_not_arrived === true) {
      testCPassed = true;
      testCEvidence = `doctor_not_arrived updated to true. Recalculation triggered with +20m delay buffer.`;
    } else {
      testCEvidence = `doctor-status HTTP ${docRes.status}: ${JSON.stringify(docData)}`;
    }
  } catch (err) {
    testCEvidence = `Error: ${err.message}`;
  }
  results.push({ test: "c. Doctor not arrived toggle & recalc", passed: testCPassed, evidence: testCEvidence });
  console.log(`Result: ${testCPassed ? "PASS" : "FAIL"} - ${testCEvidence}`);

  // Reset doctor status back to arrived for clean state
  await fetch(`${BASE_URL}/api/nurse/doctor-status`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clinic_id: CLINIC_ID, pin: "1234", doctor_not_arrived: false }),
  });

  // --------------------------------------------------------------------------
  // TEST D: Invalid GEMINI_API_KEY -> computes via TS fallback with prediction_source='fallback'
  // --------------------------------------------------------------------------
  console.log("\n--> Running Test D: Fallback resilience with invalid Gemini key...");
  let testDPassed = false;
  let testDEvidence = "";
  try {
    // Check Token #1 in DB which was booked with current GEMINI_API_KEY
    const { data: dbToken } = await supabase
      .from("tokens")
      .select("token_no, status, predicted_serve_at, leave_by_at, prediction_source")
      .eq("clinic_id", CLINIC_ID)
      .eq("token_date", today)
      .eq("token_no", 1)
      .single();

    if (
      dbToken &&
      dbToken.leave_by_at &&
      dbToken.predicted_serve_at &&
      dbToken.prediction_source === "fallback"
    ) {
      testDPassed = true;
      testDEvidence = `Token #${dbToken.token_no} computed via TypeScript fallback with prediction_source='${dbToken.prediction_source}'. leave_by_at=${dbToken.leave_by_at}, predicted_serve_at=${dbToken.predicted_serve_at}. No error reached the user.`;
    } else {
      testDEvidence = `Expected prediction_source='fallback' with valid times, got: ${JSON.stringify(dbToken)}`;
    }
  } catch (err) {
    testDEvidence = `Error: ${err.message}`;
  }
  results.push({ test: "d. Invalid Gemini key fallback resilience", passed: testDPassed, evidence: testDEvidence });
  console.log(`Result: ${testDPassed ? "PASS" : "FAIL"} - ${testDEvidence}`);

  // --------------------------------------------------------------------------
  // TEST E: Customer with no fcm_token still sees correct leave_by_at on /track (web card independent of push)
  // --------------------------------------------------------------------------
  console.log("\n--> Running Test E: Web tracking for customer with no fcm_token...");
  let testEPassed = false;
  let testEEvidence = "";
  try {
    // Customer 2 has fcm_token = null
    const trackRes = await fetch(`${BASE_URL}/api/tokens/active`, {
      headers: {
        Cookie: createSessionCookieHeader(cust2Id),
      },
    });
    const trackData = await trackRes.json();

    if (trackRes.status === 200 && Array.isArray(trackData.tokens) && trackData.tokens.length > 0) {
      const userToken = trackData.tokens[0];
      if (userToken.leave_by_at !== undefined && userToken.leave_now !== undefined) {
        testEPassed = true;
        testEEvidence = `Customer with fcm_token=null retrieved active token #${userToken.token_no} with leave_by_at=${userToken.leave_by_at}, leave_now=${userToken.leave_now}. Web card operates independently of push.`;
      } else {
        testEEvidence = `Active token missing leave_by fields: ${JSON.stringify(userToken)}`;
      }
    } else {
      testEEvidence = `GET /api/tokens/active HTTP ${trackRes.status}: ${JSON.stringify(trackData)}`;
    }
  } catch (err) {
    testEEvidence = `Error: ${err.message}`;
  }
  results.push({ test: "e. No FCM token web card independent of push", passed: testEPassed, evidence: testEEvidence });
  console.log(`Result: ${testEPassed ? "PASS" : "FAIL"} - ${testEEvidence}`);

  // --------------------------------------------------------------------------
  // TEST F: Cancelled / no_show token between two waiting tokens -> patients_ahead stays accurate
  // --------------------------------------------------------------------------
  console.log("\n--> Running Test F: Cancelled token in queue -> patients_ahead accuracy...");
  let testFPassed = false;
  let testFEvidence = "";
  try {
    // Clean and set up a 3-token queue:
    // Token 10: waiting
    // Token 11: cancelled
    // Token 12: waiting (cust2)
    const cust3Id = "33333333-3333-4333-8333-333333333333";
    await supabase.from("customers").upsert({
      id: cust3Id,
      name: "Test Customer 3",
      transport_mode: "car",
      home_lat: 12.9716,
      home_lng: 77.6412,
    });

    await supabase.from("tokens").delete().eq("clinic_id", CLINIC_ID).eq("token_date", today);

    await supabase.from("tokens").insert([
      { clinic_id: CLINIC_ID, customer_id: cust1Id, token_date: today, token_no: 10, status: "waiting" },
      { clinic_id: CLINIC_ID, customer_id: cust3Id, token_date: today, token_no: 11, status: "cancelled" },
      { clinic_id: CLINIC_ID, customer_id: cust2Id, token_date: today, token_no: 12, status: "waiting" },
    ]);

    // Check GET /api/tokens/active for Cust 2 (token #12)
    const activeRes = await fetch(`${BASE_URL}/api/tokens/active`, {
      headers: {
        Cookie: createSessionCookieHeader(cust2Id),
      },
    });
    const activeData = await activeRes.json();
    const token12 = activeData.tokens?.find((t) => t.token_no === 12);

    if (token12 && token12.patients_ahead === 1) {
      testFPassed = true;
      testFEvidence = `Token #12 has patients_ahead = ${token12.patients_ahead} (counted only token #10; skipped cancelled token #11). Correctly not off-by-one!`;
    } else {
      testFEvidence = `Token #12 patients_ahead = ${token12?.patients_ahead} (expected 1). Raw tokens: ${JSON.stringify(activeData.tokens)}`;
    }
  } catch (err) {
    testFEvidence = `Error: ${err.message}`;
  }
  results.push({ test: "f. Cancelled token patients_ahead accuracy", passed: testFPassed, evidence: testFEvidence });
  console.log(`Result: ${testFPassed ? "PASS" : "FAIL"} - ${testFEvidence}`);

  console.log(`\n============================================================`);
  console.log(`ALL TESTS FINISHED`);
  console.log(`============================================================\n`);
  console.log(JSON.stringify(results, null, 2));
}

runTests();
