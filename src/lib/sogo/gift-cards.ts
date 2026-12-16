import { notifyAdminTelegram } from "@/lib/telegram.server";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { roundMoney } from "@/lib/finance";
import { isValidGiftCardEcode } from "@/lib/giftcard-validation";
import { reserveTradeIntent, updateTradeIntent } from "@/lib/sogo/idempotency";
import {
  extractSogoProviderTransactionId,
  extractSogoReference,
  extractSogoStatus,
  sogoRequest,
} from "./client";
import type {
  GiftCardCatalogItem,
  GiftCardRateItem,
  ProviderReferenceResult,
  SogoEnvelope,
} from "./types";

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
    if (container.data && typeof container.data === "object")
      return container.data as Record<string, unknown>;
    if (container.result && typeof container.result === "object")
      return container.result as Record<string, unknown>;
    return container as Record<string, unknown>;
  }
  return undefined;
}

function normalizeGiftCardCatalog(payload: unknown): GiftCardCatalogItem[] {
  const list = getEnvelopeList(payload);

  return (list as unknown[]).map((item: unknown, idx: number) => {
    const row = (item ?? {}) as Record<string, unknown>;
    return {
      id: String(row.id ?? row.code ?? row.brand ?? idx),
      brand: String(row.name ?? "Gift card"),
      name: String(row.name ?? row.brand ?? row.code ?? "Gift card"),
      code: String(row.slug ?? ""),
      slug: String(row.slug ?? ""),
      countries: Array.isArray(row.countries)
        ? row.countries.filter((value): value is string => typeof value === "string")
        : [],
      card_types: Array.isArray(row.card_types)
        ? row.card_types.filter((value): value is string => typeof value === "string")
        : [],
      sub_types: Array.isArray(row.sub_types)
        ? row.sub_types.filter((value): value is string => typeof value === "string")
        : [],
      category: String(row.category ?? row.type ?? "General"),
      currency: String(row.currency ?? ""),
      card_type:
        Array.isArray(row.card_types) && row.card_types.length === 1
          ? String(row.card_types[0])
          : "",
      rate: 0,
      min_amount: Number(row.min_amount ?? row.minAmount ?? 0),
      is_active: Boolean(row.is_active ?? row.isActive ?? true),
    };
  });
}

function normalizeGiftCardRate(payload: unknown): GiftCardRateItem[] {
  const list = getEnvelopeList(payload);

  return (list as unknown[]).map((item: unknown, idx: number) => {
    const row = (item ?? {}) as Record<string, unknown>;
    const rates = row.rates;
    return {
      id: String(row.id ?? row.code ?? row.brand ?? idx),
      brand: String(row.name ?? "Gift card"),
      name: String(row.name ?? "Gift card"),
      code: String(row.slug ?? ""),
      slug: String(row.slug ?? ""),
      rates,
      category: String(row.category ?? row.type ?? "General"),
      currency: "",
      card_type: "",
      rate: 0,
      buy_rate: 0,
      sell_rate: 0,
      payout: 0,
      min_amount: 0,
      is_active: true,
    };
  });
}

export const listGiftCardCatalog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const payload = await sogoRequest<SogoEnvelope<unknown>>("/gift-cards/sell/catalog");
    return normalizeGiftCardCatalog(payload).map((card) => ({
      name: card.name ?? "",
      slug: card.slug ?? "",
      currency: card.currency || "USD",
      countries: card.countries ?? [],
      cardTypes: card.card_types ?? [],
      subTypes: card.sub_types ?? [],
      minAmount: Number(card.min_amount ?? 0),
      maxAmount: Number(card.max_amount ?? 0),
    }));
  });

export const listGiftCardRates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const payload = await sogoRequest<SogoEnvelope<unknown>>("/gift-cards/sell/rates");
    return normalizeGiftCardRate(payload).map((rate) => ({
      name: rate.name ?? "",
      slug: rate.slug ?? "",
      rates: rate.rates ?? null,
    }));
  });

const giftCardSellSchema = z
  .object({
    slug: z.string().min(1).max(100),
    cardCountry: z.string().length(2),
    cardType: z.enum(["ecode", "physical"]),
    cardCurrency: z.string().length(3),
    cardAmount: z.number().positive().max(99999),
    additionalInfo: z.string().min(10).max(1000),
    redemptionCode: z.string().trim().max(64).optional(),
    subType: z.string().max(100).optional(),
    specificCountry: z.string().max(100).optional(),
    giftCardPhotoPaths: z.array(z.string().max(500)).min(1).max(5).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.cardType === "ecode" &&
      (!data.redemptionCode || !isValidGiftCardEcode(data.redemptionCode))
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["redemptionCode"],
        message:
          "Enter a valid e-code (10–64 letters or numbers, optionally grouped with hyphens).",
      });
    }
    if (
      data.cardType === "physical" &&
      (!data.giftCardPhotoPaths || data.giftCardPhotoPaths.length < 1)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["giftCardPhotoPaths"],
        message: "Upload between 1 and 5 gift card images.",
      });
    }
    if (
      data.giftCardPhotoPaths &&
      new Set(data.giftCardPhotoPaths).size !== data.giftCardPhotoPaths.length
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["giftCardPhotoPaths"],
        message: "Each gift card image must be unique.",
      });
    }
  });

export const submitGiftCardSell = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => giftCardSellSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: kyc, error: kycError } = await supabaseAdmin
      .from("kyc_submissions")
      .select("status")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (kycError) throw new Error("Could not confirm your verification status");
    if (kyc?.status !== "approved") {
      throw new Error("Approved identity verification is required before selling gift cards.");
    }

    const giftCardPhotoPaths = data.giftCardPhotoPaths ?? [];
    if (giftCardPhotoPaths.some((path) => !path.startsWith(`${context.userId}/giftcard/`))) {
      throw new Error("Invalid gift card image path.");
    }

    const reservation = await reserveTradeIntent({
      userId: context.userId,
      tradeType: "gift_card_sell",
      payload: {
        slug: data.slug,
        cardCountry: data.cardCountry,
        cardType: data.cardType,
        cardCurrency: data.cardCurrency,
        cardAmount: data.cardAmount,
        additionalInfo: data.additionalInfo,
        redemptionCode: data.redemptionCode,
        subType: data.subType,
        specificCountry: data.specificCountry,
        giftCardPhotoPaths,
      },
    });

    if (reservation.duplicate) {
      if (reservation.providerReference && !reservation.providerReference.startsWith("intent:")) {
        return {
          providerReference: reservation.providerReference,
          providerStatus: reservation.providerStatus,
        };
      }
      throw new Error("This gift card trade is already being processed.");
    }

    const idempotencyKey = reservation.intentKey;
    const failedReference = `GC-${Date.now().toString(36).toUpperCase()}`;
    try {
      const payload = new FormData();
      payload.set("slug", data.slug);
      payload.set("card_country", data.cardCountry);
      payload.set("card_type", data.cardType);
      payload.set("card_currency", data.cardCurrency);
      payload.set("card_amount", String(data.cardAmount));
      payload.set(
        "additional_info",
        data.cardType === "ecode" ? (data.redemptionCode ?? "").trim() : data.additionalInfo,
      );
      payload.set("payout_currency", "NGN");
      if (data.subType) payload.set("sub_type", data.subType);
      if (data.specificCountry) payload.set("specific_country", data.specificCountry);

      if (data.cardType === "physical") {
        const images = await Promise.all(
          giftCardPhotoPaths.map(async (path) => {
            const { data: image, error: imageError } = await supabaseAdmin.storage
              .from("Trades")
              .download(path);
            if (imageError || !image) throw new Error("A gift card image could not be verified.");
            if (image.size > 2 * 1024 * 1024 || !["image/jpeg", "image/png"].includes(image.type)) {
              throw new Error("Gift card images must be JPEG or PNG and no larger than 2 MB.");
            }
            const bytes = new Uint8Array(await image.slice(0, 8).arrayBuffer());
            const isJpeg =
              image.type === "image/jpeg" &&
              bytes[0] === 0xff &&
              bytes[1] === 0xd8 &&
              bytes[2] === 0xff;
            const isPng =
              image.type === "image/png" &&
              bytes.length === 8 &&
              bytes[0] === 0x89 &&
              bytes[1] === 0x50 &&
              bytes[2] === 0x4e &&
              bytes[3] === 0x47 &&
              bytes[4] === 0x0d &&
              bytes[5] === 0x0a &&
              bytes[6] === 0x1a &&
              bytes[7] === 0x0a;
            if (!isJpeg && !isPng)
              throw new Error("Gift card image contents do not match JPEG or PNG format.");
            return { image, path };
          }),
        );
        for (const { image, path } of images) {
          payload.append("images[]", image, path.split("/").pop() ?? "gift-card-image");
        }
      }

      const raw = await sogoRequest<SogoEnvelope<unknown>>("/gift-cards/sell", {
        method: "POST",
        body: payload,
        idempotencyKey,
      });

      const envelopeRecord = getEnvelopeRecord(raw);
      const providerReference =
        extractSogoReference(raw) ??
        (envelopeRecord ? extractSogoReference(envelopeRecord) : undefined);
      const providerTransactionId =
        extractSogoProviderTransactionId(raw) ??
        (envelopeRecord ? extractSogoProviderTransactionId(envelopeRecord) : undefined);
      const providerStatus =
        extractSogoStatus(raw) ?? (envelopeRecord ? extractSogoStatus(envelopeRecord) : undefined);
      if (!providerReference) throw new Error("Sogo did not return a transaction reference.");

      const responseData = (
        envelopeRecord && "data" in envelopeRecord ? envelopeRecord.data : raw
      ) as Record<string, unknown> | null;
      const transaction =
        responseData && typeof responseData.transaction === "object"
          ? (responseData.transaction as Record<string, unknown>)
          : undefined;
      const payoutValue =
        responseData && "payout_amount" in responseData
          ? responseData.payout_amount
          : transaction?.amount;
      const amount = roundMoney(
        typeof payoutValue === "object" && payoutValue !== null
          ? (payoutValue as Record<string, unknown>).raw
          : (payoutValue ?? 0),
      );
      if (!(amount > 0)) throw new Error("Sogo did not return a valid payout amount.");

      const { data: localTransaction, error: transactionError } = await supabaseAdmin
        .from("transactions")
        .insert({
          user_id: context.userId,
          type: "sell",
          category: "giftcard",
          asset: data.slug,
          amount,
          quantity: data.cardAmount,
          status: "pending",
          stage: "submitted",
          reference: providerReference,
          proof_path: giftCardPhotoPaths[0] ?? null,
          reviewer_notes: providerStatus
            ? `Sogo provider status: ${providerStatus}`
            : "Sogo sell request submitted",
        } as never)
        .select("id")
        .single();
      if (transactionError || !localTransaction?.id)
        throw new Error("Unable to record the gift-card trade.");

      await updateTradeIntent(reservation.reservationId!, {
        providerReference,
        providerTransactionId: providerTransactionId ?? null,
        providerStatus: providerStatus ?? "pending",
        transactionId: localTransaction.id,
      });

      const result: ProviderReferenceResult = {
        providerReference,
        providerStatus,
        providerTransactionId:
          transaction && typeof transaction.id !== "undefined" ? String(transaction.id) : undefined,
      };

      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[SOGO] gift-card sell failed", {
        userId: context.userId,
        providerReference: failedReference,
        asset: data.slug,
        amount: data.cardAmount,
        error: message,
      });

      if (reservation.reservationId) {
        await updateTradeIntent(reservation.reservationId, { providerStatus: "failed" });
      }

      await supabaseAdmin.from("transactions").insert({
        user_id: context.userId,
        type: "sell",
        category: "giftcard",
        asset: data.slug,
        amount: roundMoney(data.cardAmount),
        quantity: data.cardAmount,
        status: "failed",
        stage: "provider_timeout",
        reference: failedReference,
        reviewer_notes: `Sogo request failed: ${message}`,
      } as never);

      throw error;
    }
  });
