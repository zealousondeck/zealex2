import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { computeNairaPayout, roundMoney } from "@/lib/finance";
import { reserveTradeIntent, updateTradeIntent } from "@/lib/sogo/idempotency";
import { extractSogoProviderTransactionId, extractSogoReference, extractSogoStatus, sogoRequest } from "./client";
import { createQuidaxDepositAddress } from "@/lib/quidax/client";
import { logProviderErrorForAdmin } from "@/lib/buy-exchange.server";
import type { CryptoAssetItem, ProviderReferenceResult, SogoEnvelope } from "./types";

type SogoEnvelopeData = SogoEnvelope<unknown> & {
  data?: unknown;
  result?: unknown;
};

function getEnvelopeList(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;

  const container = payload as SogoEnvelopeData | null;
  if (container && Array.isArray(container.data)) return container.data;
  if (container && Array.isArray(container.result)) return container.result;

  return [];
}

function getEnvelopeRecord(payload: unknown): Record<string, unknown> | undefined {
  const container = payload as SogoEnvelopeData | null;
  if (container && typeof container === "object") {
    if (container.data && typeof container.data === "object") return container.data as Record<string, unknown>;
    if (container.result && typeof container.result === "object") return container.result as Record<string, unknown>;
    return container as Record<string, unknown>;
  }
  return undefined;
}

function normalizeAsset(payload: unknown): CryptoAssetItem[] {
  const list = getEnvelopeList(payload);

  return (list as unknown[]).map((item: unknown, idx: number) => {
    const row = (item ?? {}) as Record<string, unknown>;
    const symbol = String(row.symbol ?? row.asset ?? row.code ?? `ASSET-${idx}`);
    const networks = Array.isArray(row.networks)
      ? row.networks.filter((value): value is string => typeof value === "string")
      : [String(row.network ?? row.chain ?? "")].filter(Boolean);

    return {
      id: String(row.id ?? row.asset ?? symbol),
      symbol,
      asset: String(row.asset ?? symbol),
      name: String(row.name ?? row.asset ?? symbol),
      network: String(row.network ?? networks[0] ?? ""),
      networks,
      currency: String(row.currency ?? "NGN"),
      rate: Number(row.rate ?? row.buy_rate ?? row.sell_rate ?? 0),
      buy_rate: Number(row.buy_rate ?? row.buyRate ?? row.rate ?? 0),
      sell_rate: Number(row.sell_rate ?? row.sellRate ?? row.rate ?? 0),
      is_active: Boolean(row.is_active ?? row.isActive ?? true),
    };
  });
}

export const listCryptoAssets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const payload = await sogoRequest<SogoEnvelope<unknown>>("/crypto/assets");
    return normalizeAsset(payload).map((asset) => ({
      symbol: asset.symbol ?? "",
      name: asset.name ?? "",
      networks: asset.networks ?? [],
      defaultNetwork: asset.network ?? "",
      minDepositUsd: Number(asset.min_deposit_usd ?? 0),
    }));
  });

const cryptoRateSchema = z.object({ asset: z.string().min(1).max(10), amount: z.number().positive().max(1_000_000_000).optional() });

export async function fetchCryptoSellRate(assetInput: string, amountInput = 1) {
  const asset = encodeURIComponent(assetInput);
  const payload = await sogoRequest<SogoEnvelope<unknown>>(`/crypto/assets/${asset}/rate`, {
    params: { amount: amountInput || 1 },
  });
  const row = getEnvelopeRecord(payload) ?? (payload as Record<string, unknown> | null) ?? {};
  const rate = roundMoney(row.rate ?? row.buy_rate ?? row.sell_rate ?? 0);
  return {
    asset: String(row.asset ?? assetInput),
    symbol: String(row.symbol ?? assetInput),
    network: String(row.network ?? ""),
    rate,
    payout: roundMoney(computeNairaPayout(Number(amountInput || 1), rate)),
  };
}

export const getCryptoRate = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => cryptoRateSchema.parse(data))
  .handler(async ({ data: input }) => {
    return fetchCryptoSellRate(input.asset, input.amount || 1);
  });

const depositAddressSchema = z.object({ asset: z.string().min(1).max(10), network: z.string().max(30).optional() });

export const generateCryptoDepositAddress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => depositAddressSchema.parse(data))
  .handler(async ({ data: input, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const reservation = await reserveTradeIntent({
      userId: context.userId,
      tradeType: "crypto_deposit_address",
      payload: {
        asset: input.asset,
        network: input.network,
      },
    });

    if (reservation.duplicate) {
      if (reservation.providerReference && !reservation.providerReference.startsWith("intent:")) {
        const { data: existingRec } = await supabaseAdmin
          .from("sogo_provider_records")
          .select("request_payload")
          .eq("provider_reference", reservation.providerReference)
          .maybeSingle();
        const savedAddr = String((existingRec?.request_payload as Record<string, unknown> | null)?.address ?? "");
        if (savedAddr) {
          return {
            address: savedAddr,
            providerReference: reservation.providerReference,
            providerStatus: reservation.providerStatus,
          };
        }
      }
      await supabaseAdmin.from("sogo_provider_records").delete().eq("id", reservation.reservationId!);
    }

    const idempotencyKey = reservation.intentKey;

    const { data: toggleRow } = await supabaseAdmin.from("app_settings").select("value").eq("key", "provider_toggles").maybeSingle();
    const toggles = (toggleRow?.value ?? { quidax: true, sogo_crypto: false }) as Record<string, unknown>;
    const useQuidax = toggles.quidax !== false;
    const useSogo = Boolean(toggles.sogo_crypto ?? toggles.sogo);

    try {
      if (useQuidax) {
        const qdx = await createQuidaxDepositAddress(input.asset, input.network);
        try {
          await updateTradeIntent(reservation.reservationId!, {
            providerReference: qdx.id,
            providerStatus: "active",
            requestPayload: { provider: "quidax", asset: input.asset, network: input.network, address: qdx.address },
          });
        } catch (dupErr: unknown) {
          const code = dupErr && typeof dupErr === "object" && "code" in dupErr ? String((dupErr as { code?: unknown }).code) : "";
          if (code !== "23505") throw dupErr;
        }
        return { address: qdx.address, providerReference: qdx.id, providerStatus: "active" };
      }

      const raw = await sogoRequest<SogoEnvelope<unknown>>("/crypto/deposit-address", {
        method: "POST",
        body: {
          asset: input.asset,
          network: input.network,
        },
        idempotencyKey,
      });

      const payload = getEnvelopeRecord(raw) ?? (raw as Record<string, unknown> | null) ?? {};
      const providerReference = extractSogoReference(raw) ?? extractSogoReference(payload);
      const providerTransactionId = extractSogoProviderTransactionId(raw) ?? extractSogoProviderTransactionId(payload);
      const providerStatus = extractSogoStatus(raw) ?? extractSogoStatus(payload);
      const address = String(
        payload.address ??
          payload.wallet_address ??
          payload.deposit_address ??
          "",
      );
      if (!address) throw new Error("Unable to generate a deposit address right now. Please try again shortly.");
      if (!providerReference) throw new Error("Unable to generate a deposit address right now. Please try again shortly.");

      await updateTradeIntent(reservation.reservationId!, {
        providerReference,
        providerTransactionId: providerTransactionId ?? null,
        providerStatus: providerStatus ?? "active",
      });

      return {
        address,
        providerReference,
        providerStatus,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const reference = `CD-${Date.now().toString(36).toUpperCase()}`;
      await logProviderErrorForAdmin({ provider: useQuidax ? "quidax" : "sogo", action: "deposit_address", userId: context.userId, details: { asset: input.asset, network: input.network, error: message } }); console.error("[Crypto] deposit address failed", {
        userId: context.userId,
        asset: input.asset,
        network: input.network,
        reference,
        error: message,
      });

      if (reservation.reservationId) {
        await updateTradeIntent(reservation.reservationId, { providerStatus: "failed" });
      }

      

      const { data: wSetting } = await supabaseAdmin.from("app_settings").select("value").eq("key", "deposit_wallets").maybeSingle();
      const wMap = (wSetting?.value ?? {}) as Record<string, string>;
      const manualAddr = String(wMap[`${input.asset.toUpperCase()}:${input.network ?? ""}`] ?? Object.entries(wMap).find(([k]) => k.startsWith(`${input.asset.toUpperCase()}:`))?.[1] ?? "").trim();
      if (manualAddr) {
        return { address: manualAddr, providerReference: reference, providerStatus: "active" };
      }
      throw new Error(
        !useQuidax && !useSogo
          ? "Automated crypto address generation is turned off in Admin Settings. Please switch it on or set a treasury wallet address."
          : "Unable to generate a deposit address right now. Please try again shortly."
      );
    }
  });

const testDepositSchema = z.object({
  asset: z.string().min(1).max(10),
  network: z.string().max(30).optional(),
  amount: z.number().positive().max(1_000_000_000),
  testReference: z.string().min(4).max(100),
});

export const submitSandboxTestDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => testDepositSchema.parse(data))
  .handler(async ({ data: input, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const reservation = await reserveTradeIntent({
      userId: context.userId,
      tradeType: "crypto_test_deposit",
      payload: {
        asset: input.asset,
        network: input.network,
        cryptoAmount: input.amount,
        testReference: input.testReference,
      },
    });

    if (reservation.duplicate) {
      if (reservation.providerReference && !reservation.providerReference.startsWith("intent:")) {
        return {
          providerReference: reservation.providerReference,
          providerStatus: reservation.providerStatus,
        };
      }
      throw new Error("This sandbox test deposit is already being processed.");
    }

    const idempotencyKey = reservation.intentKey;

    try {
      const raw = await sogoRequest<SogoEnvelope<unknown>>("/crypto/test-deposit", {
        method: "POST",
        body: {
          asset: input.asset,
          network: input.network ?? "",
          crypto_amount: input.amount ?? 0,
          test_reference: input.testReference,
        },
        idempotencyKey,
      });

      const envelopeRecord = getEnvelopeRecord(raw);
      const providerReference = extractSogoReference(raw) ?? (envelopeRecord ? extractSogoReference(envelopeRecord) : undefined);
      const providerStatus = extractSogoStatus(raw) ?? (envelopeRecord ? extractSogoStatus(envelopeRecord) : undefined);
      const result: ProviderReferenceResult = {
        providerReference,
        providerStatus,
      };
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[SOGO] sandbox test deposit failed", {
        userId: context.userId,
        asset: input.asset,
        isSandbox: true,
        error: message,
      });

      if (reservation.reservationId) {
        await updateTradeIntent(reservation.reservationId, { providerStatus: "failed" });
      }

      await supabaseAdmin.from("transactions").insert({
        user_id: context.userId,
        type: "buy",
        category: "crypto",
        asset: input.asset,
        amount: roundMoney(input.amount),
        quantity: input.amount,
        status: "failed",
        stage: "provider_timeout",
        reference: `SD-${Date.now().toString(36).toUpperCase()}`,
        reviewer_notes: `Sandbox deposit failed: ${message}`,
      } as never);

      throw new Error("Unable to generate a deposit address right now. Please try again shortly.");
    }
  });
