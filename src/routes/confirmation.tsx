import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { QRCodeCanvas } from "qrcode.react";
import { useRef } from "react";
import { z } from "zod";
import { CheckCircle2, Download } from "lucide-react";
import { Header } from "@/components/Header";
import { Button } from "@/components/ui/button";
import { bookingQuery, formatINR, formatTime } from "@/lib/turf";
import turfTwilight from "@/assets/venues/turf-twilight.jpg";

export const Route = createFileRoute("/confirmation")({
  validateSearch: z.object({ booking_id: z.string().uuid() }),
  head: () => ({
    meta: [
      { title: "Your QR pass — TurfPulse" },
      { name: "description", content: "Your booking confirmation and venue entry QR pass." },
      { property: "og:title", content: "Your QR pass — TurfPulse" },
      { property: "og:description", content: "Your booking confirmation and venue entry QR pass." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  ssr: false,
  loaderDeps: ({ search }) => ({ id: search.booking_id }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(bookingQuery(deps.id)),
  component: Confirmation,
  errorComponent: () => <Missing />,
  notFoundComponent: () => <Missing />,
});

function Missing() {
  return (
    <div className="min-h-screen">
      <Header />
      <p className="p-10 text-center text-sm text-muted-foreground">
        Booking not found. <Link to="/" className="text-accent underline">Back to Home</Link>
      </p>
    </div>
  );
}

function Confirmation() {
  const { booking_id } = Route.useSearch();
  const { data: b } = useSuspenseQuery(bookingQuery(booking_id));
  const qrRef = useRef<HTMLDivElement>(null);
  if (!b) return <Missing />;

  const download = () => {
    const canvas = qrRef.current?.querySelector("canvas");
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `turfpass-${b.id.slice(0, 8)}.png`;
    a.click();
  };

  const date = new Date(b.booking_date + "T00:00:00").toLocaleDateString("en-IN", {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
  });
  const confirmed = b.status === "confirmed" && b.payment_status === "paid";
  const paid = b.payment_status === "paid";

  return (
    <div className="min-h-screen pb-12">
      <Header />
      <main className="mx-auto max-w-md px-4 pt-6 sm:pt-8">
        <section className="relative isolate flex min-h-52 flex-col justify-end overflow-hidden rounded-lg bg-primary px-5 py-6 sm:min-h-60 sm:px-7 sm:py-7">
          <img src={turfTwilight} alt="Football turf under the evening lights" width={1536} height={1024} className="absolute inset-0 -z-20 h-full w-full object-cover" />
          <div className="absolute inset-0 -z-10 hero-shade" />
          <span className={`mb-3 inline-flex w-fit items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-semibold ${confirmed ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>
            <CheckCircle2 className="h-3.5 w-3.5" /> {confirmed ? "Booking confirmed" : "Payment not complete"}
          </span>
          <h1 className="text-2xl font-semibold leading-tight text-primary-foreground">{confirmed ? "You're all set" : "Your slot isn't confirmed yet"}</h1>
          <p className="mt-1 text-base font-medium text-hero-copy">{b.venue_name}</p>
          <p className="mt-1 text-sm text-hero-copy">{b.venue_address}</p>
        </section>

        <div className="mt-4 overflow-hidden rounded-lg border bg-card shadow-soft">
          {confirmed ? <div className="flex flex-col items-center border-b border-dashed p-6">
            <div ref={qrRef} className="rounded-md border bg-card p-3">
              <QRCodeCanvas value={b.qr_token_hash} size={200} level="M" marginSize={1} />
            </div>
            <p className="mt-4 max-w-xs text-center text-xs text-muted-foreground">
              Show this QR code at the physical venue gate for automated check-in.
            </p>
            <p className="mt-2 font-mono text-[11px] text-muted-foreground">#{b.id.slice(0, 8).toUpperCase()}</p>
          </div> : <p className="border-b border-dashed p-6 text-center text-sm text-muted-foreground">
            Complete payment from the booking page to confirm this slot and receive your entry pass.
          </p>}

          <dl className="divide-y text-sm">
            <Row label="Venue" value={<><div className="font-medium">{b.venue_name}</div><div className="text-muted-foreground">{b.venue_address}</div></>} />
            <Row label="Date" value={date} />
            <Row label="Time" value={`${formatTime(b.start_time)} – ${formatTime(b.end_time)}`} />
            <Row label="Pitch" value={b.pitch} />
            {confirmed && <Row label="Name" value={b.full_name} />}
            {confirmed && <Row label="Phone" value={b.phone_number} />}
            <Row label="Amount" value={<span className="font-mono">{formatINR(Number(b.total_amount))}</span>} />
            <Row label="Status" value={
              <div className="flex flex-wrap justify-end gap-1.5">
                <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${confirmed ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>
                  Status: {confirmed ? "Confirmed" : b.status === "cancelled" ? "Cancelled" : "Pending"}
                </span>
                <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${paid ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>
                  Payment: {paid ? "Paid" : "Pending"}
                </span>
              </div>
            } />
          </dl>
        </div>

        <div className="mt-5 grid gap-2">
          {confirmed && <Button onClick={download} className="h-11 rounded-md">
            <Download className="h-4 w-4" /> Download Pass / Save QR
          </Button>}
          <Button asChild variant="outline" className="h-11 rounded-md">
            <Link to="/">Back to Home</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 py-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right">{value}</dd>
    </div>
  );
}
