import crypto from "node:crypto";
import { config } from "@/lib/config";

export const SESSION_COOKIE_NAME = "clinicq_session";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days

export interface SessionCookieOptions {
  httpOnly: boolean;
  sameSite: "lax";
  secure: boolean;
  path: string;
  maxAge: number;
  expires: Date;
}

export interface SessionCookieData {
  name: string;
  value: string;
  options: SessionCookieOptions;
}

/**
 * Creates a signed session token: "customerId.expiresAtMs.hmac"
 * Uses HMAC-SHA256 with SESSION_SECRET and 30-day expiry.
 */
export function createSessionToken(customerId: string): string {
  const expiresAtMs = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const payload = `${customerId}.${expiresAtMs}`;
  const hmac = crypto
    .createHmac("sha256", config.auth.sessionSecret)
    .update(payload)
    .digest("hex");

  return `${payload}.${hmac}`;
}

/**
 * Creates session cookie data with strict security flags.
 */
export function createSessionCookie(customerId: string): SessionCookieData {
  const token = createSessionToken(customerId);
  return {
    name: SESSION_COOKIE_NAME,
    value: token,
    options: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
      expires: new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000),
    },
  };
}

/**
 * Clears the session cookie data.
 */
export function clearSessionCookie(): SessionCookieData {
  return {
    name: SESSION_COOKIE_NAME,
    value: "",
    options: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
      expires: new Date(0),
    },
  };
}

/**
 * Reads and verifies the session token from a standard Request object.
 * Returns the customerId if the session is valid and unexpired, otherwise null.
 */
export function readSession(request: Request): string | null {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) {
    return null;
  }

  // Parse cookies from header
  const cookies = cookieHeader.split(";").map((c) => c.trim());
  const sessionEntry = cookies.find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!sessionEntry) {
    return null;
  }

  const token = decodeURIComponent(sessionEntry.slice(SESSION_COOKIE_NAME.length + 1));
  return verifySessionToken(token);
}

/**
 * Verifies a session token string against SESSION_SECRET using timingSafeEqual.
 */
export function verifySessionToken(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }

  const [customerId, expiresAtMsStr, hmacHex] = parts;
  if (!customerId || !expiresAtMsStr || !hmacHex) {
    return null;
  }

  const expiresAtMs = parseInt(expiresAtMsStr, 10);
  if (Number.isNaN(expiresAtMs) || Date.now() > expiresAtMs) {
    return null;
  }

  const expectedPayload = `${customerId}.${expiresAtMsStr}`;
  const expectedHmacHex = crypto
    .createHmac("sha256", config.auth.sessionSecret)
    .update(expectedPayload)
    .digest("hex");

  const providedHmacBuf = Buffer.from(hmacHex, "hex");
  const expectedHmacBuf = Buffer.from(expectedHmacHex, "hex");

  if (providedHmacBuf.length !== expectedHmacBuf.length) {
    return null;
  }

  if (!crypto.timingSafeEqual(providedHmacBuf, expectedHmacBuf)) {
    return null;
  }

  return customerId;
}
