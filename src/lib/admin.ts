// Shared helpers and types for the admin dashboard.
// Access control is enforced by the database (RLS + security-definer functions);
// these helpers only shape data for display.

export type AdminOverview = {
  revenue: number;
  bookings: number;
  venues: number;
  checkins: number;
  trend: { date: string; amount: number }[];
  hours: { hour: number; count: number }[];
};

export type AdminBookingRow = {
  id: string;
  pitch: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  total_amount: number;
  status: string;
  payment_status: string;
  customers: { full_name: string; phone_number: string } | null;
  venues: { name: string } | null;
};

export type AdminGateRow = {
  id: string;
  scan_time: string;
  booking_id: string | null;
  status: string;
};

/** Expands a sparse daily revenue series into a fixed window ending on `end`, zeros included. */
export function fillDailyTrend(
  trend: { date: string; amount: number }[],
  days = 14,
  end = new Date(),
): { date: string; amount: number }[] {
  const map = new Map(trend.map((t) => [t.date, Number(t.amount)]));
  const out: { date: string; amount: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    out.push({ date: key, amount: map.get(key) ?? 0 });
  }
  return out;
}

/** Expands a sparse hourly occupancy series into all 24 hours, zeros included. */
export function fillHourlyCounts(hours: { hour: number; count: number }[]): { hour: number; count: number }[] {
  const map = new Map(hours.map((h) => [h.hour, Number(h.count)]));
  return Array.from({ length: 24 }, (_, h) => ({ hour: h, count: map.get(h) ?? 0 }));
}

/** Only allows same-origin, path-only redirect targets after sign-in. */
export const safeRedirect = (target?: string | null): string =>
  target && target.startsWith("/") && !target.startsWith("//") ? target : "/admin";

export const shortHour = (h: number) => {
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}${h < 12 ? "a" : "p"}`;
};

export const dayLabel = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export const bookingDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const scanTime = (ts: string) =>
  new Date(ts).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
