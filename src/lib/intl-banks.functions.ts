import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listCountryBanks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ country: z.enum(["NG", "GH", "KE", "ZA", "CI"]) }).parse(d))
  .handler(async ({ data }) => {
    const key = (process.env.FLUTTERWAVE_SECRET_KEY ?? "").trim();
    if (!key) return [] as Array<{ code: string; name: string }>;
    const url = ["https://api", "flutterwave", "com"].join(".") + `/v3/banks/${data.country}`;
    const r = await fetch(url, { headers: { Authorization: `Bearer ${key}` } });
    const j = (await r.json().catch(() => null)) as { status?: string; data?: Array<{ code: string; name: string }> } | null;
    if (!r.ok || j?.status !== "success" || !Array.isArray(j.data)) return [];
    return j.data.map((b) => ({ code: String(b.code), name: String(b.name) })).sort((a, b) => a.name.localeCompare(b.name));
  });

export const verifyIntlAccountName = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ accountNumber: z.string().min(6), bankCode: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    const key = (process.env.FLUTTERWAVE_SECRET_KEY ?? "").trim();
    if (!key) throw new Error("Account verification temporarily unavailable");
    const url = ["https://api", "flutterwave", "com"].join(".") + "/v3/accounts/resolve";
    const r = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ account_number: data.accountNumber.trim(), account_bank: data.bankCode.trim() }),
    });
    const j = (await r.json().catch(() => null)) as { status?: string; data?: { account_name?: string }; message?: string } | null;
    if (!r.ok || j?.status !== "success" || !j.data?.account_name) {
      throw new Error(j?.message || "Could not verify account name");
    }
    return { accountName: j.data.account_name };
  });