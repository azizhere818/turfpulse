import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Clock, MapPin, Search } from "lucide-react";
import { Header } from "@/components/Header";
import { formatINR, venuesQuery } from "@/lib/turf";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TurfPass — Find & book sports turfs" },
      { name: "description", content: "Browse turf venues, compare hourly rates and book a pitch in seconds." },
      { property: "og:title", content: "TurfPass — Find & book sports turfs" },
      { property: "og:description", content: "Browse turf venues, compare hourly rates and book a pitch in seconds." },
    ],
  }),
  ssr: false,
  loader: ({ context }) => context.queryClient.ensureQueryData(venuesQuery),
  component: Index,
  errorComponent: ({ error }) => <p className="p-8 text-center text-destructive">{error instanceof Error ? error.message : String(error)}</p>,
  notFoundComponent: () => <p className="p-8 text-center">Not found.</p>,
});

function Index() {
  const { data: venues } = useSuspenseQuery(venuesQuery);
  const [q, setQ] = useState("");
  const filtered = venues.filter((v) =>
    `${v.name} ${v.address}`.toLowerCase().includes(q.trim().toLowerCase()),
  );

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-5xl px-4 pb-16 pt-8">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Book a turf</h1>
        <p className="mt-1 text-sm text-muted-foreground">{venues.length} venues available near you</p>

        <div className="relative mt-6">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by venue or area"
            className="h-11 w-full rounded-lg border bg-card pl-9 pr-3 text-sm outline-none transition focus:border-accent focus:ring-2 focus:ring-ring/20"
          />
        </div>

        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((v) => (
            <li key={v.id} className="flex flex-col rounded-xl border bg-card p-5 shadow-soft">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-semibold leading-tight">{v.name}</h2>
                <span className="shrink-0 rounded-md bg-muted px-2 py-1 font-mono text-xs">
                  {formatINR(Number(v.hourly_rate))}<span className="text-muted-foreground"> / hr</span>
                </span>
              </div>
              <div className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5" />{v.address}</p>
                <p className="flex items-center gap-2"><Clock className="h-3.5 w-3.5" />{v.operating_hours}</p>
              </div>
              <Link
                to="/book"
                search={{ venue_id: v.id }}
                className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90"
              >
                Book Slot
              </Link>
            </li>
          ))}
        </ul>
        {filtered.length === 0 && (
          <p className="mt-10 text-center text-sm text-muted-foreground">No venues match “{q}”.</p>
        )}
      </main>
    </div>
  );
}
