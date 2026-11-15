import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowRight, Clock3, MapPin, Search, SlidersHorizontal } from "lucide-react";
import { Header } from "@/components/Header";
import { Button } from "@/components/ui/button";
import { formatINR, venuesQuery } from "@/lib/turf";
import turfTwilight from "@/assets/venues/turf-twilight.jpg";
import turfDaylight from "@/assets/venues/turf-daylight.jpg";
import turfIndoor from "@/assets/venues/turf-indoor.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TurfPulse — Find your game" },
      { name: "description", content: "Find local football turfs, compare prices and book your next game." },
      { property: "og:title", content: "TurfPulse — Find your game" },
      { property: "og:description", content: "Find local football turfs, compare prices and book your next game." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  ssr: false,
  loader: ({ context }) => context.queryClient.ensureQueryData(venuesQuery),
  component: Index,
  errorComponent: ({ error }) => <p className="p-8 text-center text-destructive">{error instanceof Error ? error.message : String(error)}</p>,
  notFoundComponent: () => <p className="p-8 text-center">Not found.</p>,
});

const venueImages = [turfTwilight, turfDaylight, turfIndoor];

function Index() {
  const { data: venues } = useSuspenseQuery(venuesQuery);
  const [q, setQ] = useState("");
  const filtered = useMemo(() => venues.filter((v) =>
    `${v.name} ${v.address}`.toLowerCase().includes(q.trim().toLowerCase()),
  ), [venues, q]);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-7 sm:px-6 sm:pt-10">
        <section className="relative isolate min-h-64 overflow-hidden rounded-xl bg-foreground sm:min-h-80">
          <img src={turfTwilight} alt="Floodlit football turf at dusk" width={1536} height={1024} className="absolute inset-0 -z-20 h-full w-full object-cover" />
          <div className="absolute inset-0 -z-10 bg-hero-shade" />
          <div className="flex min-h-64 max-w-2xl flex-col justify-end p-6 text-primary-foreground sm:min-h-80 sm:p-10">
            <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase text-hero-kicker"><span className="h-2 w-2 rounded-full bg-success" /> Your next game starts here</p>
            <h1 className="max-w-xl text-3xl font-semibold leading-tight sm:text-5xl">Find your field.<br />Bring your A-game.</h1>
            <p className="mt-3 max-w-md text-sm text-hero-copy sm:text-base">Book quality football turfs near you, by the hour.</p>
          </div>
        </section>

        <section className="mt-9" aria-labelledby="venues-heading">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase text-accent">TurfPulse venues</p>
              <h2 id="venues-heading" className="mt-1 text-2xl font-semibold">Pick your pitch</h2>
              <p className="mt-1 text-sm text-muted-foreground">{venues.length} places to play across the city</p>
            </div>
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                aria-label="Search venues or areas"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search venues or areas"
                className="h-11 w-full rounded-md border bg-card pl-9 pr-3 text-sm outline-none transition focus:border-ring focus:ring-2 focus:ring-ring/20"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center gap-2 text-xs text-muted-foreground">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Showing {filtered.length} of {venues.length} venues</span>
          </div>

          <ul className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((v, index) => {
              const image = venueImages[index % venueImages.length];
              return (
                <li key={v.id} className="group flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card shadow-soft transition-shadow hover:shadow-card-hover">
                  <div className="relative aspect-[1.72] overflow-hidden bg-muted">
                    <img src={image} alt={`${v.name} football turf`} width={1536} height={1024} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                    <span className="absolute left-3 top-3 rounded-sm bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">Football turf</span>
                    <span className="absolute right-3 top-3 rounded-sm bg-card px-2.5 py-1 text-xs font-semibold text-foreground">{formatINR(Number(v.hourly_rate))}<span className="font-normal text-muted-foreground"> / hr</span></span>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="truncate text-base font-semibold">{v.name}</h3>
                    <div className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                      <p className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0 text-accent" /><span className="truncate">{v.address}</span></p>
                      <p className="flex items-center gap-2"><Clock3 className="h-4 w-4 shrink-0 text-accent" />{v.operating_hours}</p>
                    </div>
                    <Button asChild className="mt-4 h-11 w-full justify-between rounded-md px-4">
                      <Link to="/book" search={{ venue_id: v.id }}>
                        Book a slot <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          {filtered.length === 0 && (
            <p className="mt-10 text-center text-sm text-muted-foreground">No venues match “{q}”.</p>
          )}
        </section>
      </main>
    </div>
  );
}