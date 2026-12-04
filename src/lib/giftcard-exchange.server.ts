import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { computeNairaPayout, roundMoney } from "@/lib/finance";

const schema = z.object({
  brand: z.string().trim().min(1).max(100),
  currency: z.string().trim().length(3),
  cardType: z.enum(["Physical", "E-code"]),
  country: z.string().trim().length(2),
  amount: z.number().finite().positive().max(1_000_000),
  notes: z.string().trim().max(1000).default(""),
  proofPath: z.string().max(500).optional(),
});

export const submitManualGiftCardTradeServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => schema.parse(data))
  .handler(async ({ data, context }) => {
    if (data.cardType === "E-code") {
      throw new Error("Manual E-code gift card review is not enabled yet. Do not submit redemption codes here.");
    }
    if (!data.proofPath || data.proofPath === "pending_manual_upload") {
      throw new Error("A successfully uploaded physical card photo is required");
    }
    if (!data.proofPath.startsWith(`${context.userId}/giftcard/`)) throw new Error("Invalid gift card proof path");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: kyc, error: kycError } = await supabaseAdmin
      .from("kyc_submissions")
      .select("status")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (kycError) throw new Error("Could not confirm your verification status");
    if (kyc?.status !== "approved") throw new Error("Approved identity verification is required before trading");

    const { data: rate, error: rateError } = await supabaseAdmin
      .from("giftcard_rates")
      .select("id, brand, currency, card_type, buy_rate, min_amount, is_active")
      .ilike("brand", data.brand)
      .eq("currency", data.currency.toUpperCase())
      .eq("card_type", data.cardType)
      .eq("is_active", true)
      .maybeSingle();
    if (rateError) throw new Error("Unable to load the active gift card rate");
    if (!rate || Number(rate.buy_rate) <= 0) throw new Error("No active purchase rate is available for this gift card");
    if (Number(rate.min_amount) > 0 && data.amount < Number(rate.min_amount)) {
      throw new Error(`Minimum accepted value is ${Number(rate.min_amount)}`);
    }

    const { data: proof, error: proofError } = await supabaseAdmin.storage.from("Trades").download(data.proofPath);
    if (proofError || !proof) throw new Error("Gift card proof could not be verified");
    if (proof.size > 2 * 1024 * 1024 || !["image/jpeg", "image/png"].includes(proof.type)) {
      throw new Error("Gift card proof must be JPEG or PNG and no larger than 2 MB");
    }

    const rateSnapshot = roundMoney(Number(rate.buy_rate));
    const payout = computeNairaPayout(data.amount, rateSnapshot);
    if (!(payout > 0)) throw new Error("Rate unavailable — please try again shortly");
    const reference = `GM-${crypto.randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;
    const reviewerNotes = [
      `Currency: ${data.currency.toUpperCase()}`,
      `Card type: Physical`,
      `Country: ${data.country.toUpperCase()}`,
      `Quoted rate: ₦${rateSnapshot.toLocaleString("en-NG")} per ${data.currency.toUpperCase()} unit`,
      data.notes.trim() ? `User notes: ${data.notes.trim()}` : null,
    ].filter(Boolean).join(" · ");

    const { error: insertError } = await (supabaseAdmin as any).from("transactions").insert({
      user_id: context.userId,
      type: "sell",
      category: "giftcard",
      asset: rate.brand,
      amount: payout,
      quantity: data.amount,
      status: "pending",
      stage: "submitted",
      reference,
      proof_path: data.proofPath,
      reviewer_notes: reviewerNotes,
      rate_snapshot: rateSnapshot,
      giftcard_rate_id: rate.id,
    });
    if (insertError) throw new Error("Unable to record the gift card trade");

    const { error: notificationError } = await supabaseAdmin.from("notifications").insert({
      user_id: context.userId,
      title: "Gift card trade submitted",
      body: `Your ${rate.brand} card (${data.currency.toUpperCase()} ${data.amount}) is under review. Reference ${reference}.`,
      category: "trade",
    });
    if (notificationError) console.error("[gift card] notification insert failed", notificationError.message);
    return { reference, payout, rate: rateSnapshot };
  });
