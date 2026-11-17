import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { QRCodeCanvas } from "qrcode.react";
import { useRef } from "react";
import { z } from "zod";
import { CheckCircle2, Download } from "lucide-react";
import { Header } from "@/components/Header";
import { bookingQuery, formatINR, formatTime } from "@/lib/turf";

export const Route = createFileRoute("/confirmation")({
  validateSearch: z.object({ booking_id: z.string().uuid() }),
  head: () => ({
    meta: [
      { title: "Your QR pass — TurfPass" },
      { name: "description", content: "Your booking confirmation and venue entry QR pass." },
      { property: "og:title", content: "Your QR pass — TurfPass" },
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
  const paid = b.payment_status === "paid";

  return (
    <div className="min-h-screen pb-12">
      <Header />
      <main className="mx-auto max-w-md px-4 pt-8">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-xs font-medium text-success">
            <CheckCircle2 className="h-3.5 w-3.5" /> Booking Confirmed 🎉
          </span>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">You're all set</h1>
        </div>

        <div className="mt-6 overflow-hidden rounded-xl border bg-card shadow-soft">
          <div className="flex flex-col items-center border-b border-dashed p-6">
            <div ref={qrRef} className="rounded-lg border bg-card p-3">
              <QRCodeCanvas value={b.qr_token_hash} size={200} level="M" marginSize={1} />
            </div>
            <p className="mt-4 max-w-xs text-center text-xs text-muted-foreground">
              Show this QR code at the physical venue gate for automated check-in.
            </p>
            <p className="mt-2 font-mono text-[11px] text-muted-foreground">#{b.id.slice(0, 8).toUpperCase()}</p>
          </div>

          <dl className="divide-y text-sm">
            <Row label="Venue" value={<><div className="font-medium">{b.venue_name}</div><div className="text-muted-foreground">{b.venue_address}</div></>} />
            <Row label="Date" value={date} />
            <Row label="Time" value={`${formatTime(b.start_time)} – ${formatTime(b.end_time)}`} />
            <Row label="Pitch" value={b.pitch} />
            <Row label="Name" value={b.full_name} />
            <Row label="Phone" value={b.phone_number} />
            <Row label="Amount" value={<span className="font-mono">{formatINR(Number(b.total_amount))}</span>} />
            <Row label="Status" value={
              <div className="flex flex-wrap justify-end gap-1.5">
                <span className="rounded-md bg-success-soft px-2 py-0.5 text-xs font-medium text-success">Status: Confirmed</span>
                <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${paid ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>
                  Payment: {paid ? "Paid" : "Pending"}
                </span>
              </div>
            } />
          </dl>
        </div>

        <div className="mt-5 grid gap-2">
          <button onClick={download}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90">
            <Download className="h-4 w-4" /> Download Pass / Save QR
          </button>
          <Link to="/" className="inline-flex h-11 items-center justify-center rounded-lg border bg-card text-sm font-medium transition hover:bg-muted">
            Back to Home
          </Link>
        </div>
      </main>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 py-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}
