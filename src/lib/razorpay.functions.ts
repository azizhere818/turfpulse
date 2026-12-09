import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const createRazorpayOrder = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ booking_id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { createOrderForBooking } = await import("@/lib/razorpay.server");
    return createOrderForBooking(data.booking_id);
  });

export const verifyRazorpayPayment = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        booking_id: z.string().uuid(),
        razorpay_order_id: z.string().regex(/^order_[A-Za-z0-9]+$/).max(100),
        razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]+$/).max(100),
        razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { verifyPaymentForBooking } = await import("@/lib/razorpay.server");
    return verifyPaymentForBooking(data);
  });