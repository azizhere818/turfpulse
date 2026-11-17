import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { scanTime, type AdminGateRow } from "@/lib/admin";
import { Loading, LoadError } from "@/routes/admin/index";

export const Route = createFileRoute("/admin/gate")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Gate Activity — TurfPass Admin" },
      { name: "description", content: "Live gate scan log: granted and denied entry attempts." },
      { property: "og:title", content: "Gate Activity — TurfPass Admin" },
      { property: "og:description", content: "Live gate scan log: granted and denied entry attempts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: GateActivity,
});

function GateActivity() {
  const { data: rows = [], isPending, error } = useQuery({
    queryKey: ["admin-gate-logs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gate_logs")
        .select("id, scan_time, booking_id, status")
        .order("scan_time", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data as unknown as AdminGateRow[];
    },
    refetchInterval: 10_000,
  });

  if (isPending) return <Loading label="Loading gate scans…" />;
  if (error) return <LoadError message={error instanceof Error ? error.message : "Failed to load"} />;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Gate Activity</h1>
          <p className="mt-1 text-sm text-muted-foreground">Last 100 scans at your venues</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
          </span>
          Live — refreshes every 10s
        </div>
      </div>

      <div className="mt-5 overflow-x-auto rounded-xl border bg-card shadow-soft">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Scan Timestamp</TableHead>
              <TableHead>Booking</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((g) => {
              const granted = g.status === "granted";
              const denied = g.status === "denied";
              return (
                <TableRow key={g.id}>
                  <TableCell className="whitespace-nowrap">{scanTime(g.scan_time)}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {g.booking_id ? `#${g.booking_id.slice(0, 8).toUpperCase()}` : "—"}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={
                        granted
                          ? "bg-success-soft text-success"
                          : denied
                            ? "bg-destructive/10 text-destructive"
                            : undefined
                      }
                    >
                      {g.status.toUpperCase()}
                    </Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        {rows.length === 0 && (
          <p className="p-8 text-center text-sm text-muted-foreground">No gate scans yet.</p>
        )}
      </div>
    </div>
  );
}
