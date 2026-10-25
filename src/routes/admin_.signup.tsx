import { createFileRoute } from '@tanstack/react-router';
import { AdminSignup } from '@/components/admin/AdminSignup';
import { pageHead } from '@/lib/page-head';
export const Route = createFileRoute('/admin_/signup')({
  head: () => pageHead('Owner signup — TurfPulse', 'Create the venue owner account for TurfPulse.', true),
  component: AdminSignup,
});
