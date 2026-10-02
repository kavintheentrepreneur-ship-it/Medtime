// Travel time calculation via OpenRouteService Directions API (Phase 4)
import type { TransportMode } from "./types";

export type SupportedTransportMode =
  | TransportMode
  | "Walking"
  | "Two-Wheeler"
  | "Car/Cab"
  | "Bus/Metro"
  | "Car / Cab"
  | "Bus / Metro";

export interface OrsProfileMapping {
  profile: "foot-walking" | "driving-car";
  multiplier: number;
}

/**
 * OpenRouteService profile mapping per prompt specifications:
 * - Walking -> foot-walking (1.0x)
 * - Two-Wheeler -> driving-car (1.0x)
 * - Car/Cab -> driving-car (1.0x)
 * - Bus/Metro -> driving-car with 1.5x multiplier
 */
export function getOrsProfile(mode: string): OrsProfileMapping {
  const normalized = (mode || "").trim().toLowerCase();

  switch (normalized) {
    case "walk":
    case "walking":
      return { profile: "foot-walking", multiplier: 1.0 };

    case "bike":
    case "two-wheeler":
    case "twowheeler":
      return { profile: "driving-car", multiplier: 1.0 };

    case "public_transit":
    case "bus/metro":
    case "bus / metro":
      return { profile: "driving-car", multiplier: 1.5 };

    case "car":
    case "car/cab":
    case "car / cab":
    default:
      return { profile: "driving-car", multiplier: 1.0 };
  }
}

/** 8-second timeout for ORS API calls as specified */
const ORS_TIMEOUT_MS = 8_000;

/**
 * Calculates travel duration in whole minutes between two geographic coordinates
 * using the OpenRouteService Directions API.
 *
 * Profile mapping:
 * - Walking -> foot-walking
 * - Two-Wheeler -> driving-car
 * - Car/Cab -> driving-car
 * - Bus/Metro -> driving-car multiplied by 1.5
 *
 * Rounds up to the nearest whole minute.
 * Returns null on any failure, HTTP error, or timeout.
 * Never throws.
 */
export async function getTravelMinutes(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  mode: string
): Promise<number | null> {
  const apiKey = process.env.ORS_API_KEY;
  if (!apiKey) {
    return null;
  }

  const { profile, multiplier } = getOrsProfile(mode);

  // OpenRouteService expects coordinates as [longitude, latitude]
  const url = `https://api.openrouteservice.org/v2/directions/${profile}?api_key=${apiKey}&start=${fromLng},${fromLat}&end=${toLng},${toLat}`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), ORS_TIMEOUT_MS);

    const response = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: {
        Accept: "application/json, application/geo+json, application/gpx+xml, text/xml; charset=utf-8",
      },
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return null;
    }

    interface OrsResponse {
      features?: Array<{
        properties?: {
          summary?: {
            duration?: number; // seconds
          };
        };
      }>;
    }

    const data = (await response.json()) as OrsResponse;
    const durationSeconds = data.features?.[0]?.properties?.summary?.duration;

    if (typeof durationSeconds !== "number" || durationSeconds <= 0) {
      return null;
    }

    // Convert seconds to minutes, apply multiplier, and round UP to whole minute
    const minutes = Math.ceil((durationSeconds / 60) * multiplier);
    return Math.max(minutes, 1);
  } catch {
    return null;
  }
}

/**
 * Haversine-based fallback travel time calculation.
 * Used when ORS API key is missing or request fails/times out.
 */
export function getFallbackTravelMinutes(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  mode: string
): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((toLat - fromLat) * Math.PI) / 180;
  const dLng = ((toLng - fromLng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((fromLat * Math.PI) / 180) *
      Math.cos((toLat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distKm = R * c;

  // Approximate road distance (1.3x Euclidean distance)
  const roadKm = distKm * 1.3;

  const normalized = (mode || "").trim().toLowerCase();
  let speedKmh = 30; // car default
  let multiplier = 1.0;

  if (normalized === "walk" || normalized === "walking") {
    speedKmh = 5;
  } else if (normalized === "bike" || normalized.includes("wheeler")) {
    speedKmh = 25;
  } else if (normalized === "public_transit" || normalized.includes("metro") || normalized.includes("bus")) {
    speedKmh = 20;
    multiplier = 1.5;
  }

  const minutes = Math.ceil(((roadKm / speedKmh) * 60) * multiplier);
  return Math.max(minutes, 5);
}
