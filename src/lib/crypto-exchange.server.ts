import { notifyAdminTelegram } from "@/lib/telegram.server";
import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { computeNairaPayout, roundMoney } from "@/lib/finance";
import { fetchCryptoMarketData } from "@/lib/crypto-market.functions";
import { fetchCryptoSellRate } from "@/lib/sogo/crypto";

const SUPPORTED: Record<string, string[]> = {
  BTC: ["Bitcoin"],
  ETH: ["ERC20"],
  USDT: ["TRC20", "ERC20", "BEP20"],
  BNB: ["BEP20"],
  SOL: ["Solana"],
};

const schema = z.object({
  symbol: z.enum(["BTC", "ETH", "USDT", "BNB", "SOL"]),
  network: z.string().min(1).max(30),
  amount: z.number().finite().positive().max(1_000_000_000),
  txHash: z.string().trim().max(256).default(""),
  proofPath: z.string().max(500).optional(),
});

export const submitCryptoSellServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => schema.parse(data))
  .handler(async ({ data, context }) => {
    if (!SUPPORTED[data.symbol]?.includes(data.network)) throw new Error("Unsupported asset network");
    const txHash = data.txHash.trim();
    if (!txHash && !data.proofPath) throw new Error("Add a transaction hash or upload proof of transfer");
    if (txHash && !/^[a-zA-Z0-9:_-]{20,256}$/.test(txHash)) throw new Error("Transaction hash format is invalid");
    if (data.proofPath && data.proofPath !== "pending_manual_upload" && !data.proofPath.startsWith(`${context.userId}/crypto/`)) {
      throw new Error("Invalid proof image path");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rateRow, error: rateError } = await supabaseAdmin
      .from("crypto_rates")
      .select("buy_rate")
      .eq("symbol", data.symbol)
      .eq("is_active", true)
      .maybeSingle();
    if (rateError) throw new Error("Unable to load current crypto rate");

    let rate = 0;
    try {
      const sogo = await fetchCryptoSellRate(data.symbol, data.amount);
      rate = Number(sogo.rate);
    } catch {
      // Fall back to the same live-market/admin-margin quote shown in the sell form.
      const [{ data: settings }, market] = await Promise.all([
        supabaseAdmin.from("app_settings").select("value").eq("key", "crypto_margins").maybeSingle(),
        fetchCryptoMarketData(),
      ]);
      const margins = (settings?.value ?? {}) as Record<string, unknown>;
      const margin = Number(margins[data.symbol] ?? 0);
      const marketPrice = market.prices.find((row) => row.symbol === data.symbol)?.ngn ?? 0;
      const baseRate = marketPrice > 0 ? marketPrice : Number(rateRow?.buy_rate ?? 0);
      rate = baseRate > 0 ? baseRate * (1 - margin / 100) : 0;
    }
    rate = roundMoney(rate);
    const payout = computeNairaPayout(data.amount, rate);
    if (!(rate > 0) || !(payout > 0)) throw new Error("Current payout rate is unavailable; try again shortly");

    if (txHash) {
      const { data: duplicate, error: duplicateError } = await supabaseAdmin
        .from("transactions")
        .select("id")
        .eq("category", "crypto")
        .ilike("crypto_tx_hash", txHash)
        .maybeSingle();
      if (duplicateError) throw new Error("Could not check whether this transaction hash was already submitted");
      if (duplicate) throw new Error("This blockchain transaction has already been submitted");
    }

    const reference = `CX-${crypto.randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;
    const notes = [
      `Network: ${data.network}`,
      txHash ? `Tx hash: ${txHash}` : null,
      `Quoted rate: ₦${rate.toLocaleString("en-NG")} / ${data.symbol}`,
    ].filter(Boolean).join(" · ");

    const { error: insertError } = await (supabaseAdmin as any).from("transactions").insert({
      user_id: context.userId,
      type: "sell",
      category: "crypto",
      asset: data.symbol,
      amount: payout,
      quantity: data.amount,
      status: "pending",
      stage: "submitted",
      reference,
      proof_path: data.proofPath ?? null,
      reviewer_notes: notes,
      crypto_network: data.network,
      crypto_tx_hash: txHash || null,
      rate_snapshot: rate,
    });
    if (insertError?.code === "23505") throw new Error("This blockchain transaction has already been submitted");
    if (insertError) throw new Error("Unable to record the crypto sell order");

    const { error: notificationError } = await supabaseAdmin.from("notifications").insert({
      user_id: context.userId,
      title: "Crypto order submitted",
      body: `Your ${data.amount} ${data.symbol} (${data.network}) order is under review. Reference ${reference}`,
      category: "trade",
    });
    if (notificationError) console.error("[crypto sell] notification insert failed", notificationError.message);
    await notifyAdminTelegram(`<b>New Sell Crypto Order</b>\nRef: <code>${reference}</code>\nAsset: ${data.amount} ${data.symbol} (${data.network})\nPayout: NGN ${payout.toLocaleString()}`); return { reference, payout, rate };
  });
