import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const formatINR = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

export const formatHour = (h: number) => {
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:00 ${h < 12 || h === 24 ? "AM" : "PM"}`;
};

export const formatTime = (t: string) => formatHour(Number(t.slice(0, 2)));

export const totalPrice = (rate: number, hours: number) => rate * hours;

export const venuesQuery = queryOptions({
  queryKey: ["venues"],
  queryFn: async () => {
    const { data, error } = await supabase.from("venues").select("*").order("name");
    if (error) throw error;
    return data;
  },
});

export const venueQuery = (id: string) =>
  queryOptions({
    queryKey: ["venue", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("venues").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const bookingQuery = (id: string) =>
  queryOptions({
    queryKey: ["booking", id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_booking", { _id: id });
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });
