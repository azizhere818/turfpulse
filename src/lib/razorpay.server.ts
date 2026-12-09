import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { inrToPaise, isPaymentHoldActive } from "@/lib/razorpay.shared";

type RazorpayOrder = {
  id: string;
  amount: number;
  amount_paid?: number;
  currency: string;
  receipt?: string | null;
  status: string;
};

type RazorpayPayment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
};

type BookingPaymentState = {
  id: string;
  total_amount: number;
  status: string;
  payment_status: string;
  expires_at: string | null;
  razorpay_order_id: string | null;
};

type OrderCheckoutDetails = {
  order_id: string;
  amount: number;
  currency: "INR";
  key_id: string;
};

function getEnvironment(name: string) {
  const value = process.env[name];
  if (!value) throw new Error("Payment setup is incomplete. Please try again later.");
  return value;
}

function getDatabaseClient() {
  const url = getEnvironment("SUPABASE_URL");
  const key = getEnvironment("SUPABASE_PUBLISHABLE_KEY");
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

async function getBookingState(bookingId: string): Promise<BookingPaymentState | null> {
  const { data, error } = await getDatabaseClient().rpc("get_razorpay_booking_state", { _id: bookingId });
  if (error) {
    console.error("[Razorpay] Could not read booking payment state:", error.message);
    throw new Error("We couldn't check this booking. Please try again.");
  }
  return data?.[0] ?? null;
}

async function razorpayRequest<T>(path: string, method: "GET" | "POST" = "GET", body?: object): Promise<T> {
  const lovableKey = getEnvironment("LOVABLE_API_KEY");
  const connectionKey = getEnvironment("RAZORPAY_CONNECTION_KEY");
  const response = await fetch(`https://connector-gateway.lovable.dev/razorpay${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error(`[Razorpay] Request failed [${response.status}]: ${errorBody}`);
    throw new Error("Razorpay couldn't complete this request. Please try again.");
  }
  return (await response.json()) as T;
}

function validateOrder(order: RazorpayOrder, bookingId: string, amountPaise: number, storedOrderId?: string) {
  if (
    (storedOrderId && order.id !== storedOrderId) ||
    order.amount !== amountPaise ||
    order.currency !== "INR" ||
    order.receipt !== bookingId
  ) {
    throw new Error("The payment details don't match this booking. Please contact the venue.");
  }
}

async function storeOrderId(bookingId: string, orderId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("link_razorpay_order", {
    _booking_id: bookingId,
    _order_id: orderId,
  });
  if (error) {
    console.error("[Razorpay] Could not link order to booking:", error.message);
    throw new Error("We couldn't reserve this payment. Please try again.");
  }
  if (!data) {
    const state = await getBookingState(bookingId);
    if (!state?.razorpay_order_id) {
      throw new Error("This slot hold expired before checkout could start. Please choose another time.");
    }
    return state.razorpay_order_id;
  }
  return orderId;
}

function checkoutDetails(order: RazorpayOrder, keyId: string): OrderCheckoutDetails {
  return { order_id: order.id, amount: order.amount, currency: "INR", key_id: keyId };
}

export async function createOrderForBooking(bookingId: string): Promise<OrderCheckoutDetails> {
  const state = await getBookingState(bookingId);
  if (!state) throw new Error("We couldn't find this booking.");
  if (!isPaymentHoldActive(state)) {
    throw new Error("This slot hold has expired or is no longer payable. Please choose another time.");
  }

  const amountPaise = inrToPaise(Number(state.total_amount));
  const keyId = getEnvironment("RAZORPAY_CONNECTION_KEY_ID");
  if (state.razorpay_order_id) {
    const existing = await razorpayRequest<RazorpayOrder>(`/orders/${encodeURIComponent(state.razorpay_order_id)}`);
    validateOrder(existing, bookingId, amountPaise, state.razorpay_order_id);
    return checkoutDetails(existing, keyId);
  }

  const created = await razorpayRequest<RazorpayOrder>("/orders", "POST", {
    amount: amountPaise,
    currency: "INR",
    receipt: bookingId,
    notes: { bookingId },
  });
  validateOrder(created, bookingId, amountPaise);
  const linkedOrderId = await storeOrderId(bookingId, created.id);
  if (linkedOrderId !== created.id) {
    const existing = await razorpayRequest<RazorpayOrder>(`/orders/${encodeURIComponent(linkedOrderId)}`);
    validateOrder(existing, bookingId, amountPaise, linkedOrderId);
    return checkoutDetails(existing, keyId);
  }
  return checkoutDetails(created, keyId);
}

export async function verifyPaymentForBooking(input: {
  booking_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) {
  // The connected Razorpay secret stays inside Lovable's connector. Verify directly against Razorpay's records.
  void input.razorpay_signature;

  const state = await getBookingState(input.booking_id);
  if (!state || state.razorpay_order_id !== input.razorpay_order_id) {
    throw new Error("This payment doesn't match the booking. Please contact the venue.");
  }

  const amountPaise = inrToPaise(Number(state.total_amount));
  const orderPath = `/orders/${encodeURIComponent(input.razorpay_order_id)}`;
  const order = await razorpayRequest<RazorpayOrder>(orderPath);
  validateOrder(order, input.booking_id, amountPaise, input.razorpay_order_id);

  const payment = await razorpayRequest<RazorpayPayment>(`/payments/${encodeURIComponent(input.razorpay_payment_id)}`);
  if (
    payment.id !== input.razorpay_payment_id ||
    payment.order_id !== input.razorpay_order_id ||
    payment.amount !== amountPaise ||
    payment.currency !== "INR"
  ) {
    throw new Error("Razorpay's payment details don't match this booking.");
  }

  let capturedPayment = payment;
  if (payment.status === "authorized" && order.status === "attempted") {
    capturedPayment = await razorpayRequest<RazorpayPayment>(
      `/payments/${encodeURIComponent(payment.id)}/capture`,
      "POST",
      { amount: amountPaise, currency: "INR" },
    );
  }

  const finalOrder =
    capturedPayment.status === "captured" && order.status !== "paid"
      ? await razorpayRequest<RazorpayOrder>(orderPath)
      : order;
  if (
    capturedPayment.status !== "captured" ||
    finalOrder.status !== "paid" ||
    finalOrder.amount_paid !== amountPaise
  ) {
    return {
      confirmed: false,
      message: "Payment is still processing. Please wait a moment before trying again.",
    };
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("confirm_razorpay_booking", {
    _booking_id: input.booking_id,
    _order_id: input.razorpay_order_id,
    _payment_id: input.razorpay_payment_id,
  });
  if (error) {
    console.error("[Razorpay] Could not confirm captured payment:", error.message);
    throw new Error("Payment was received, but we couldn't confirm the booking. Please contact the venue.");
  }
  if (!data) {
    return {
      confirmed: false,
      message: "Payment was received, but this slot is no longer available. Please contact the venue.",
    };
  }
  return { confirmed: true, message: null };
}