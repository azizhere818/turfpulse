ALTER TABLE public.bookings
  ADD COLUMN expires_at timestamptz,
  ADD COLUMN razorpay_order_id text,
  ADD COLUMN razorpay_payment_id text;

UPDATE public.bookings
SET expires_at = created_at + interval '10 minutes'
WHERE status = 'pending' AND expires_at IS NULL;

CREATE INDEX bookings_slot_lock_idx
  ON public.bookings (venue_id, pitch, booking_date, start_time, end_time)
  WHERE status <> 'cancelled';
CREATE UNIQUE INDEX bookings_razorpay_order_id_uq
  ON public.bookings (razorpay_order_id)
  WHERE razorpay_order_id IS NOT NULL;
CREATE UNIQUE INDEX bookings_razorpay_payment_id_uq
  ON public.bookings (razorpay_payment_id)
  WHERE razorpay_payment_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_booking(_venue_id uuid, _full_name text, _email text, _phone text, _pitch text, _date date, _start_hour integer, _duration integer)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v public.venues;
  c_id uuid;
  b_id uuid;
  s time;
  e time;
BEGIN
  SELECT * INTO v FROM public.venues WHERE id = _venue_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Venue not found'; END IF;
  IF length(trim(_full_name)) < 2 OR length(_full_name) > 100 THEN RAISE EXCEPTION 'Invalid name'; END IF;
  IF _email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR length(_email) > 255 THEN RAISE EXCEPTION 'Invalid email'; END IF;
  IF _phone !~ '^\+?[0-9 ]{7,20}$' THEN RAISE EXCEPTION 'Invalid phone'; END IF;
  IF NOT (_pitch = ANY(v.pitches)) THEN RAISE EXCEPTION 'Invalid pitch'; END IF;
  IF _date < current_date THEN RAISE EXCEPTION 'Date is in the past'; END IF;
  IF _duration < 1 OR _duration > 6 OR _start_hour < v.open_hour OR _start_hour + _duration > v.close_hour THEN
    RAISE EXCEPTION 'Slot outside operating hours';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(_venue_id::text || ':' || _pitch || ':' || _date::text, 0));
  s := make_time(_start_hour, 0, 0);
  e := make_time(_start_hour + _duration, 0, 0);
  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.venue_id = _venue_id AND b.pitch = _pitch AND b.booking_date = _date
      AND b.status <> 'cancelled'
      AND (b.status <> 'pending' OR b.expires_at > now())
      AND b.start_time < e AND b.end_time > s
  ) THEN
    RAISE EXCEPTION 'This slot is already booked';
  END IF;

  INSERT INTO public.customers (full_name, email, phone_number)
  VALUES (trim(_full_name), lower(trim(_email)), trim(_phone))
  ON CONFLICT (phone_number) DO UPDATE
    SET full_name = EXCLUDED.full_name, email = EXCLUDED.email
  RETURNING id INTO c_id;

  INSERT INTO public.bookings (venue_id, customer_id, pitch, booking_date, start_time, end_time, total_amount, qr_token_hash, expires_at)
  VALUES (_venue_id, c_id, _pitch, _date, s, e, v.hourly_rate * _duration, gen_random_uuid()::text, now() + interval '10 minutes')
  RETURNING id INTO b_id;
  RETURN b_id;
END $function$;

CREATE OR REPLACE FUNCTION public.get_booked_hours(_venue_id uuid, _pitch text, _date date)
RETURNS TABLE(start_time time without time zone, end_time time without time zone)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT b.start_time, b.end_time
  FROM public.bookings b
  WHERE b.venue_id = _venue_id AND b.pitch = _pitch AND b.booking_date = _date
    AND b.status <> 'cancelled'
    AND (b.status <> 'pending' OR b.expires_at > now());
$function$;

CREATE OR REPLACE FUNCTION public.get_booking(_id uuid)
RETURNS TABLE(id uuid, venue_name text, venue_address text, pitch text, booking_date date, start_time time without time zone, end_time time without time zone, total_amount numeric, status text, payment_status text, qr_token_hash text, full_name text, phone_number text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT b.id, v.name, v.address, b.pitch, b.booking_date, b.start_time, b.end_time, b.total_amount, b.status,
    b.payment_status,
    CASE WHEN b.status = 'confirmed' AND b.payment_status = 'paid' THEN b.qr_token_hash ELSE '' END,
    CASE WHEN b.status = 'confirmed' AND b.payment_status = 'paid' THEN c.full_name ELSE '' END,
    CASE WHEN b.status = 'confirmed' AND b.payment_status = 'paid' THEN c.phone_number ELSE '' END
  FROM public.bookings b
  JOIN public.venues v ON v.id = b.venue_id
  JOIN public.customers c ON c.id = b.customer_id
  WHERE b.id = _id;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_booking_status(_id uuid, _status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE b public.bookings;
BEGIN
  IF _status NOT IN ('pending', 'confirmed', 'cancelled') OR _status IS NULL THEN
    RAISE EXCEPTION 'Invalid booking status';
  END IF;
  SELECT * INTO b FROM public.bookings WHERE id = _id FOR UPDATE;
  IF NOT FOUND OR NOT public.manages_venue(b.venue_id) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(b.venue_id::text || ':' || b.pitch || ':' || b.booking_date::text, 0));
  IF _status <> 'cancelled' AND EXISTS (
    SELECT 1 FROM public.bookings x
    WHERE x.id <> b.id AND x.venue_id = b.venue_id AND x.pitch = b.pitch AND x.booking_date = b.booking_date
      AND x.status <> 'cancelled'
      AND (x.status <> 'pending' OR x.expires_at > now())
      AND x.start_time < b.end_time AND x.end_time > b.start_time
  ) THEN
    RAISE EXCEPTION 'This slot has another booking';
  END IF;
  UPDATE public.bookings SET status = _status WHERE id = _id;
END $function$;

CREATE OR REPLACE FUNCTION public.get_razorpay_booking_state(_id uuid)
RETURNS TABLE(id uuid, total_amount numeric, status text, payment_status text, expires_at timestamptz, razorpay_order_id text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT b.id, b.total_amount, b.status, b.payment_status, b.expires_at, b.razorpay_order_id
  FROM public.bookings b
  WHERE b.id = _id;
$function$;
REVOKE ALL ON FUNCTION public.get_razorpay_booking_state(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_razorpay_booking_state(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.link_razorpay_order(_booking_id uuid, _order_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF _order_id IS NULL OR length(_order_id) < 8 OR length(_order_id) > 100 THEN RETURN false; END IF;
  UPDATE public.bookings
  SET razorpay_order_id = _order_id
  WHERE id = _booking_id AND status = 'pending' AND payment_status = 'unpaid'
    AND expires_at > now() AND (razorpay_order_id IS NULL OR razorpay_order_id = _order_id);
  RETURN FOUND;
END $function$;
REVOKE ALL ON FUNCTION public.link_razorpay_order(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_razorpay_order(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.confirm_razorpay_booking(_booking_id uuid, _order_id text, _payment_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE b public.bookings;
BEGIN
  SELECT * INTO b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF NOT FOUND OR b.razorpay_order_id IS DISTINCT FROM _order_id THEN RETURN false; END IF;
  IF b.status = 'confirmed' AND b.payment_status = 'paid' AND b.razorpay_payment_id = _payment_id THEN
    RETURN true;
  END IF;
  IF b.status <> 'pending' OR b.payment_status <> 'unpaid' OR _payment_id IS NULL OR length(_payment_id) > 100 THEN
    RETURN false;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(b.venue_id::text || ':' || b.pitch || ':' || b.booking_date::text, 0));
  IF EXISTS (
    SELECT 1 FROM public.bookings x
    WHERE x.id <> b.id AND x.venue_id = b.venue_id AND x.pitch = b.pitch AND x.booking_date = b.booking_date
      AND x.status <> 'cancelled'
      AND (x.status <> 'pending' OR x.expires_at > now())
      AND x.start_time < b.end_time AND x.end_time > b.start_time
  ) THEN
    UPDATE public.bookings
    SET status = 'cancelled', payment_status = 'paid', razorpay_payment_id = _payment_id
    WHERE id = _booking_id;
    RETURN false;
  END IF;

  UPDATE public.bookings
  SET status = 'confirmed', payment_status = 'paid', razorpay_payment_id = _payment_id
  WHERE id = _booking_id;
  RETURN FOUND;
END $function$;
REVOKE ALL ON FUNCTION public.confirm_razorpay_booking(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_razorpay_booking(uuid, text, text) TO service_role;