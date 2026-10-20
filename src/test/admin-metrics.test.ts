import { describe, expect, it } from 'vitest';
import { bookingRevenue, todaysCheckins } from '@/lib/admin-metrics';
const booking = { status: 'pending', payment_status: 'unpaid', start_time: '18:00:00', end_time: '20:30:00', hourly_rate: 1000 };
describe('Owner analytics rules', () => {
  it('counts paid booking revenue from venue hourly rate and duration', () => {
    expect(bookingRevenue({...booking, payment_status: 'paid'})).toBe(2500);
  });
  it('counts completed bookings even when not marked paid', () => {
    expect(bookingRevenue({...booking, status: 'completed'})).toBe(2500);
  });
  it('excludes unpaid pending bookings from revenue', () => {
    expect(bookingRevenue(booking)).toBe(0);
  });
  it('counts only granted scans today in venue local time', () => {
    expect(todaysCheckins([
      {status: 'granted', scan_time: '2026-10-19T19:00:00Z'},
      {status: 'denied', scan_time: '2026-10-20T01:00:00Z'},
      {status: 'granted', scan_time: '2026-10-19T18:00:00Z'},
    ], new Date('2026-10-20T01:00:00Z'))).toBe(1);
  });
});