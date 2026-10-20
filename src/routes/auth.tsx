import { createFileRoute, redirect } from '@tanstack/react-router';
import { pageHead } from '@/lib/page-head';
export const Route = createFileRoute('/auth')({
  head: () => pageHead('Owner sign-in — TurfPulse', 'Secure venue owner account access.', true),
  beforeLoad: () => { throw redirect({to: '/admin/login', replace: true}); },
});