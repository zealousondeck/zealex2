import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { eisyCall } from "./client";

export const issueVirtualCardServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ amountUsd: z.number().min(2).max(5000), brand: z.enum(["Visa", "Mastercard"]).default("Mastercard") }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: prof } = await supabaseAdmin.from("profiles").select("full_name, email, phone").eq("id", context.userId).single();
    const parts = (prof?.full_name || "Zealex User").trim().split(/\s+/);
    const cust = await eisyCall<{ id: string }>("POST", "/api/v1/customers", {
      email: prof?.email,
      firstName: parts[0] || "Zealex",
      lastName: parts.slice(1).join(" ") || "User",
      phone: prof?.phone || "+2348000000000",
      externalRef: context.userId,
    });
    const ref = `vc_${crypto.randomUUID().slice(0, 12)}`;
    const card = await eisyCall<{ id: string; maskedNumber: string; lastFour: string; status: string }>("POST", `/api/v1/customers/${cust.id}/cards`, {
      amount: data.amountUsd,
      cardBrand: data.brand,
      cardCurrency: "USD",
      addressType: "default",
      clientReference: ref,
    });
    return { card, reference: ref };
  });