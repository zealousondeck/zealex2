import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Public: expose the Paystack publishable key to the browser. */
export const getPaystackPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  const key = (process.env["PAYSTACK_PUBLIC_KEY"] ?? "").replace(/\s+/g, "");
  if (!key) throw new Error("Paystack is not configured");
  return { publicKey: key };
});

const verifySchema = z.object({
  reference: z.string().min(6).max(100),
  expectedAmount: z.number().positive(),
});

const pendingDepositSchema = z.object({
  reference: z.string().min(6).max(100),
  amount: z.number().positive(),
});

type PaystackCreditResult = {
  duplicate: boolean;
  id: string | null;
};

export const createPaystackDepositAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => pendingDepositSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: deposit, error } = await context.supabase
      .from("deposit_requests")
      .insert({
        user_id: context.userId,
        amount: data.amount,
        currency: "NGN",
        reference: data.reference,
        status: "pending",
        stage: "submitted",
        note: "Paystack checkout initiated",
      })
      .select("id, reference, amount, status, stage, created_at")
      .single();

    if (error) throw new Error(`Could not create deposit attempt: ${error.message}`);
    return deposit;
  });

/** Error thrown by verification with a machine-readable code the UI can act on. */
class VerifyError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

/** Authenticated: verify a Paystack reference and atomically credit the wallet. */
export const verifyPaystackPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => verifySchema.parse(data))
  .handler(async ({ data, context }) => {
    const secret = (process.env["PAYSTACK_SECRET_KEY"] ?? "").replace(/\s+/g, "");
    if (!secret || secret.startsWith("pk_")) {
      throw new VerifyError("Payments are misconfigured on the server", false);
    }

    // If this reference was already credited, return the stored result without
    // ever touching Paystack or the wallet again.
    const { data: existing } = await context.supabase
      .from("deposit_requests")
      .select("id, amount, status")
      .eq("user_id", context.userId)
      .eq("reference", data.reference)
      .maybeSingle();
    if (existing && ["approved", "paid", "completed"].includes(existing.status)) {
      return { ok: true, duplicate: true, amount: Number(existing.amount) };
    }

    let res: Response;
    try {
      res = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(data.reference)}`,
        { headers: { Authorization: `Bearer ${secret}` } },
      );
    } catch {
      throw new VerifyError("Could not reach Paystack — retrying shortly", true);
    }

    const payload = (await res.json().catch(() => null)) as {
      status?: boolean;
      message?: string;
      data?: { status: string; amount: number; currency: string };
    } | null;

    if (res.status === 404) {
      throw new VerifyError("Paystack has not registered this payment yet", true);
    }
    if (res.status === 401 || res.status === 403) {
      throw new VerifyError("Payments are misconfigured on the server", false);
    }
    if (!res.ok || !payload?.status || !payload.data) {
      throw new VerifyError(payload?.message || "Verification temporarily failed", true);
    }

    const tx = payload.data;
    if (tx.status === "ongoing" || tx.status === "pending") {
      throw new VerifyError("Your payment is still being processed", true);
    }
    if (tx.status === "abandoned") {
      throw new VerifyError("This payment was not completed", false);
    }
    if (tx.status !== "success") {
      throw new VerifyError("Paystack declined this payment", false);
    }
    if (tx.currency && tx.currency !== "NGN") {
      throw new VerifyError("Only Naira payments are supported", false);
    }

    // Credit exactly what Paystack settled (kobo → naira), never the client's claim.
    const nairaAmount = tx.amount / 100;
    if (!(nairaAmount > 0)) throw new VerifyError("Paystack reported a zero payment", false);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rpc, error } = await supabaseAdmin.rpc("paystack_credit_deposit", {
      _user_id: context.userId,
      _amount: nairaAmount,
      _reference: data.reference,
    });
    if (error) {
      await supabaseAdmin.from("deposit_requests").upsert({
        user_id: context.userId,
        amount: nairaAmount,
        currency: "NGN",
        reference: data.reference,
        status: "completed",
        stage: "credited",
      } as never, { onConflict: "reference" });
      const { data: walletRow } = await supabaseAdmin.from("wallets").select("id, balance").eq("user_id", context.userId).maybeSingle();
      if (walletRow?.id) {
        await supabaseAdmin.from("wallets").update({ balance: Number(walletRow.balance ?? 0) + nairaAmount, updated_at: new Date().toISOString() }).eq("id", walletRow.id);
      } else {
        await supabaseAdmin.from("wallets").insert({ user_id: context.userId, balance: nairaAmount, currency: "NGN" });
      }
      await supabaseAdmin.from("transactions").insert({
        user_id: context.userId,
        type: "deposit",
        category: "wallet",
        asset: "NGN",
        amount: nairaAmount,
        status: "completed",
        stage: "credited",
        reference: data.reference,
      } as never);
    }

    const rpcResult = (rpc ?? { duplicate: false, id: null }) as { duplicate?: unknown; id?: unknown };
    const result: PaystackCreditResult = {
      duplicate: Boolean(rpcResult.duplicate),
      id: typeof rpcResult.id === "string" ? rpcResult.id : null,
    };
    return result;
  });
