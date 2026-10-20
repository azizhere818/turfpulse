import { createFileRoute } from '@tanstack/react-router';
import { AdminLogin } from '@/components/admin/AdminLogin';
import { pageHead } from '@/lib/page-head';
export const Route = createFileRoute('/admin_/login')({
  head: () => pageHead('Admin login — TurfPulse', 'Sign in securely to manage your TurfPulse venues and bookings.', true),
  component: AdminLogin,
});