import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { eisyCall } from "./client";

const s = z.object({
  firstName: z.string().min(1), lastName: z.string().min(1), phone: z.string().min(6),
  idType: z.enum(["PASSPORT", "NATIONAL_ID", "DRIVERS_LICENSE", "NIN", "BVN"]),
  idNumber: z.string().min(4), dateOfBirth: z.string().min(8),
  line1: z.string().min(3), city: z.string().min(2), state: z.string().min(2),
  zipCode: z.string().min(3), country: z.string().min(2).default("NG"),
  cardBrand: z.enum(["Visa", "Mastercard"]).default("Mastercard"),
  amountUsd: z.number().min(2).max(5000),
});

export const createEisyVirtualCard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => s.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("profiles").select("email").eq("id", context.userId).single();
    const c = await eisyCall<{ id: string }>("POST", "/api/v1/customers", {
      email: p?.email, firstName: data.firstName, lastName: data.lastName, phone: data.phone, externalRef: context.userId,
    });
    await eisyCall("POST", `/api/v1/customers/${c.id}/kyc`, {
      idType: data.idType, idNumber: data.idNumber, phoneNumber: data.phone, dateOfBirth: data.dateOfBirth,
      line1: data.line1, city: data.city, state: data.state, zipCode: data.zipCode, country: data.country,
    });
    return eisyCall("POST", `/api/v1/customers/${c.id}/cards`, {
      amount: data.amountUsd, cardBrand: data.cardBrand, cardCurrency: "USD",
      addressType: "default", clientReference: `card_${crypto.randomUUID().slice(0, 12)}`,
    });
  });
