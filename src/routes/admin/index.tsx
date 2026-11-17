import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, CalendarCheck, IndianRupee, Loader2, ScanLine } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { formatINR } from "@/lib/turf";
import {
  dayLabel,
  fillDailyTrend,
  fillHourlyCounts,
  shortHour,
  type AdminOverview,
} from "@/lib/admin";

export const Route = createFileRoute("/admin/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Overview & Analytics — TurfPass Admin" },
      { name: "description", content: "Revenue, bookings and check-in analytics for your venues." },
      { property: "og:title", content: "Overview & Analytics — TurfPass Admin" },
      { property: "og:description", content: "Revenue, bookings and check-in analytics for your venues." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Overview,
});

const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
} as const;

function Overview() {
  const { data, isPending, error } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_overview");
      if (error) throw error;
      return data as unknown as AdminOverview;
    },
    refetchInterval: 30_000,
  });

  if (isPending) return <Loading label="Loading dashboard…" />;
  if (error) return <LoadError message={error instanceof Error ? error.message : "Failed to load"} />;
  if (!data) return null;

  const trend = fillDailyTrend(data.trend ?? [], 14);
  const hours = fillHourlyCounts(data.hours ?? []);

  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight">Overview & Analytics</h1>
      <p className="mt-1 text-sm text-muted-foreground">Across all venues you manage · refreshes every 30s</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi icon={IndianRupee} label="Total Revenue" value={formatINR(Number(data.revenue))} />
        <Kpi icon={CalendarCheck} label="Total Bookings" value={String(data.bookings)} />
        <Kpi icon={ScanLine} label="Today's Check-ins" value={String(data.checkins)} />
        <Kpi icon={Building2} label="Active Venues" value={String(data.venues)} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-5 shadow-soft">
          <h2 className="text-sm font-semibold">Revenue trend</h2>
          <p className="text-xs text-muted-foreground">Daily revenue, last 14 days</p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={dayLabel}
                  tick={{ fontSize: 11 }}
                  stroke="var(--muted-foreground)"
                  tickLine={false}
                  axisLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tickFormatter={(v: number) => (v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`)}
                  tick={{ fontSize: 11 }}
                  stroke="var(--muted-foreground)"
                  tickLine={false}
                  axisLine={false}
                  width={52}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v) => [formatINR(Number(v)), "Revenue"]}
                  labelFormatter={(l) => dayLabel(String(l))}
                />
                <Area type="monotone" dataKey="amount" stroke="var(--accent)" strokeWidth={2} fill="url(#revFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border bg-card p-5 shadow-soft">
          <h2 className="text-sm font-semibold">Peak booking hours</h2>
          <p className="text-xs text-muted-foreground">Slot occupancy by hour of day</p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hours} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="hour"
                  tickFormatter={shortHour}
                  tick={{ fontSize: 10 }}
                  stroke="var(--muted-foreground)"
                  tickLine={false}
                  axisLine={false}
                  interval={1}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11 }}
                  stroke="var(--muted-foreground)"
                  tickLine={false}
                  axisLine={false}
                  width={32}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                  formatter={(v) => [`${v} booking${Number(v) === 1 ? "" : "s"}`, "Occupancy"]}
                  labelFormatter={(l) => shortHour(Number(l))}
                />
                <Bar dataKey="count" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}

function Kpi({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof IndianRupee;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-soft">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <p className="mt-2 font-mono text-2xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <p className="flex items-center gap-2 p-10 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </p>
  );
}

export function LoadError({ message }: { message: string }) {
  return <p className="p-10 text-sm text-destructive">{message}</p>;
}
