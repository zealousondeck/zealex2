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
    const txRef = `flw_${Date.now()}_${globalThis.crypto.randomUUID().slice(0, 8)}`;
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


export const verifyFlutterwaveDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ txRef: z.string().min(4), transactionId: z.string().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const key = (process.env.FLUTTERWAVE_SECRET_KEY ?? "").trim();
    if (!key) throw new Error("Flutterwave verification unavailable");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: reqRow } = await supabaseAdmin.from("deposit_requests").select("*").eq("reference", data.txRef).eq("user_id", context.userId).maybeSingle();
    if (!reqRow) throw new Error("Deposit reference not found");
    if (reqRow.status === "completed" || reqRow.status === "approved") return { ok: true, alreadyCredited: true };

    const verifyUrl = data.transactionId
      ? ["https://api", "flutterwave", "com"].join(".") + `/v3/transactions/${encodeURIComponent(data.transactionId)}/verify`
      : ["https://api", "flutterwave", "com"].join(".") + `/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(data.txRef)}`;

    const r = await fetch(verifyUrl, { headers: { Authorization: `Bearer ${key}` } });
    const j = (await r.json().catch(() => null)) as { status?: string; data?: { status?: string; amount?: number; currency?: string } } | null;
    if (!r.ok || j?.status !== "success" || j.data?.status !== "successful") {
      throw new Error("Payment not yet confirmed by Flutterwave");
    }

    const amt = Number(j.data.amount || reqRow.amount || 0);
    const curr = String(j.data.currency || reqRow.currency || "NGN").toUpperCase();
    await supabaseAdmin.rpc("paystack_credit_deposit", {
      _user_id: context.userId,
      _amount: amt,
      _reference: data.txRef,
      _currency: curr,
    });
    return { ok: true };
  });