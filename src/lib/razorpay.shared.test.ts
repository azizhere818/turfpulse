import { describe, expect, it } from "vitest";
import { inrToPaise, isPaymentHoldActive } from "@/lib/razorpay.shared";

describe("Razorpay booking payment rules", () => {
  it("keeps an unpaid pending booking payable before its expiry", () => {
    const now = Date.parse("2026-12-08T12:00:00.000Z");
    expect(
      isPaymentHoldActive(
        { status: "pending", payment_status: "unpaid", expires_at: "2026-12-08T12:10:00.000Z" },
        now,
      ),
    ).toBe(true);
  });

  it("releases an unpaid pending booking at or after its expiry", () => {
    const now = Date.parse("2026-12-08T12:10:00.000Z");
    expect(
      isPaymentHoldActive(
        { status: "pending", payment_status: "unpaid", expires_at: "2026-12-08T12:10:00.000Z" },
        now,
      ),
    ).toBe(false);
  });

  it("does not treat a paid or confirmed booking as payable", () => {
    const expires_at = "2026-12-08T12:10:00.000Z";
    expect(isPaymentHoldActive({ status: "confirmed", payment_status: "paid", expires_at })).toBe(false);
    expect(isPaymentHoldActive({ status: "pending", payment_status: "paid", expires_at })).toBe(false);
  });

  it("converts rupees to integer paise for Razorpay orders", () => {
    expect(inrToPaise(1234.5)).toBe(123450);
    expect(() => inrToPaise(0.5)).toThrow("This booking amount cannot be paid online.");
  });
});