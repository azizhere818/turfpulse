import { queryOptions } from '@tanstack/react-query';
import { getAdminOverview, getAdminBookings, getAdminGateLogs } from './admin.functions';
export const adminOverviewQuery = queryOptions({queryKey: ['admin', 'overview'], queryFn: () => getAdminOverview(), staleTime: 30_000});
export const adminBookingsQuery = (search: string, page: number) => queryOptions({queryKey: ['admin', 'bookings', search, page], queryFn: () => getAdminBookings({data: {search, page}})});
export const adminGateQuery = (page: number) => queryOptions({queryKey: ['admin', 'gate', page], queryFn: () => getAdminGateLogs({data: {page}})});