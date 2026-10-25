CREATE TYPE public.app_role AS ENUM ('admin');
CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, role public.app_role NOT NULL, UNIQUE(user_id,role));
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own roles" ON public.user_roles FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE TABLE public.venue_admins (venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE, user_id uuid NOT NULL, PRIMARY KEY(venue_id,user_id));
GRANT SELECT ON public.venue_admins TO authenticated;
GRANT ALL ON public.venue_admins TO service_role;
ALTER TABLE public.venue_admins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own assignments" ON public.venue_admins FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role) $$;
REVOKE ALL ON FUNCTION public.has_role(uuid,public.app_role) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated,service_role;
CREATE FUNCTION public.manages_venue(_venue_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.has_role(auth.uid(),'admin') AND EXISTS(SELECT 1 FROM public.venue_admins WHERE venue_id=_venue_id AND user_id=auth.uid()) $$;
REVOKE ALL ON FUNCTION public.manages_venue(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.manages_venue(uuid) TO authenticated,service_role;
GRANT SELECT ON public.bookings,public.customers TO authenticated;
GRANT ALL ON public.bookings,public.customers,public.venues TO service_role;
CREATE POLICY "Owners read managed bookings" ON public.bookings FOR SELECT TO authenticated USING(public.manages_venue(venue_id));
CREATE POLICY "Owners read booking customers" ON public.customers FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.bookings b WHERE b.customer_id=customers.id AND public.manages_venue(b.venue_id)));
CREATE TABLE public.gate_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), venue_id uuid NOT NULL REFERENCES public.venues(id), booking_id uuid REFERENCES public.bookings(id), scan_time timestamptz NOT NULL DEFAULT now(), status text NOT NULL CHECK(status IN ('granted','denied')));
GRANT SELECT ON public.gate_logs TO authenticated;
GRANT ALL ON public.gate_logs TO service_role;
ALTER TABLE public.gate_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read managed gate logs" ON public.gate_logs FOR SELECT TO authenticated USING(public.manages_venue(venue_id));
CREATE INDEX gate_logs_venue_time ON public.gate_logs(venue_id,scan_time DESC);
CREATE INDEX bookings_venue_date ON public.bookings(venue_id,booking_date);
ALTER PUBLICATION supabase_realtime ADD TABLE public.gate_logs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
CREATE FUNCTION public.admin_overview() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
WITH owned AS (SELECT v.* FROM public.venues v WHERE public.manages_venue(v.id)), b AS (SELECT b.*,v.hourly_rate, extract(epoch FROM (b.end_time-b.start_time))/3600 AS duration FROM public.bookings b JOIN owned v ON v.id=b.venue_id), revenue AS (SELECT booking_date,sum(hourly_rate*duration) amount FROM b WHERE status='completed' OR payment_status='paid' GROUP BY booking_date), hours AS (SELECT h,count(*) count FROM b CROSS JOIN generate_series(0,23) h WHERE status<>'cancelled' AND start_time<make_time(h+1,0,0) AND end_time>make_time(h,0,0) GROUP BY h)
SELECT jsonb_build_object('revenue',coalesce((SELECT sum(amount) FROM revenue),0),'bookings',(SELECT count(*) FROM b),'venues',(SELECT count(*) FROM owned),'checkins',(SELECT count(*) FROM public.gate_logs g JOIN owned v ON v.id=g.venue_id WHERE g.status='granted' AND (g.scan_time AT TIME ZONE 'Asia/Kolkata')::date=(now() AT TIME ZONE 'Asia/Kolkata')::date),'trend',coalesce((SELECT jsonb_agg(jsonb_build_object('date',booking_date,'amount',amount) ORDER BY booking_date) FROM revenue),'[]'::jsonb),'hours',coalesce((SELECT jsonb_agg(jsonb_build_object('hour',h,'count',count) ORDER BY h) FROM hours),'[]'::jsonb)) INTO result;
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_overview() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_overview() TO authenticated;
CREATE FUNCTION public.admin_set_booking_status(_id uuid,_status text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.bookings;
BEGIN
IF _status NOT IN ('pending','confirmed','cancelled') OR _status IS NULL THEN RAISE EXCEPTION 'Invalid booking status'; END IF;
SELECT * INTO b FROM public.bookings WHERE id=_id FOR UPDATE;
IF NOT FOUND OR NOT public.manages_venue(b.venue_id) THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
IF _status<>'cancelled' AND EXISTS(SELECT 1 FROM public.bookings x WHERE x.id<>b.id AND x.venue_id=b.venue_id AND x.pitch=b.pitch AND x.booking_date=b.booking_date AND x.status<>'cancelled' AND x.start_time<b.end_time AND x.end_time>b.start_time) THEN RAISE EXCEPTION 'This slot has another booking'; END IF;
UPDATE public.bookings SET status=_status WHERE id=_id;
END $$;
REVOKE ALL ON FUNCTION public.admin_set_booking_status(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_set_booking_status(uuid,text) TO authenticated;