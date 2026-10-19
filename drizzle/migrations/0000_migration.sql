CREATE TABLE public.venues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text NOT NULL,
  hourly_rate numeric(10,2) NOT NULL,
  operating_hours text NOT NULL,
  open_hour int NOT NULL DEFAULT 6,
  close_hour int NOT NULL DEFAULT 23,
  pitches text[] NOT NULL DEFAULT ARRAY['Pitch-1','Pitch-2'],
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.venues TO anon, authenticated;
GRANT ALL ON public.venues TO service_role;
ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Venues are public" ON public.venues FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL,
  phone_number text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.customers TO service_role;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  pitch text NOT NULL,
  booking_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  total_amount numeric(10,2) NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  payment_status text NOT NULL DEFAULT 'unpaid',
  qr_token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.bookings TO service_role;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.create_booking(
  _venue_id uuid, _full_name text, _email text, _phone text,
  _pitch text, _date date, _start_hour int, _duration int
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.venues; c_id uuid; b_id uuid; s time; e time;
BEGIN
  SELECT * INTO v FROM venues WHERE id = _venue_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Venue not found'; END IF;
  IF length(trim(_full_name)) < 2 OR length(_full_name) > 100 THEN RAISE EXCEPTION 'Invalid name'; END IF;
  IF _email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR length(_email) > 255 THEN RAISE EXCEPTION 'Invalid email'; END IF;
  IF _phone !~ '^\+?[0-9 ]{7,20}$' THEN RAISE EXCEPTION 'Invalid phone'; END IF;
  IF NOT (_pitch = ANY(v.pitches)) THEN RAISE EXCEPTION 'Invalid pitch'; END IF;
  IF _date < current_date THEN RAISE EXCEPTION 'Date is in the past'; END IF;
  IF _duration < 1 OR _duration > 6 OR _start_hour < v.open_hour OR _start_hour + _duration > v.close_hour THEN
    RAISE EXCEPTION 'Slot outside operating hours'; END IF;
  s := make_time(_start_hour, 0, 0);
  e := make_time(_start_hour + _duration, 0, 0);
  IF EXISTS (SELECT 1 FROM bookings WHERE venue_id = _venue_id AND pitch = _pitch AND booking_date = _date
             AND status <> 'cancelled' AND start_time < e AND end_time > s) THEN
    RAISE EXCEPTION 'This slot is already booked'; END IF;
  INSERT INTO customers (full_name, email, phone_number) VALUES (trim(_full_name), lower(trim(_email)), trim(_phone))
  ON CONFLICT (phone_number) DO UPDATE SET full_name = EXCLUDED.full_name, email = EXCLUDED.email
  RETURNING id INTO c_id;
  INSERT INTO bookings (venue_id, customer_id, pitch, booking_date, start_time, end_time, total_amount, qr_token_hash)
  VALUES (_venue_id, c_id, _pitch, _date, s, e, v.hourly_rate * _duration, gen_random_uuid()::text)
  RETURNING id INTO b_id;
  RETURN b_id;
END $$;

CREATE OR REPLACE FUNCTION public.get_booking(_id uuid)
RETURNS TABLE (id uuid, venue_name text, venue_address text, pitch text, booking_date date, start_time time, end_time time,
  total_amount numeric, status text, payment_status text, qr_token_hash text, full_name text, phone_number text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT b.id, v.name, v.address, b.pitch, b.booking_date, b.start_time, b.end_time, b.total_amount, b.status,
    b.payment_status, b.qr_token_hash, c.full_name, c.phone_number
  FROM bookings b JOIN venues v ON v.id = b.venue_id JOIN customers c ON c.id = b.customer_id WHERE b.id = _id;
$$;

CREATE OR REPLACE FUNCTION public.get_booked_hours(_venue_id uuid, _pitch text, _date date)
RETURNS TABLE (start_time time, end_time time) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT start_time, end_time FROM bookings WHERE venue_id = _venue_id AND pitch = _pitch AND booking_date = _date AND status <> 'cancelled';
$$;

REVOKE ALL ON FUNCTION public.create_booking FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_booking FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_booked_hours FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_booking TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_booking TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_booked_hours TO anon, authenticated;

INSERT INTO public.venues (name, address, hourly_rate, operating_hours, open_hour, close_hour, pitches) VALUES
('Greenfield Arena', 'Indiranagar, Bengaluru', 1200, '6:00 AM – 11:00 PM', 6, 23, ARRAY['Pitch-1','Pitch-2','Pitch-3']),
('Kickoff Turf Club', 'Bandra West, Mumbai', 1500, '5:00 AM – 12:00 AM', 5, 24, ARRAY['Pitch-1','Pitch-2']),
('Striker''s Den', 'Koramangala, Bengaluru', 1000, '6:00 AM – 10:00 PM', 6, 22, ARRAY['5-a-side','7-a-side']),
('Boundary Line Sports', 'Hauz Khas, New Delhi', 900, '7:00 AM – 11:00 PM', 7, 23, ARRAY['Pitch-1','Pitch-2']),
('Midfield Grounds', 'Gachibowli, Hyderabad', 1100, '6:00 AM – 11:00 PM', 6, 23, ARRAY['Pitch-1','Pitch-2','Pitch-3','Pitch-4']),
('The Pavilion Courts', 'Anna Nagar, Chennai', 800, '6:00 AM – 9:00 PM', 6, 21, ARRAY['Court-A','Court-B']);