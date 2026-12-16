import { notifyAdminTelegram } from "@/lib/telegram.server";
import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { roundMoney } from "@/lib/finance";
import { fetchCryptoMarketData } from "@/lib/crypto-market.functions";
import { quidaxRequest } from "@/lib/quidax/client";
import { createBitrefillOrder } from "@/lib/bitrefill/client";
import { eisyCall } from "@/lib/eisy/client";

const buyCryptoSchema = z.object({
  symbol: z.enum(["BTC", "ETH", "USDT", "BNB", "SOL"]),
  network: z.string().min(1).max(30),
  ngnAmount: z.number().finite().positive().min(1000).max(100_000_000),
  walletAddress: z.string().trim().min(10).max(200),
});

const buyGiftCardSchema = z.object({
  brand: z.string().trim().min(1).max(100),
  country: z.string().trim().min(1).max(60),
  usdAmount: z.number().finite().positive().min(5).max(5000),
  ngnAmount: z.number().finite().positive().min(500).max(50_000_000),
  recipientEmail: z.string().trim().email(),
});

export async function logProviderErrorForAdmin(params: {
  provider: string;
  action: string;
  userId?: string;
  details: Record<string, unknown>;
}) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("audit_logs").insert({
      admin_id: params.userId ?? null,
      action: `provider.error.${params.action}`,
      entity: `provider:${params.provider}`,
      entity_type: "provider",
      entity_id: params.provider,
      details: {
        provider: params.provider,
        user_id: params.userId ?? null,
        ...params.details,
      },
    } as never);
  } catch (err) {
    console.error("[audit] failed to log provider error", err);
  }
}

export const getBuyExchangeConfigServer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: toggleRow }, { data: marginRow }, market] = await Promise.all([
      supabaseAdmin.from("app_settings").select("value").eq("key", "provider_toggles").maybeSingle(),
      supabaseAdmin.from("app_settings").select("value").eq("key", "crypto_margins").maybeSingle(),
      fetchCryptoMarketData(),
    ]);

    const toggles = (toggleRow?.value ?? { quidax: true, sogo: false, dojah: true }) as Record<string, unknown>;
    const margins = (marginRow?.value ?? {}) as Record<string, unknown>;

    return {
      cryptoEnabled: toggles.quidax !== false || Boolean(toggles.sogo),
      quidaxEnabled: toggles.quidax !== false,
      giftCardBuyEnabled: toggles.eisy !== false || toggles.bitrefill !== false || Boolean(toggles.sogo),
      margins,
      prices: market.prices,
    };
  });

export const submitCryptoBuyServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => buyCryptoSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: toggleRow }, { data: marginRow }, market] = await Promise.all([
      supabaseAdmin.from("app_settings").select("value").eq("key", "provider_toggles").maybeSingle(),
      supabaseAdmin.from("app_settings").select("value").eq("key", "crypto_margins").maybeSingle(),
      fetchCryptoMarketData(),
    ]);

    const toggles = (toggleRow?.value ?? { quidax: true, sogo: false }) as Record<string, unknown>;
    if (toggles.quidax === false && !toggles.sogo) {
      throw new Error("Crypto purchases are temporarily paused. Please try again later.");
    }

    const margins = (marginRow?.value ?? {}) as Record<string, unknown>;
    const margin = Number(margins[data.symbol] ?? 3);
    const marketNgn = market.prices.find((p) => p.symbol === data.symbol)?.ngn ?? 0;
    if (!(marketNgn > 0)) {
      throw new Error("Live market rates are currently unavailable. Please try again shortly.");
    }

    const sellRate = roundMoney(marketNgn * (1 + margin / 100));
    const coinQuantity = Number((data.ngnAmount / sellRate).toFixed(8));
    if (!(coinQuantity > 0)) throw new Error("Purchase amount is too small.");

    const reference = `CB-${crypto.randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;
    const notes = `Network: ${data.network} · Recipient: ${data.walletAddress} · Rate: ₦${sellRate.toLocaleString("en-NG")}/${data.symbol}`;

    const { error: orderErr } = await supabaseAdmin.rpc("create_buy_exchange_order", {
      _user_id: context.userId,
      _category: "crypto",
      _asset: data.symbol,
      _ngn_amount: data.ngnAmount,
      _quantity: coinQuantity,
      _rate: sellRate,
      _reference: reference,
      _notes: notes,
      _crypto_network: data.network,
    });
    if (orderErr) throw new Error(orderErr.message || "Could not process crypto purchase.");

    if (toggles.quidax !== false) {
      try {
        const netMap: Record<string, string> = { TRC20: "trc20", ERC20: "erc20", BEP20: "bep20", Bitcoin: "btc", Solana: "sol" };
        await quidaxRequest("/users/me/withdraws", {
          method: "POST",
          body: {
            currency: data.symbol.toLowerCase(),
            amount: String(coinQuantity),
            fund_uid: data.walletAddress,
            network: netMap[data.network] ?? data.network.toLowerCase(),
            reference,
          },
        });
      } catch (err) {
        await logProviderErrorForAdmin({
          provider: "quidax",
          action: "crypto_buy_dispatch",
          userId: context.userId,
          details: { reference, symbol: data.symbol, network: data.network, error: err instanceof Error ? err.message : String(err) },
        });
        // Order remains safely debited & queued for admin desk settlement if instant dispatch is pending KYB
      }
    }

    await notifyAdminTelegram(`<b>New Buy Crypto Order</b>\nRef: <code>${reference}</code>\nAsset: ${coinQuantity} ${data.symbol} (${data.network})\nPaid: NGN ${data.ngnAmount.toLocaleString()}\nWallet: <code>${data.walletAddress}</code>`); return { reference, coinQuantity, sellRate };
  });

export const submitGiftCardBuyServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => buyGiftCardSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: toggleRow } = await supabaseAdmin.from("app_settings").select("value").eq("key", "provider_toggles").maybeSingle();
    const toggles = (toggleRow?.value ?? {}) as Record<string, unknown>;

    if (toggles.eisy === false && toggles.bitrefill === false && !toggles.sogo) {
      throw new Error("Gift card purchases are coming soon. You can sell gift cards anytime.");
    }

    const reference = `GB-${crypto.randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;
    const rate = roundMoney(data.ngnAmount / data.usdAmount);
    const notes = `Country: ${data.country} · Value: $${data.usdAmount} · Delivery email: ${data.recipientEmail}`;

    const { error: orderErr } = await supabaseAdmin.rpc("create_buy_exchange_order", {
      _user_id: context.userId,
      _category: "giftcard",
      _asset: data.brand,
      _ngn_amount: data.ngnAmount,
      _quantity: data.usdAmount,
      _rate: rate,
      _reference: reference,
      _notes: notes,
    });
    if (orderErr) throw new Error(orderErr.message || "Could not process gift card purchase.");
    if (toggles.bitrefill !== false) {
      try {
        await createBitrefillOrder({
          productSlug: data.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          value: data.usdAmount,
          recipientEmail: data.recipientEmail,
          reference,
        });
      } catch (err) {
        await logProviderErrorForAdmin({
          provider: "bitrefill",
          action: "giftcard_buy",
          userId: context.userId,
          details: { reference, brand: data.brand, error: err instanceof Error ? err.message : String(err) },
        });
      }
    }

    await notifyAdminTelegram(`<b>New Buy Gift Card Order</b>\nRef: <code>${reference}</code>\nCard: ${data.brand} ($${data.usdAmount} ${data.country})\nPaid: NGN ${data.ngnAmount.toLocaleString()}\nEmail: ${data.recipientEmail}`); return { reference };
  });