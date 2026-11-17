import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatINR, formatTime } from "@/lib/turf";
import { bookingDate, type AdminBookingRow } from "@/lib/admin";
import { Loading, LoadError } from "@/routes/admin/index";

export const Route = createFileRoute("/admin/bookings")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Bookings Management — TurfPass Admin" },
      { name: "description", content: "Search bookings and confirm or cancel them." },
      { property: "og:title", content: "Bookings Management — TurfPass Admin" },
      { property: "og:description", content: "Search bookings and confirm or cancel them." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Bookings,
});

function Bookings() {
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");

  const { data: rows = [], isPending, error } = useQuery({
    queryKey: ["admin-bookings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bookings")
        .select(
          "id, pitch, booking_date, start_time, end_time, total_amount, status, payment_status, customers(full_name, phone_number), venues(name)",
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as AdminBookingRow[];
    },
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.rpc("admin_set_booking_status", { _id: id, _status: status });
      if (error) throw error;
    },
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      toast.success(`Booking ${vars.status}`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not update booking"),
  });

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((r) =>
      `${r.customers?.full_name ?? ""} ${r.customers?.phone_number ?? ""}`
        .toLowerCase()
        .includes(needle),
    );
  }, [rows, q]);

  if (isPending) return <Loading label="Loading bookings…" />;
  if (error) return <LoadError message={error instanceof Error ? error.message : "Failed to load"} />;

  const busyId = setStatus.isPending ? setStatus.variables?.id : undefined;

  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight">Bookings Management</h1>
      <p className="mt-1 text-sm text-muted-foreground">{rows.length} bookings across your venues</p>

      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by customer name or phone number"
        className="mt-5 max-w-sm"
      />

      <div className="mt-4 overflow-x-auto rounded-xl border bg-card shadow-soft">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Venue</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Slot</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-medium">{b.customers?.full_name ?? "—"}</TableCell>
                <TableCell className="whitespace-nowrap">{b.customers?.phone_number ?? "—"}</TableCell>
                <TableCell>
                  {b.venues?.name ?? "—"}
                  <span className="ml-1 text-xs text-muted-foreground">· {b.pitch}</span>
                </TableCell>
                <TableCell className="whitespace-nowrap">{bookingDate(b.booking_date)}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {formatTime(b.start_time)} – {formatTime(b.end_time)}
                </TableCell>
                <TableCell className="font-mono">{formatINR(Number(b.total_amount))}</TableCell>
                <TableCell><StatusBadge value={b.status} /></TableCell>
                <TableCell>
                  <Badge variant="outline" className={b.payment_status === "paid" ? "text-success" : "text-warning"}>
                    {b.payment_status === "paid" ? "Paid" : "Unpaid"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    {b.status !== "confirmed" && b.status !== "cancelled" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === b.id}
                        onClick={() => setStatus.mutate({ id: b.id, status: "confirmed" })}
                      >
                        Confirm
                      </Button>
                    )}
                    {b.status !== "cancelled" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-destructive"
                        disabled={busyId === b.id}
                        onClick={() => setStatus.mutate({ id: b.id, status: "cancelled" })}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {filtered.length === 0 && (
          <p className="p-8 text-center text-sm text-muted-foreground">
            {rows.length === 0 ? "No bookings yet." : `No bookings match “${q}”.`}
          </p>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ value }: { value: string }) {
  const cls =
    value === "confirmed"
      ? "bg-success-soft text-success"
      : value === "pending"
        ? "bg-warning-soft text-warning"
        : "bg-destructive/10 text-destructive";
  return <Badge variant="outline" className={cls}>{value.charAt(0).toUpperCase() + value.slice(1)}</Badge>;
}
