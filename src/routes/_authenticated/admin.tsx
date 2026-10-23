import { Suspense, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { CalendarCheck, DoorOpen, LayoutDashboard, LogOut } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Analytics } from '@/components/admin/Analytics';
import { BookingsTable, GateTable } from '@/components/admin/ManagementTables';
import { adminOverviewQuery } from '@/lib/admin-queries';
import { pageHead } from '@/lib/page-head';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck },
  { id: 'gate', label: 'Gate activity', icon: DoorOpen },
] as const;

type TabId = (typeof TABS)[number]['id'];

export const Route = createFileRoute('/_authenticated/admin')({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    tab: (search['tab'] === 'bookings' || search['tab'] === 'gate' ? search['tab'] : 'overview') as TabId,
    q: typeof search['q'] === 'string' ? search['q'] : '',
    page: Number.isInteger(Number(search['page'])) && Number(search['page']) > 0 ? Number(search['page']) : 0,
  }),
  head: () => pageHead('Owner dashboard — TurfPulse', 'Manage bookings, revenue and gate activity for your venues.', true),
  // Overview data primes the dashboard; failures surface through the tab's query, not the loader.
  loader: ({ context }) => context.queryClient.ensureQueryData(adminOverviewQuery).catch(() => undefined),
  component: AdminDashboard,
  errorComponent: ({ error }) => <AdminError error={error instanceof Error ? error : new Error(String(error))} />,
});

function AdminDashboard() {
  const { tab, q, page } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);

  const setParams = (next: { tab?: TabId; q?: string; page?: number }) =>
    navigate({ search: (prev) => ({ ...prev, ...next }), replace: true });

  async function signOut() {
    setSigningOut(true);
    try {
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
      await navigate({ to: '/admin/login', replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <main className="admin-surface min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <a href="/admin" className="flex items-center gap-2 text-lg font-semibold">
            <span className="grid size-8 place-items-center rounded-md bg-primary text-sm text-primary-foreground">TP</span>
            TurfPulse
          </a>
          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-muted-foreground sm:inline">Owner portal</span>
            <Button variant="outline" size="sm" onClick={signOut} disabled={signingOut}>
              <LogOut className="size-4" />
              {signingOut ? 'Signing out…' : 'Sign out'}
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-8">
        <nav aria-label="Dashboard sections" className="flex gap-1 overflow-x-auto rounded-lg border bg-card p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-current={tab === t.id ? 'page' : undefined}
              onClick={() => setParams({ tab: t.id, ...(t.id === 'overview' ? {} : { page: 0 }) })}
              className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-medium transition ${tab === t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}
            >
              <t.icon className="size-4" />
              {t.label}
            </button>
          ))}
        </nav>

        <div className="mt-8">
          {tab === 'overview' && (
            <Suspense fallback={<TabFallback text="Loading overview…" />}>
              <OverviewTab />
            </Suspense>
          )}
          {tab === 'bookings' && (
            <Suspense fallback={<TabFallback text="Loading bookings…" />}>
              <BookingsTable q={q} page={page} onSearch={(next) => setParams({ q: next, page: 0 })} onPage={(p) => setParams({ page: p })} />
            </Suspense>
          )}
          {tab === 'gate' && (
            <Suspense fallback={<TabFallback text="Loading gate activity…" />}>
              <GateTable page={page} onPage={(p) => setParams({ page: p })} />
            </Suspense>
          )}
        </div>
      </div>
    </main>
  );
}

function OverviewTab() {
  const { data } = useSuspenseQuery(adminOverviewQuery);
  return <Analytics metrics={data.metrics} />;
}

function TabFallback({ text }: { text: string }) {
  return <p className="py-24 text-center text-sm text-muted-foreground">{text}</p>;
}

function AdminError({ error }: { error: Error }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  const isAccess = /owner access/i.test(message);
  return (
    <main className="admin-surface grid min-h-screen place-items-center bg-background px-5 text-foreground">
      <div className="w-full max-w-md rounded-lg border bg-card p-8 text-center">
        <h1 className="text-lg font-semibold">{isAccess ? 'Owner access required' : 'Something went wrong'}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{message}</p>
        {isAccess ? (
          <Button
            className="mt-6 w-full"
            onClick={async () => {
              await queryClient.cancelQueries();
              queryClient.clear();
              await supabase.auth.signOut();
              await navigate({ to: '/admin/login', replace: true });
            }}
          >
            <LogOut className="size-4" />
            Sign out
          </Button>
        ) : (
          <Button variant="outline" className="mt-6 w-full" onClick={() => queryClient.invalidateQueries()}>
            Try again
          </Button>
        )}
      </div>
    </main>
  );
}
