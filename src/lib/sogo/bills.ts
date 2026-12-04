import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { roundMoney } from "@/lib/finance";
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

export const purchaseBill = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    throw new Error("Bills payment is coming soon");
  });
