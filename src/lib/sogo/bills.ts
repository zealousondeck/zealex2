import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { roundMoney } from "@/lib/finance";
import { reserveTradeIntent, updateTradeIntent } from "@/lib/sogo/idempotency";
import { extractSogoReference, extractSogoStatus, sogoRequest } from "./client";
import type { SogoEnvelope } from "./types";

function envelopeRecord(payload: unknown): Record<string, unknown> | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const record = payload as Record<string, unknown>;
  if (record.data && typeof record.data === "object") return record.data as Record<string, unknown>;
  if (record.result && typeof record.result === "object") return record.result as Record<string, unknown>;
  return record;
}

function envelopeList(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const record = envelopeRecord(payload);
  if (!record) return [];
  for (const key of ["data", "providers", "plans", "packages", "catalog"]) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  return [];
}

export const listBillsCatalog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const payload = await sogoRequest<SogoEnvelope<unknown>>("/bills/catalog");
    const record = envelopeRecord(payload);
    const list = Array.isArray(record?.data)
      ? record.data
      : envelopeList(payload);

    return (list as unknown[]).map((item) => {
      const row = (item ?? {}) as Record<string, unknown>;
      const providers = Array.isArray(row.providers)
        ? row.providers.map((provider) => {
            const value = (provider ?? {}) as Record<string, unknown>;
            return {
              slug: String(value.slug ?? ""),
              name: String(value.name ?? value.label ?? value.slug ?? ""),
              label: String(value.label ?? value.name ?? value.slug ?? ""),
            };
          }).filter((provider) => provider.slug)
        : [];
      return {
        type: String(row.type ?? ""),
        name: String(row.name ?? ""),
        description: String(row.description ?? ""),
        providers,
        meterTypes: Array.isArray(row.meter_types) ? row.meter_types.map(String) : [],
        subscriptionTypes: Array.isArray(row.subscription_types) ? row.subscription_types.map(String) : [],
        denominations: Array.isArray(row.denominations) ? row.denominations.map(Number).filter(Number.isFinite) : [],
      };
    }).filter((item) => item.type);
  });

const planSchema = z.object({
  kind: z.enum(["data", "cable", "education"]),
  network: z.string().min(1).optional(),
  provider: z.string().min(1).optional(),
  serviceType: z.string().optional(),
});

export const listBillPlans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => planSchema.parse(data))
  .handler(async ({ data }) => {
    let path = "";
    const params: Record<string, string> = {};
    if (data.kind === "data") {
      if (!data.network) throw new Error("Select a data network.");
      path = "/bills/data-plans";
      params.network = data.network;
    } else if (data.kind === "cable") {
      if (!data.provider) throw new Error("Select a cable provider.");
      path = "/bills/cable-packages";
      params.provider = data.provider;
    } else {
      if (!data.provider) throw new Error("Select an education provider.");
      path = "/bills/education-plans";
      params.provider = data.provider;
      if (data.serviceType) params.service_type = data.serviceType;
    }

    const payload = await sogoRequest<SogoEnvelope<unknown>>(path, { params });
    const record = envelopeRecord(payload);
    const list = Array.isArray(record?.data) ? record.data : envelopeList(payload);
    return (list as unknown[]).map((item) => {
      const row = (item ?? {}) as Record<string, unknown>;
      return {
        variationCode: String(row.variation_code ?? row.id ?? ""),
        name: String(row.name ?? row.plan_name ?? ""),
        amount: roundMoney(row.amount ?? 0),
        fixedPrice: Boolean(row.fixed_price ?? false),
      };
    }).filter((item) => item.variationCode);
  });

const verifySchema = z.object({
  kind: z.enum(["electricity", "cable", "bet", "education"]),
  provider: z.string().optional(),
  accountId: z.string().optional(),
  meterNumber: z.string().optional(),
  meterType: z.enum(["prepaid", "postpaid"]).optional(),
  smartcardNumber: z.string().optional(),
  profileId: z.string().optional(),
  variationCode: z.string().optional(),
});

export const verifyBillCustomer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => verifySchema.parse(data))
  .handler(async ({ data }) => {
    let path = "";
    let body: Record<string, unknown> = {};
    if (data.kind === "electricity") {
      if (!data.provider || !data.meterNumber || !data.meterType) throw new Error("Complete the electricity details.");
      path = "/bills/electricity/verify-meter";
      body = { disco_slug: data.provider, meter_number: data.meterNumber, meter_type: data.meterType };
    } else if (data.kind === "cable") {
      if (!data.provider || !data.smartcardNumber) throw new Error("Complete the cable TV details.");
      path = "/bills/cable-tv/verify-smartcard";
      body = { provider: data.provider, smartcard_number: data.smartcardNumber };
    } else if (data.kind === "bet") {
      if (!data.provider || !data.accountId) throw new Error("Complete the betting account details.");
      path = "/bills/bet-funding/verify-account";
      body = { provider: data.provider, account_id: data.accountId };
    } else {
      if (!data.profileId || !data.variationCode) throw new Error("Complete the JAMB profile details.");
      path = "/bills/education/verify-jamb";
      body = { profile_id: data.profileId, variation_code: data.variationCode };
    }

    const payload = await sogoRequest<SogoEnvelope<unknown>>(path, { method: "POST", body });
    const record = envelopeRecord(payload) ?? {};
    return record.verification ?? record.validation ?? record;
  });

const purchaseSchema = z.object({
  kind: z.enum(["airtime", "data", "electricity", "cable", "epin", "bet", "education"]),
  phone: z.string().max(30).optional(),
  network: z.string().max(30).optional(),
  amount: z.number().positive().optional(),
  variationCode: z.string().max(100).optional(),
  provider: z.string().max(30).optional(),
  meterNumber: z.string().max(30).optional(),
  meterType: z.enum(["prepaid", "postpaid"]).optional(),
  smartcardNumber: z.string().max(30).optional(),
  subscriptionType: z.enum(["renew", "change"]).optional(),
  quantity: z.number().int().min(1).max(3).optional(),
  denomination: z.number().int().optional(),
  businessName: z.string().max(15).optional(),
  accountId: z.string().max(100).optional(),
  serviceType: z.string().max(30).optional(),
  profileId: z.string().max(100).optional(),
});

export const purchaseBill = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => purchaseSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let path = "";
    let body: Record<string, unknown> = {};

    if (data.kind === "airtime") {
      if (!data.phone || !data.network || !data.amount) throw new Error("Enter the phone number, network, and airtime amount.");
      path = "/bills/airtime";
      body = { phone: data.phone, network: data.network, amount: data.amount, currency: "NGN" };
    } else if (data.kind === "data") {
      if (!data.phone || !data.network || !data.variationCode) throw new Error("Enter the phone number, network, and data plan.");
      path = "/bills/data";
      body = { phone: data.phone, network: data.network, variation_code: data.variationCode };
    } else if (data.kind === "electricity") {
      if (!data.provider || !data.meterNumber || !data.meterType || !data.amount) throw new Error("Complete the electricity payment details.");
      path = "/bills/electricity";
      body = { disco_slug: data.provider, meter_number: data.meterNumber, meter_type: data.meterType, amount: data.amount };
    } else if (data.kind === "cable") {
      if (!data.provider || !data.smartcardNumber || !data.variationCode || !data.amount) throw new Error("Complete the cable TV payment details.");
      path = "/bills/cable-tv";
      body = {
        provider: data.provider,
        smartcard_number: data.smartcardNumber,
        subscription_type: data.subscriptionType ?? "change",
        variation_code: data.variationCode,
        amount: data.amount,
        quantity: data.quantity ?? 1,
      };
    } else if (data.kind === "epin") {
      if (!data.network || !data.denomination) throw new Error("Select the network and PIN denomination.");
      path = "/bills/epin";
      body = { network: data.network, denomination: data.denomination, quantity: data.quantity ?? 1, ...(data.businessName ? { business_name: data.businessName } : {}) };
    } else if (data.kind === "bet") {
      if (!data.provider || !data.accountId || !data.amount) throw new Error("Complete the betting account and amount.");
      path = "/bills/bet-funding";
      body = { provider: data.provider, account_id: data.accountId, amount: data.amount };
    } else {
      if (!data.provider || !data.variationCode || !data.amount) throw new Error("Complete the education payment details.");
      path = "/bills/education";
      body = {
        provider: data.provider,
        service_type: data.serviceType,
        variation_code: data.variationCode,
        amount: data.amount,
        ...(data.profileId ? { profile_id: data.profileId } : {}),
        quantity: data.quantity ?? 1,
      };
    }

    const reservation = await reserveTradeIntent({
      userId: context.userId,
      tradeType: `bill_${data.kind}`,
      payload: { ...body },
    });

    if (reservation.duplicate) {
      if (reservation.providerReference && !reservation.providerReference.startsWith("intent:")) {
        return { providerReference: reservation.providerReference, providerStatus: reservation.providerStatus, message: "This bill payment is already being processed." };
      }
      throw new Error("This bill payment is already being processed.");
    }

    const failedReference = `BILL-${Date.now().toString(36).toUpperCase()}`;
    try {
      const raw = await sogoRequest<SogoEnvelope<unknown>>(path, {
        method: "POST",
        body,
        idempotencyKey: reservation.intentKey,
      });

      const record = envelopeRecord(raw) ?? {};
      const transaction = (record.transaction && typeof record.transaction === "object"
        ? record.transaction
        : record) as Record<string, unknown>;
      const reference = extractSogoReference(raw)
        ?? extractSogoReference(record)
        ?? extractSogoReference(transaction)
        ?? String(transaction.reference ?? "");
      if (!reference) throw new Error("Sogo did not return a bill payment reference.");

      const statusValue = extractSogoStatus(raw)
        ?? extractSogoStatus(record)
        ?? extractSogoStatus(transaction)
        ?? "processing";
      const amountObject = transaction.amount;
      const amountRaw = typeof amountObject === "object" && amountObject
        ? (amountObject as Record<string, unknown>).raw
        : amountObject;
      const amount = roundMoney(amountRaw ?? data.amount ?? 0);

      const normalizedStatus = String(statusValue).toLowerCase();
      const localStatus = ["completed", "refunded", "failed", "cancelled"].includes(normalizedStatus)
        ? normalizedStatus
        : "pending";

      const { data: localTransaction, error } = await supabaseAdmin
        .from("transactions")
        .insert({
          user_id: context.userId,
          type: "buy",
          category: "bills",
          asset: data.kind,
          amount,
          quantity: data.quantity ?? 1,
          status: localStatus,
          stage: normalizedStatus,
          reference,
          reviewer_notes: typeof record.message === "string" ? record.message : `Sogo ${data.kind} payment`,
        } as never)
        .select("id")
        .single();
      if (error || !localTransaction?.id) throw new Error("Unable to record the bill payment.");

      await updateTradeIntent(reservation.reservationId!, {
        providerReference: reference,
        providerStatus: normalizedStatus,
        transactionId: localTransaction.id,
      });

      await supabaseAdmin.from("notifications").insert({
        user_id: context.userId,
        title: "Bill payment update",
        body: `${typeof record.message === "string" ? record.message : "Your bill payment was submitted."} Reference ${reference}.`,
        category: "trade",
      } as never);

      return {
        providerReference: reference,
        providerStatus: normalizedStatus,
        message: typeof record.message === "string" ? record.message : "Bill payment submitted.",
        metadata: transaction.metadata ?? null,
        delivery: transaction.metadata ?? null,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (reservation.reservationId) await updateTradeIntent(reservation.reservationId, { providerStatus: "failed" });
      await supabaseAdmin.from("transactions").insert({
        user_id: context.userId,
        type: "buy",
        category: "bills",
        asset: data.kind,
        amount: roundMoney(data.amount ?? 0),
        quantity: data.quantity ?? 1,
        status: "failed",
        stage: "provider_timeout",
        reference: failedReference,
        reviewer_notes: `Sogo request failed: ${message}`,
      } as never);
      throw error;
    }
  });
