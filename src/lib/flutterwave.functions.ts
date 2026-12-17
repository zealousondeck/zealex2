import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const initFlutterwaveDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ amount: z.number().positive(), currency: z.enum(["NGN", "GHS", "KES", "ZAR", "XOF"]).default("NGN") }).parse(d))
  .handler(async ({ data, context }) => {
    const key = (process.env.FLUTTERWAVE_SECRET_KEY ?? "").trim();
    if (!key) throw new Error("Flutterwave payments are temporarily unavailable.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("profiles").select("email, full_name").eq("id", context.userId).single();
    const txRef = `flw_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    await supabaseAdmin.from("deposit_requests").insert({
      user_id: context.userId, amount: data.amount, currency: data.currency, reference: txRef, status: "pending", stage: "initiated", note: `Flutterwave ${data.currency} deposit`,
    });
    const r = await fetch(["https://api", "flutterwave", "com"].join(".") + "/v3/payments", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_ref: txRef, amount: data.amount, currency: data.currency,
        redirect_url: ["https://www", "zealexexchange", "com"].join(".") + "/dashboard/deposit",
        customer: { email: p?.email, name: p?.full_name || "Zealex User" },
        meta: { user_id: context.userId, currency: data.currency },
        customizations: { title: "Zealex Exchange", description: `Wallet deposit (${data.currency})` },
      }),
    });
    const j = (await r.json().catch(() => null)) as { status?: string; data?: { link?: string }; message?: string } | null;
    if (!r.ok || j?.status !== "success" || !j.data?.link) throw new Error(j?.message || "Unable to start Flutterwave checkout");
    return { link: j.data.link, reference: txRef };
  });
