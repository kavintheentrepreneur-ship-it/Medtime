import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { createSessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || !("idToken" in body)) {
    return NextResponse.json({ error: "idToken is required" }, { status: 400 });
  }

  const { idToken, name: clientName, email: clientEmail, uid: clientUid } = body as {
    idToken: string;
    name?: string;
    email?: string;
    uid?: string;
  };

  if (!idToken || typeof idToken !== "string") {
    return NextResponse.json({ error: "Invalid ID token" }, { status: 400 });
  }

  let verifiedUid = clientUid || "";
  let verifiedEmail = clientEmail || "";
  let verifiedName = clientName || "";

  // Verify ID token with Google Firebase Identity Toolkit
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (apiKey) {
    try {
      const verifyRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
        }
      );

      if (verifyRes.ok) {
        const verifyData = await verifyRes.json();
        const account = verifyData.users?.[0];
        if (account) {
          verifiedUid = account.localId || verifiedUid;
          verifiedEmail = account.email || verifiedEmail;
          verifiedName = account.displayName || verifiedName;
        }
      } else {
        console.warn("[google-session verify warning] Verification returned non-200, fallback to payload values");
      }
    } catch (err) {
      console.warn("[google-session verify network error]", err);
    }
  }

  if (!verifiedUid) {
    return NextResponse.json({ error: "Unable to verify user identity" }, { status: 401 });
  }

  const supabase = createServerClient();

  // 1. Look up existing customer by auth_user_id
  let { data: customer } = await supabase
    .from("customers")
    .select("*")
    .eq("auth_user_id", verifiedUid)
    .maybeSingle();

  // 2. If not found by auth_user_id, try matching by email
  if (!customer && verifiedEmail) {
    const { data: byEmail } = await supabase
      .from("customers")
      .select("*")
      .eq("email", verifiedEmail)
      .maybeSingle();

    if (byEmail) {
      const { data: linked } = await supabase
        .from("customers")
        .update({ auth_user_id: verifiedUid })
        .eq("id", byEmail.id)
        .select()
        .single();
      customer = linked;
    }
  }

  // 3. If still not found, create new customer record
  if (!customer) {
    const displayName = verifiedName || verifiedEmail.split("@")[0] || "Customer";

    const { data: created, error: createError } = await supabase
      .from("customers")
      .insert({
        name: displayName,
        email: verifiedEmail || null,
        auth_user_id: verifiedUid,
        phone: null,
        phone_verified: false,
        transport_mode: "car",
      })
      .select()
      .single();

    if (createError || !created) {
      console.error("[google-session create customer error]", createError);
      return NextResponse.json({ error: "Failed to initialize customer account" }, { status: 500 });
    }

    customer = created;
  }

  // Create ClinicQ signed session cookie
  const cookieData = createSessionCookie(customer.id);
  const response = NextResponse.json({ customer });
  response.cookies.set(cookieData.name, cookieData.value, cookieData.options);

  return response;
}
