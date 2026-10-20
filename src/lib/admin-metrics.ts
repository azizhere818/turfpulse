export type RevenueBooking = { status: string; payment_status: string; start_time: string; end_time: string; hourly_rate: number };
export function bookingRevenue(b: RevenueBooking) {
  if (b.status !== 'completed' && b.payment_status !== 'paid') return 0;
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return b.hourly_rate * Math.max(0, minutes(b.end_time) - minutes(b.start_time)) / 60;
}
export const venueDay = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
export function todaysCheckins(logs: { status: string; scan_time: string }[], now: Date) {
  return logs.filter(log => log.status === 'granted' && venueDay(new Date(log.scan_time)) === venueDay(now)).length;
}
export type Overview = { revenue: number; bookings: number; venues: number; checkins: number; trend: {date: string; amount: number}[]; hours: {hour: number; count: number}[] };