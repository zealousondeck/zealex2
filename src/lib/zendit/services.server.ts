import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { zenditCall } from "./client";

function formatE164(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, "");
  if (cleaned.startsWith("+")) return cleaned;
  if (cleaned.startsWith("0") && cleaned.length === 11) return `+234${cleaned.slice(1)}`;
  if (/^\d{10,15}$/.test(cleaned)) return `+${cleaned}`;
  return cleaned;
}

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
      const msisdn = formatE164(data.recipient);
      return zenditCall("POST", "/topups/purchases", {
        offerId: data.offerId,
        transactionId,
        recipientPhoneNumber: msisdn,
        ...(data.value ? { value: { type: "PRICE", value: Math.round(data.value) } } : {}),
      });
    }
    if (data.kind === "ESIM") {
      return zenditCall("POST", "/esim/purchases", { offerId: data.offerId, transactionId });
    }
    return zenditCall("POST", "/vouchers/purchases", {
      offerId: data.offerId,
      transactionId,
      fields: [{ key: "accountId", value: data.recipient.trim() }],
      ...(data.value ? { value: { type: "PRICE", value: Math.round(data.value) } } : {}),
    });
  });