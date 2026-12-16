import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { zenditCall } from "./client";

const s = z.object({
  kind: z.enum(["TOPUP", "ESIM", "VOUCHER"]),
  offerId: z.string().min(1),
  recipient: z.string().min(4),
  value: z.number().positive().optional(),
});

export const submitZenditPurchase = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => s.parse(d))
  .handler(async ({ data }) => {
    const transactionId = `zd_${crypto.randomUUID().slice(0, 12)}`;
    if (data.kind === "TOPUP") {
      return zenditCall("POST", "/topups/purchases", {
        offerId: data.offerId, transactionId, recipientPhoneNumber: data.recipient,
        ...(data.value ? { value: { type: "PRICE", value: Math.round(data.value) } } : {}),
      });
    }
    if (data.kind === "ESIM") {
      return zenditCall("POST", "/esim/purchases", { offerId: data.offerId, transactionId });
    }
    return zenditCall("POST", "/vouchers/purchases", {
      offerId: data.offerId, transactionId,
      fields: [{ key: "accountId", value: data.recipient }],
      ...(data.value ? { value: { type: "PRICE", value: Math.round(data.value) } } : {}),
    });
  });
