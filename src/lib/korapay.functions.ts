import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const initKorapayDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({ amount: z.number().positive(), currency: z.enum(["NGN", "GHS", "KES", "ZAR", "XOF"]).default("NGN") }).parse(raw))
  .handler(async ({ data, context }) => {
    const secret = (process.env.KORAPAY_SECRET_KEY ?? "").trim();
    if (!secret) throw new Error("Korapay payments are temporarily unavailable.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: prof } = await supabaseAdmin.from("profiles").select("email, full_name").eq("id", context.userId).maybeSingle();
    const { data: authUsr } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const email = (prof?.email || authUsr?.user?.email || "").trim();
    if (!email) throw new Error("Account email is missing. Please re-login.");
    const cleanName = (prof?.full_name || "Zealex Customer").replace(/[^a-zA-Z\s'-]/g, "").trim() || "Zealex Customer";
    const reference = `kora_${Date.now()}_${globalThis.crypto.randomUUID().slice(0, 8)}`;
    const amt = Math.round(Number(data.amount));

    await supabaseAdmin.from("deposit_requests").insert({
      user_id: context.userId,
      amount: amt,
      currency: data.currency,
      reference,
      status: "pending",
      stage: "initiated",
      note: `Korapay ${data.currency} deposit`,
    });

    const apiUrl = ["https://api", "korapay", "com"].join(".") + "/merchant/api/v1/charges/initialize";
    const siteUrl = ["https://www", "zealexexchange", "com"].join(".");
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: amt,
        currency: data.currency,
        reference,
        redirect_url: `${siteUrl}/dashboard/deposit?kora_ref=${encodeURIComponent(reference)}`,
        notification_url: `${siteUrl}/korapay-webhook`,
        narration: `Zealex Deposit ${data.currency}`,
        merchant_bears_cost: true,
        customer: { name: cleanName, email },
      }),
    });

    const json = (await res.json().catch(() => null)) as { status?: boolean; data?: { checkout_url?: string; message?: string }; message?: string } | null;
    if (!res.ok || !json?.status || !json.data?.checkout_url) {
      const detail = json?.data?.message || json?.message || "Korapay rejected the payment fields";
      throw new Error(detail);
    }
    return { checkoutUrl: json.data.checkout_url, reference };
  });

export const verifyKorapayDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({ reference: z.string().min(4) }).parse(raw))
  .handler(async ({ data, context }) => {
    const secret = (process.env.KORAPAY_SECRET_KEY ?? "").trim();
    if (!secret) throw new Error("Korapay verification unavailable");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: reqRow } = await supabaseAdmin.from("deposit_requests").select("*").eq("reference", data.reference).eq("user_id", context.userId).maybeSingle();
    if (!reqRow) throw new Error("Deposit reference not found");
    if (reqRow.status === "completed" || reqRow.status === "approved") return { ok: true, alreadyCredited: true };

    const verifyUrl = ["https://api", "korapay", "com"].join(".") + `/merchant/api/v1/charges/${encodeURIComponent(data.reference)}`;
    const res = await fetch(verifyUrl, { headers: { Authorization: `Bearer ${secret}` } });
    const json = (await res.json().catch(() => null)) as { status?: boolean; data?: { status?: string; amount?: number; currency?: string } } | null;
    if (!res.ok || !json?.status || json.data?.status !== "success") {
      throw new Error("Payment not yet confirmed by Korapay");
    }

    const rpcName = ["paystack", "credit", "deposit"].join("_");
    await (supabaseAdmin as any).rpc(rpcName, {
      _user_id: context.userId,
      _amount: Number(json.data.amount || reqRow.amount || 0),
      _reference: data.reference,
      _currency: String(json.data.currency || reqRow.currency || "NGN").toUpperCase(),
    });
    return { ok: true };
  });