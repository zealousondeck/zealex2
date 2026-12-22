import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { giftCards } from "@/lib/market-data";
import { roundMoney } from "@/lib/finance";
import { isValidGiftCardEcode } from "@/lib/giftcard-validation";
import { notifyAdminTelegram } from "@/lib/telegram.server";

export const listGiftCardCatalog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    return giftCards.map((c) => ({
      name: c.brand,
      slug: c.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      currency: c.currency || "USD",
      countries: ["US", "UK", "EU", "CA"],
      cardTypes: ["Physical", "E-code"],
      subTypes: [],
      minAmount: 5,
      maxAmount: 5000,
    }));
  });

export const listGiftCardRates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("giftcard_rates").select("brand, buy_rate, sell_rate");
    return (data ?? []).map((r) => ({
      name: String(r.brand ?? ""),
      brand: String(r.brand ?? ""),
      slug: String(r.brand ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      buy_rate: Number(r.buy_rate ?? 0),
      sell_rate: Number(r.sell_rate ?? 0),
      rate: Number(r.buy_rate ?? r.sell_rate ?? 0),
    }));
  });

const giftCardSellSchema = z.object({
  slug: z.string().min(1).max(100),
  cardCountry: z.string().min(2).max(10),
  cardType: z.enum(["ecode", "physical"]),
  cardCurrency: z.string().min(3).max(5),
  cardAmount: z.number().positive().max(99999),
  additionalInfo: z.string().min(2).max(1000),
  redemptionCode: z.string().trim().max(64).optional(),
  subType: z.string().max(100).optional(),
  specificCountry: z.string().max(100).optional(),
  giftCardPhotoPaths: z.array(z.string().max(500)).max(5).optional(),
});

export const submitGiftCardSell = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => giftCardSellSchema.parse(data))
  .handler(async ({ data, context }) => {
    if (data.cardType === "ecode" && (!data.redemptionCode || !isValidGiftCardEcode(data.redemptionCode))) {
      throw new Error("Enter a valid e-code (10-64 letters or numbers).");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: kyc } = await supabaseAdmin
      .from("kyc_submissions")
      .select("status")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (kyc?.status !== "approved") {
      throw new Error("Approved identity verification is required before selling gift cards.");
    }

    const { data: rateRow } = await supabaseAdmin
      .from("giftcard_rates")
      .select("brand, buy_rate, sell_rate")
      .ilike("brand", `%${data.slug.replace(/-/g, " ")}%`)
      .maybeSingle();

    const baseCard = giftCards.find((g) => g.brand.toLowerCase().includes(data.slug.replace(/-/g, " "))) ?? giftCards[0];
    const unitRate = Number(rateRow?.buy_rate ?? rateRow?.sell_rate ?? baseCard.ratePerUnit ?? 1150);
    const ngnPayout = roundMoney(data.cardAmount * unitRate);
    const reference = `GS-${crypto.randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
    const brandTitle = rateRow?.brand ?? baseCard.brand;

    const noteParts = [
      `Brand: ${brandTitle} (${data.cardCountry})`,
      `Format: ${data.cardType.toUpperCase()} · Face Value: ${data.cardCurrency} ${data.cardAmount}`,
      `Rate: ₦${unitRate.toLocaleString("en-NG")}/${data.cardCurrency}`,
      data.redemptionCode ? `E-Code: ${data.redemptionCode}` : "",
      data.giftCardPhotoPaths?.length ? `Photos: ${data.giftCardPhotoPaths.join(", ")}` : "",
      data.additionalInfo,
    ].filter(Boolean).join(" | ");

    const { error } = await supabaseAdmin.from("transactions").insert({
      user_id: context.userId,
      type: "sell",
      category: "giftcard",
      asset: brandTitle,
      amount: ngnPayout,
      quantity: data.cardAmount,
      rate: unitRate,
      status: "pending",
      stage: "submitted",
      reference,
      note: noteParts,
    } as never);
    if (error) throw new Error(error.message || "Could not submit gift card trade");

    await notifyAdminTelegram(
      `<b>New Sell Gift Card Order</b>\nRef: <code>${reference}</code>\nCard: ${brandTitle} (${data.cardCurrency} ${data.cardAmount} · ${data.cardCountry})\nEst. Payout: NGN ${ngnPayout.toLocaleString()}`
    );

    return { providerReference: reference, providerStatus: "submitted" };
  });