import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { z } from "zod";
import { ArrowLeft, MapPin, Minus, Plus } from "lucide-react";
import { Header } from "@/components/Header";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { formatHour, formatINR, totalPrice, venueQuery } from "@/lib/turf";
import turfDaylight from "@/assets/venues/turf-daylight.jpg";

export const Route = createFileRoute("/book")({
  validateSearch: z.object({ venue_id: z.string().uuid() }),
  head: () => ({
    meta: [
      { title: "Book a slot — TurfPulse" },
      { name: "description", content: "Pick a date, time and pitch to reserve your turf." },
      { property: "og:title", content: "Book a slot — TurfPulse" },
      { property: "og:description", content: "Pick a date, time and pitch to reserve your turf." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  ssr: false,
  loaderDeps: ({ search }) => ({ id: search.venue_id }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(venueQuery(deps.id)),
  component: BookPage,
  errorComponent: () => <Fallback text="Couldn't load this venue." />,
  notFoundComponent: () => <Fallback text="Venue not found." />,
});

function Fallback({ text }: { text: string }) {
  return (
    <div className="min-h-screen">
      <Header />
      <div className="p-10 text-center text-sm text-muted-foreground">
        {text} <Link to="/" className="text-accent underline">Back to venues</Link>
      </div>
    </div>
  );
}

const schema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(100),
  email: z.string().trim().email("Enter a valid email").max(255),
  phone: z.string().trim().regex(/^\+?[0-9 ]{7,20}$/, "Enter a valid phone number"),
});

type Errs = { full_name?: string; email?: string; phone?: string; start?: string; form?: string };

const todayISO = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

const field =
  "h-11 w-full rounded-md border bg-card px-3 text-sm outline-none transition focus:border-accent focus:ring-2 focus:ring-ring/20";

function BookPage() {
  const { venue_id } = Route.useSearch();
  const { data: venue } = useSuspenseQuery(venueQuery(venue_id));
  const navigate = useNavigate();

  const [form, setForm] = useState({ full_name: "", email: "", phone: "" });
  const [date, setDate] = useState(todayISO());
  const [pitch, setPitch] = useState(venue?.pitches[0] ?? "");
  const [start, setStart] = useState<number | null>(null);
  const [duration, setDuration] = useState(1);
  const [errors, setErrors] = useState<Errs>({});
  const [submitting, setSubmitting] = useState(false);

  const { data: booked = [] } = useQuery({
    queryKey: ["booked", venue_id, pitch, date],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_booked_hours", { _venue_id: venue_id, _pitch: pitch, _date: date });
      if (error) throw error;
      return data;
    },
    enabled: !!venue && !!pitch,
  });

  const slots = useMemo(() => {
    if (!venue) return [];
    const now = new Date();
    const isToday = date === todayISO();
    const out: { h: number; disabled: boolean }[] = [];
    for (let h = venue.open_hour; h < venue.close_hour; h++) {
      const taken = booked.some((b) => Number(b.start_time.slice(0, 2)) <= h && Number(b.end_time.slice(0, 2)) > h);
      out.push({ h, disabled: taken || (isToday && h <= now.getHours()) });
    }
    return out;
  }, [venue, booked, date]);

  if (!venue) return <Fallback text="Venue not found." />;

  const rate = Number(venue.hourly_rate);
  const maxDuration = start === null ? 6 : Math.min(6, venue.close_hour - start);
  const rangeFree =
    start === null || slots.filter((s) => s.h >= start && s.h < start + duration).every((s) => !s.disabled);
  const total = totalPrice(rate, duration);

  const submit = async () => {
    const parsed = schema.safeParse(form);
    const errs: Errs = {};
    if (!parsed.success) parsed.error.issues.forEach((i) => (errs[String(i.path[0]) as keyof Errs] = i.message));
    if (start === null) errs.start = "Pick a start time";
    else if (!rangeFree) errs.start = "Selected duration overlaps a booked slot";
    setErrors(errs);
    if (Object.keys(errs).length || !parsed.success || start === null) return;

    setSubmitting(true);
    const { data, error } = await supabase.rpc("create_booking", {
      _venue_id: venue.id,
      _full_name: parsed.data.full_name,
      _email: parsed.data.email,
      _phone: parsed.data.phone,
      _pitch: pitch,
      _date: date,
      _start_hour: start,
      _duration: duration,
    });
    setSubmitting(false);
    if (error || !data) {
      setErrors({ form: error?.message ?? "Booking failed, please try again." });
      return;
    }
    navigate({ to: "/confirmation", search: { booking_id: data } });
  };

  return (
    <div className="min-h-screen pb-28 sm:pb-12">
      <Header />
      <main className="mx-auto max-w-2xl px-4 pt-6 sm:pt-8">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> All venues
        </Link>

        <div className="mt-4 overflow-hidden rounded-lg border bg-card shadow-soft">
          <div className="relative isolate flex min-h-52 flex-col justify-end overflow-hidden bg-primary px-5 py-6 sm:min-h-64 sm:px-8 sm:py-8">
            <img src={turfDaylight} alt="A bright, green football turf" width={1536} height={1024} className="absolute inset-0 -z-20 h-full w-full object-cover" />
            <div className="absolute inset-0 -z-10 hero-shade" />
            <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase text-hero-kicker">
              <span className="h-2 w-2 bg-success" /> Book your game
            </p>
            <h1 className="text-2xl font-semibold leading-tight text-primary-foreground sm:text-3xl">{venue.name}</h1>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-hero-copy">
              <MapPin className="h-4 w-4 shrink-0" /> <span>{venue.address}</span>
            </p>
          </div>

          <div className="space-y-6 p-5">
            <Section title="Your details">
              <Input label="Full name" error={errors.full_name}>
                <input className={field} value={form.full_name} autoComplete="name"
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
              </Input>
              <Input label="Email address" error={errors.email}>
                <input className={field} type="email" value={form.email} autoComplete="email"
                  onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </Input>
              <Input label="Phone number" error={errors.phone}>
                <input className={field} type="tel" value={form.phone} autoComplete="tel" placeholder="+91 98765 43210"
                  onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </Input>
            </Section>

            <Section title="Slot">
              <div className="grid grid-cols-2 gap-3">
                <Input label="Date">
                  <input className={field} type="date" min={todayISO()} value={date}
                    onChange={(e) => { setDate(e.target.value); setStart(null); }} />
                </Input>
                <Input label="Court / Pitch">
                  <select className={field} value={pitch} onChange={(e) => { setPitch(e.target.value); setStart(null); }}>
                    {venue.pitches.map((p) => <option key={p}>{p}</option>)}
                  </select>
                </Input>
              </div>

              <Input label="Start time" error={errors.start}>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {slots.map((s) => {
                    const inRange = start !== null && s.h >= start && s.h < start + duration;
                    return (
                      <button key={s.h} type="button" disabled={s.disabled}
                        onClick={() => { setStart(s.h); setDuration((d) => Math.min(d, venue.close_hour - s.h)); }}
                        className={`h-10 rounded-md border text-xs font-medium transition disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground/50 disabled:line-through ${
                          s.h === start ? "border-primary bg-primary text-primary-foreground"
                          : inRange ? "border-primary/40 bg-secondary" : "bg-card hover:border-foreground/30"}`}>
                        {formatHour(s.h)}
                      </button>
                    );
                  })}
                </div>
              </Input>

              <Input label="Duration">
                <div className="flex h-11 items-center justify-between rounded-md border bg-card px-1.5">
                  <button type="button" aria-label="Decrease duration" disabled={duration <= 1}
                    onClick={() => setDuration((d) => d - 1)}
                    className="grid h-8 w-8 place-items-center rounded-md hover:bg-muted disabled:opacity-40">
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="text-sm font-medium">
                    {duration} hr{duration > 1 ? "s" : ""}
                    {start !== null && <span className="text-muted-foreground"> · until {formatHour(start + duration)}</span>}
                  </span>
                  <button type="button" aria-label="Increase duration" disabled={duration >= maxDuration}
                    onClick={() => setDuration((d) => d + 1)}
                    className="grid h-8 w-8 place-items-center rounded-md hover:bg-muted disabled:opacity-40">
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </Input>
            </Section>

            <div className="rounded-md bg-muted p-4 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>{formatINR(rate)} × {duration} hr{duration > 1 ? "s" : ""}</span>
                <span className="font-mono">{formatINR(total)}</span>
              </div>
              <div className="mt-2 flex justify-between border-t border-border pt-2 font-semibold">
                <span>Total</span><span className="font-mono">{formatINR(total)}</span>
              </div>
            </div>

            {errors.form && <p className="text-sm text-destructive">{errors.form}</p>}

            <Button onClick={submit} disabled={submitting}
              className="hidden h-11 w-full rounded-md sm:inline-flex">
              {submitting ? "Booking…" : "Confirm & Book Field"}
            </Button>
          </div>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card p-4 shadow-bar sm:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-4">
          <div>
            <p className="text-xs text-muted-foreground">Total</p>
            <p className="font-mono font-semibold">{formatINR(total)}</p>
          </div>
          <Button onClick={submit} disabled={submitting}
            className="h-11 flex-1 rounded-md">
            {submitting ? "Booking…" : "Confirm & Book Field"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function Input({ label, error, children }: { label: string; error?: string | undefined; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {error && <span className="block text-xs text-destructive">{error}</span>}
    </label>
  );
}
