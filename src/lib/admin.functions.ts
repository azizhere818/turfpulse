import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Overview } from './admin-metrics';

export const getAdminOverview = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed, error: roleError } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (roleError || !allowed) throw new Error('This account does not have venue owner access.');
    const { data, error } = await context.supabase.rpc('admin_overview');
    if (error) throw new Error(error.message);
    return { metrics: data as unknown as Overview, email: String(context.claims.email ?? '') };
  });

export const getAdminBookings = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ search: z.string().max(100), page: z.number().int().min(0) }))
  .handler(async ({ context, data }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (!allowed) throw new Error('Owner access required.');
    let query = context.supabase.from('bookings').select('id,venue_id,pitch,booking_date,start_time,end_time,status,payment_status,total_amount,customers!inner(full_name,phone_number),venues!inner(name)', { count: 'exact' });
    const term = data.search.replace(/[^\p{L}\p{N}\s+@.-]/gu, '').trim();
    if (term) query = query.or(`full_name.ilike.%${term}%,phone_number.ilike.%${term}%`, { referencedTable: 'customers' });
    const { data: rows, count, error } = await query.order('booking_date', { ascending: false }).order('start_time', { ascending: false }).order('id').range(data.page * 20, data.page * 20 + 19);
    if (error) throw new Error(error.message);
    return { rows: rows ?? [], count: count ?? 0 };
  });

export const getAdminGateLogs = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ page: z.number().int().min(0) }))
  .handler(async ({ context, data }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (!allowed) throw new Error('Owner access required.');
    const { data: rows, count, error } = await context.supabase.from('gate_logs').select('id,booking_id,scan_time,status', {count: 'exact'}).order('scan_time', {ascending: false}).order('id').range(data.page * 20, data.page * 20 + 19);
    if (error) throw new Error(error.message);
    return { rows: rows ?? [], count: count ?? 0 };
  });

export const setAdminBookingStatus = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), status: z.enum(['pending', 'confirmed', 'cancelled']) }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc('admin_set_booking_status', { _id: data.id, _status: data.status });
    if (error) throw new Error(error.message);
    return { success: true };
  });