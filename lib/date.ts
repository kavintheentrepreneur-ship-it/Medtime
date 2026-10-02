import { config } from "@/lib/config";

/**
 * Returns today's calendar date in YYYY-MM-DD format according to APP_TIMEZONE.
 * Ensures consistent date handling across server locations.
 */
export function getTodayDateString(timeZone: string = config.app.timezone): string {
  // 'en-CA' outputs standard ISO 8601 date string (YYYY-MM-DD)
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
