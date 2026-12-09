export type PaymentBookingState = {
  status: string;
  payment_status: string;
  expires_at: string | null;
};

export function isPaymentHoldActive(state: PaymentBookingState, now = Date.now()) {
  return (
    state.status === "pending" &&
    state.payment_status === "unpaid" &&
    state.expires_at !== null &&
    Date.parse(state.expires_at) > now
  );
}

export function inrToPaise(amount: number) {
  const paise = Math.round(amount * 100);
  if (!Number.isFinite(amount) || !Number.isSafeInteger(paise) || paise < 100) {
    throw new Error("This booking amount cannot be paid online.");
  }
  return paise;
}