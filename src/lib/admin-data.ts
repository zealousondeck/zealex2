import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createServerFn, useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type AdminProfile = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  referral_code: string | null;
  account_status: string;
  created_at: string;
};

export type AdminWallet = {
  id: string;
  user_id: string;
  currency: string;
  balance: number;
  updated_at: string;
};

export type AdminTx = {
  id: string;
  user_id: string;
  type: string;
  category: string;
  asset: string;
  amount: number;
  quantity: number | null;
  status: string;
  stage: string;
  reference: string;
  created_at: string;
};

export type AdminDeposit = {
  id: string;
  user_id: string;
  amount: number;
  currency: string;
  payment_method_id: string | null;
  proof_path: string | null;
  note: string | null;
  stage: string;
  status: string;
  reference: string;
  created_at: string;
};

export type AdminWithdrawal = {
  id: string;
  user_id: string;
  amount: number;
  currency: string;
  payment_method_id: string | null;
  note: string | null;
  stage: string;
  status: string;
  reference: string;
  created_at: string;
  bank_name: string | null;
  account_number: string | null;
  account_name: string | null;
  transfer_recipient_code: string | null;
  transfer_code: string | null;
  transfer_reference: string | null;
};

async function assertAdminRoles(
  context: { supabase: typeof supabase; userId: string },
  allowedRoles: string[] = ["admin", "super_admin", "staff_admin", "finance"],
) {
  const { data: roles, error } = await context.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId);
  if (error) throw new Error("Unable to verify administrator role");
  if (!(roles ?? []).some((row) => allowedRoles.includes(String(row.role).toLowerCase()))) {
    throw new Error("Unauthorized: admin privileges required");
  }
}

async function writeAdminAudit(
  supabaseAdmin: NonNullable<Awaited<ReturnType<typeof importClient>>>,
  adminId: string,
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  const { error } = await supabaseAdmin.from("audit_logs").insert({
    admin_id: adminId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    details,
  });
  if (error) console.error(`[admin audit] ${action} audit insert failed`, error.message);
}

const adminWalletListSchema = z.object({ search: z.string().max(200).default("") });

export const listAdminWalletsServer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => adminWalletListSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdminRoles(context);
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    let walletQuery = supabaseAdmin
      .from("wallets")
      .select("id, user_id, currency, balance, updated_at")
      .order("balance", { ascending: false })
      .limit(200);

    const search = data.search.trim();
    if (search) {
      const { data: matches, error: profileError } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .or(`full_name.ilike.%${search}%,email.ilike.%${search}%`)
        .limit(200);
      if (profileError) throw new Error("Unable to search wallet owners");
      const ids = (matches ?? []).map((profile) => profile.id);
      if (!ids.length) return [];
      walletQuery = walletQuery.in("user_id", ids);
    }

    const { data: wallets, error } = await walletQuery;
    if (error) throw new Error("Unable to load wallets");
    const list = (wallets ?? []) as AdminWallet[];
    const userIds = [...new Set(list.map((wallet) => wallet.user_id))];
    if (!userIds.length) return [];
    const { data: profiles, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, email")
      .in("id", userIds);
    if (profileError) throw new Error("Unable to load wallet owners");
    const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
    return list.map((wallet) => ({ ...wallet, profile: profileMap.get(wallet.user_id) ?? null }));
  });

const adminWalletAdjustmentSchema = z.object({
  walletId: z.string().uuid(),
  delta: z
    .number()
    .finite()
    .refine((value) => value !== 0 && Math.round(value * 100) === value * 100),
  reason: z.string().trim().min(1).max(200),
});

export const adjustAdminWalletServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => adminWalletAdjustmentSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdminRoles(context);
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const { data: result, error } = await supabaseAdmin.rpc("admin_adjust_wallet", {
      _admin_id: context.userId,
      _wallet_id: data.walletId,
      _delta: data.delta,
      _reason: data.reason,
    });
    if (error) throw new Error(error.message || "Wallet adjustment failed");
    return result;
  });

/** Aggregate admin dashboard stats. */
export function useAdminStats() {
  const loadStats = useServerFn(loadAdminStatsServer);
  return useQuery({
    queryKey: ["admin", "stats"],
    queryFn: () => loadStats({ data: undefined }),
    refetchInterval: 30_000,
  });
}

export const loadAdminStatsServer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdminRoles(context, [
      "admin",
      "super_admin",
      "finance",
      "support",
      "kyc_officer",
      "moderator",
    ]);
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const queryTables = [
      "profiles",
      "profiles",
      "kyc_submissions",
      "kyc_submissions",
      "deposit_requests",
      "withdrawal_requests",
      "transactions",
      "transactions",
      "transactions",
    ];
    const queries = await Promise.all([
      db.from("profiles").select("id", { count: "exact", head: true }),
      supabaseAdmin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("account_status", "active"),
      supabaseAdmin
        .from("kyc_submissions")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      supabaseAdmin
        .from("kyc_submissions")
        .select("id", { count: "exact", head: true })
        .eq("status", "approved"),
      supabaseAdmin
        .from("deposit_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      supabaseAdmin
        .from("withdrawal_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      supabaseAdmin
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("category", "crypto")
        .eq("status", "pending"),
      supabaseAdmin
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("category", "giftcard")
        .eq("status", "pending"),
      supabaseAdmin
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("status", "completed"),
    ]);
    const failedIndex = queries.findIndex((query) => query.error);
    if (failedIndex !== -1) {
      const failedError = queries[failedIndex].error;
      if (failedError) {
        const detail = {
          message: failedError.message,
          code: failedError.code,
          details: failedError.details,
          hint: failedError.hint,
        };
        throw new Error(
          `Unable to load admin metrics from table "${queryTables[failedIndex]}": ${JSON.stringify(detail)}`,
        );
      }
    }

    let rows: { amount: number; category: string; status: string }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabaseAdmin
        .from("transactions")
        .select("amount, category, status")
        .range(from, from + 999);
      if (error) {
        const detail = {
          message: error.message,
          code: error.code,
          details: error.details,
          hint: error.hint,
        };
        throw new Error(
          `Unable to load admin metrics from table "transactions": ${JSON.stringify(detail)}`,
        );
      }
      rows = rows.concat((data ?? []) as typeof rows);
      if (!data || data.length < 1000) break;
    }
    const totalVolume = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
    const totalRevenue = rows
      .filter((row) => row.status === "completed")
      .reduce((sum, row) => sum + Number(row.amount || 0) * 0.02, 0);
    const cryptoVolume = rows
      .filter((row) => row.category === "crypto")
      .reduce((sum, row) => sum + Number(row.amount || 0), 0);
    const giftVolume = rows
      .filter((row) => row.category === "giftcard")
      .reduce((sum, row) => sum + Number(row.amount || 0), 0);
    return {
      totalUsers: queries[0].count ?? 0,
      activeUsers: queries[1].count ?? 0,
      pendingKyc: queries[2].count ?? 0,
      approvedKyc: queries[3].count ?? 0,
      pendingDeposits: queries[4].count ?? 0,
      pendingWithdrawals: queries[5].count ?? 0,
      pendingCrypto: queries[6].count ?? 0,
      pendingGift: queries[7].count ?? 0,
      completedTx: queries[8].count ?? 0,
      totalVolume,
      totalRevenue,
      cryptoVolume,
      giftVolume,
    };
  });

/** Daily transactions grouped for chart, last 14 days. */
export function useDailyTxSeries() {
  const loadSeries = useServerFn(loadAdminDailySeriesServer);
  return useQuery({
    queryKey: ["admin", "daily-tx"],
    queryFn: () => loadSeries({ data: undefined }),
  });
}

export const loadAdminDailySeriesServer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdminRoles(context, [
      "admin",
      "super_admin",
      "finance",
      "support",
      "kyc_officer",
      "moderator",
    ]);
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const since = new Date();
    since.setDate(since.getDate() - 13);
    const { data, error } = await supabaseAdmin
      .from("transactions")
      .select("amount, created_at")
      .gte("created_at", since.toISOString())
      .order("created_at", { ascending: true });
    if (error) throw new Error(`Unable to load transaction chart: ${error.message}`);
    const buckets: Record<string, { date: string; volume: number; count: number }> = {};
    for (let i = 0; i < 14; i++) {
      const date = new Date(since);
      date.setDate(since.getDate() + i);
      const key = date.toISOString().slice(0, 10);
      buckets[key] = { date: key.slice(5), volume: 0, count: 0 };
    }
    for (const row of data ?? []) {
      const key = row.created_at.slice(0, 10);
      if (buckets[key]) {
        buckets[key].volume += Number(row.amount || 0);
        buckets[key].count += 1;
      }
    }
    return Object.values(buckets);
  });

export const loadAdminRecentTransactionsServer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdminRoles(context, [
      "admin",
      "super_admin",
      "finance",
      "support",
      "kyc_officer",
      "moderator",
    ]);
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const { data, error } = await supabaseAdmin
      .from("transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(6);
    if (error) throw new Error(`Unable to load recent transactions: ${error.message}`);
    return data ?? [];
  });

export function useAdminRecentTransactions() {
  const loadRecent = useServerFn(loadAdminRecentTransactionsServer);
  return useQuery({
    queryKey: ["admin", "recent-tx"],
    queryFn: () => loadRecent({ data: undefined }),
  });
}

export const loadAdminRecentSignupsServer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdminRoles(context, [
      "admin",
      "super_admin",
      "finance",
      "support",
      "kyc_officer",
      "moderator",
    ]);
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, email, avatar_url, created_at")
      .order("created_at", { ascending: false })
      .limit(6);
    if (error) throw new Error(`Unable to load recent signups: ${error.message}`);
    return data ?? [];
  });

export function useAdminRecentSignups() {
  const loadRecent = useServerFn(loadAdminRecentSignupsServer);
  return useQuery({
    queryKey: ["admin", "recent-signups"],
    queryFn: () => loadRecent({ data: undefined }),
  });
}

const adminSearchSchema = z.object({ search: z.string().max(200).default("") });

export const listAdminUsersServer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => adminSearchSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdminRoles(context, ["admin", "super_admin", "support", "moderator"]);
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    let query = supabaseAdmin
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    const search = data.search.trim();
    if (search)
      query = query.or(
        `full_name.ilike.%${search}%,email.ilike.%${search}%,referral_code.ilike.%${search}%`,
      );
    const { data: profiles, error } = await query;
    if (error) throw new Error("Unable to load users");
    return (profiles ?? []) as AdminProfile[];
  });

export function useAdminUsers(search: string) {
  const listUsers = useServerFn(listAdminUsersServer);
  return useQuery({
    queryKey: ["admin", "users", search],
    queryFn: () => listUsers({ data: { search } }),
  });
}

export function useAdminDeposits(status: string) {
  return useQuery({
    queryKey: ["admin", "deposits", status],
    queryFn: async (): Promise<AdminDeposit[]> => {
      let q = supabase
        .from("deposit_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (status !== "all") q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as AdminDeposit[];
    },
  });
}

export function useAdminWithdrawals(status: string) {
  return useQuery({
    queryKey: ["admin", "withdrawals", status],
    queryFn: async (): Promise<AdminWithdrawal[]> => {
      let q = supabase
        .from("withdrawal_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (status !== "all") q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as AdminWithdrawal[];
    },
  });
}

export function useAdminTransactions(filters: { status: string; category: string }) {
  return useQuery({
    queryKey: ["admin", "transactions", filters],
    queryFn: async (): Promise<AdminTx[]> => {
      let q = supabase
        .from("transactions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(300);
      if (filters.status !== "all") q = q.eq("status", filters.status);
      if (filters.category !== "all") q = q.eq("category", filters.category);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as AdminTx[];
    },
  });
}

export function useAdminWallets(search: string) {
  const listWallets = useServerFn(listAdminWalletsServer);
  return useQuery({
    queryKey: ["admin", "wallets", search],
    queryFn: () => listWallets({ data: { search } }),
  });
}

const adminDepositDecisionSchema = z
  .object({
    id: z.string().uuid(),
    status: z.enum(["approved", "rejected"]),
    note: z.string().max(400).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.status === "rejected" && !value.note?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message: "A rejection reason is required",
      });
    }
  });

export const reviewDepositServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => adminDepositDecisionSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdminRoles(context);
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const { data: result, error } = await supabaseAdmin.rpc("admin_review_deposit", {
      _admin_id: context.userId,
      _deposit_id: data.id,
      _target_status: data.status,
      _note: data.note?.trim() || null,
    });
    if (error) throw new Error(error.message || "Deposit review failed");
    return result;
  });

const kycReviewSchema = z
  .object({
    id: z.string().uuid(),
    status: z.enum(["approved", "rejected"]),
    note: z.string().max(400).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.status === "rejected" && !value.note?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message: "A rejection note is required",
      });
    }
  });

export const reviewKycServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => kycReviewSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdminRoles(context, ["admin", "super_admin", "kyc_officer"]);
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const { data: result, error } = await (supabaseAdmin as any).rpc("admin_review_kyc", {
      _admin_id: context.userId,
      _submission_id: data.id,
      _target_status: data.status,
      _note: data.note?.trim() || null,
    });
    if (error) throw new Error(error.message || "KYC review failed");
    return result;
  });

export function useUpdateDepositStatus() {
  const qc = useQueryClient();
  const reviewDeposit = useServerFn(reviewDepositServer);
  return useMutation({
    mutationFn: async ({
      id,
      status,
      note,
    }: {
      id: string;
      status: "approved" | "rejected";
      note?: string;
    }) => {
      return reviewDeposit({ data: { id, status, note } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["deposits"] });
      qc.invalidateQueries({ queryKey: ["wallet"] });
    },
  });
}

const updateWithdrawalStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["approved", "rejected", "paid"]),
  note: z.string().max(400).optional(),
});

/** Loads the withdrawal's payout destination: snapshot columns, then the saved payment method. */
async function loadPayoutDestination(
  supabaseAdmin: NonNullable<Awaited<ReturnType<typeof importClient>>>,
  wd: {
    bank_name: string | null;
    account_number: string | null;
    account_name: string | null;
    payment_method_id: string | null;
    note: string | null;
  },
): Promise<{ bankName: string; accountNumber: string; accountName: string } | null> {
  if (wd.bank_name && wd.account_number) {
    return {
      bankName: wd.bank_name,
      accountNumber: wd.account_number,
      accountName: wd.account_name ?? "",
    };
  }
  if (wd.payment_method_id) {
    const { data: pm } = await supabaseAdmin
      .from("payment_methods")
      .select("bank_name, account_number, account_name")
      .eq("id", wd.payment_method_id)
      .maybeSingle();
    if (pm?.bank_name && pm.account_number) {
      return {
        bankName: pm.bank_name,
        accountNumber: pm.account_number,
        accountName: pm.account_name ?? "",
      };
    }
  }
  // Older requests kept the destination inside the user note:
  // "Bank · account number · account name".
  const parts = (wd.note ?? "").split(/[\u00B7|•\-]+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 3 && /^\d{10}$/.test(parts[1] ?? "")) {
    return { bankName: parts[0], accountNumber: parts[1], accountName: parts[2] };
  }
  return null;
}

async function debitWallet(
  supabaseAdmin: NonNullable<Awaited<ReturnType<typeof importClient>>>,
  adminId: string,
  withdrawalId: string,
): Promise<void> {
  const { error } = await supabaseAdmin.rpc("debit_withdrawal_wallet", {
    _admin_id: adminId,
    _withdrawal_id: withdrawalId,
  });
  if (error) throw new Error(error.message || "Could not debit the wallet — please retry");
}

async function importClient() {
  let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
  return supabaseAdmin;
}

export const updateWithdrawalStatusServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => updateWithdrawalStatusSchema.parse(data))
  .handler(async ({ data, context }) => {
    const roles = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (roles.error) throw new Error("Unable to verify administrator role");
    const isAdmin = (roles.data ?? []).some((row) =>
      ["admin", "super_admin", "staff_admin", "finance"].includes(String((row as { role?: string }).role ?? "")),
    );
    if (!isAdmin) throw new Error("Unauthorized: admin privileges required");

    const supabaseAdmin = await importClient();
    const { data: wd } = await supabaseAdmin
      .from("withdrawal_requests")
      .select(
        "*",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (!wd) throw new Error("Withdrawal request not found");
    const amount = Number(wd.amount);
    const destination = await loadPayoutDestination(supabaseAdmin, wd as never);
    const naira = `₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 2 })}`;
    const alreadyHasTransfer = Boolean(wd.transfer_code);

    if (data.status === wd.status) {
      return { ok: true, duplicate: true, status: wd.status, amount };
    }

    if (data.status === "rejected") {
      if (wd.status === "paid")
        throw new Error("This withdrawal was already paid — it cannot be rejected");
      if (wd.wallet_debited_at && !wd.wallet_refunded_at) {
        const curr = wd.currency || "NGN";
        const { data: wRow } = await supabaseAdmin
          .from("wallets")
          .select("id, balance")
          .eq("user_id", wd.user_id)
          .eq("currency", curr)
          .maybeSingle();
        if (wRow) {
          await supabaseAdmin
            .from("wallets")
            .update({ balance: Number(wRow.balance || 0) + amount, updated_at: new Date().toISOString() })
            .eq("id", wRow.id);
        }
        await supabaseAdmin
          .from("withdrawal_requests")
          .update({ wallet_refunded_at: new Date().toISOString() })
          .eq("id", wd.id);
      }
      if (
        wd.transfer_code ||
        ["transfer_initiating", "transfer_pending_review"].includes(wd.stage)
      ) {
        throw new Error("Confirm the Paystack transfer status before rejecting this request");
      }
      if (wd.status !== "pending")
        throw new Error("Only pending withdrawal requests can be rejected");
      await supabaseAdmin
        .from("withdrawal_requests")
        .update({ status: "rejected", stage: "rejected" })
        .eq("id", wd.id);
      await supabaseAdmin.from("notifications").insert({
        user_id: wd.user_id,
        title: "Withdrawal rejected",
        body: `${naira} was not approved. Reason: ${data.note?.trim() || "Contact support for details"}.`,
        category: "withdrawal",
      });
      await writeAdminAudit(
        supabaseAdmin,
        context.userId,
        "withdrawal.rejected",
        "withdrawal_requests",
        wd.id,
        { note: data.note ?? null },
      );
      return { ok: true, duplicate: false, status: "rejected", amount };
    }

    if (data.status === "approved") {
      if (wd.status === "paid") return { ok: true, duplicate: true, status: "paid", amount };
      if (
        wd.transfer_code ||
        ["transfer_initiating", "transfer_pending_review"].includes(wd.stage)
      ) {
        // Idempotent: the transfer was already initiated in a previous click.
        return { ok: true, duplicate: true, status: wd.status, amount };
      }
      if (wd.status !== "pending") {
        throw new Error("Only pending withdrawal requests can be approved");
      }
      if (!destination) throw new Error("No bank destination saved on this request");
      const accountName = destination.accountName?.trim();
      if (!accountName)
        throw new Error("The destination account name is missing — ask the user to resubmit");

      // Register the recipient before debiting or reserving the request.
      const { resolveBankCode, createRecipient, initiateTransfer } =
        await import("@/lib/paystack-transfers.server");
      const bankCode = await resolveBankCode(destination.bankName);
      if (!bankCode) {
        throw new Error(
          `Could not match "${destination.bankName}" to a Paystack bank — check the saved account`,
        );
      }
      const recipientCode = await createRecipient({
        accountName,
        accountNumber: destination.accountNumber,
        bankCode,
      });

      const transferReference = (
        wd.transfer_reference
          ? `zlx-${wd.reference}-${Date.now().toString(36)}`
          : `zlx-${wd.reference}`
      ).slice(0, 100);
      const { data: claim, error: claimError } = await supabaseAdmin
        .from("withdrawal_requests")
        .update({
          stage: "transfer_initiating",
          bank_name: destination.bankName,
          account_number: destination.accountNumber,
          account_name: accountName,
          transfer_recipient_code: recipientCode,
          transfer_reference: transferReference,
          wallet_debited_at: null,
          wallet_refunded_at: null,
        })
        .eq("id", wd.id)
        .eq("status", "pending")
        .neq("stage", "transfer_initiating")
        .is("transfer_code", null)
        .select("id")
        .maybeSingle();
      if (claimError) throw new Error("Could not reserve this withdrawal for processing");
      if (!claim) return { ok: true, duplicate: true, status: wd.status, amount };

      try {
        await debitWallet(supabaseAdmin, context.userId, wd.id);
      } catch (err) {
        await supabaseAdmin
          .from("withdrawal_requests")
          .update({
            stage: wd.stage,
            transfer_recipient_code: wd.transfer_recipient_code,
            transfer_reference: wd.transfer_reference,
          })
          .eq("id", wd.id);
        throw err;
      }

      let outcome;
      try {
        outcome = await initiateTransfer({
          amountNaira: amount,
          recipientCode,
          reference: transferReference,
          reason: `Zealex withdrawal ${wd.reference}`,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Transfer status could not be confirmed";
        if (/misconfigured|invalid transfer amount/i.test(message)) {
          const { error: refundError } = await (supabaseAdmin as any).rpc(
            "finalize_paystack_withdrawal",
            {
              _admin_id: context.userId,
              _withdrawal_id: wd.id,
              _expected_reference: transferReference,
              _outcome: "failed",
              _message: message,
            },
          );
          if (refundError) throw new Error("Transfer failed and automatic refund needs review");
          throw err instanceof Error ? err : new Error("Transfer failed");
        }
        // A network timeout can occur after the provider accepted the transfer.
        // Keep the debit and reference so an admin can check status before retrying.
        const { error: uncertainError } = await supabaseAdmin
          .from("withdrawal_requests")
          .update({ stage: "transfer_pending_review" })
          .eq("id", wd.id);
        if (uncertainError)
          throw new Error(
            "Transfer outcome is uncertain; preserve the reference and reconcile before retrying",
          );
        await supabaseAdmin.from("notifications").insert({
          user_id: wd.user_id,
          title: "Withdrawal status is being confirmed",
          body: `Your withdrawal to ${accountName} (${destination.bankName}) is being checked. Reference ${transferReference}.`,
          category: "withdrawal",
        });
        await writeAdminAudit(
          supabaseAdmin,
          context.userId,
          "withdrawal.transfer_uncertain",
          "withdrawal_requests",
          wd.id,
          {
            transfer_reference: transferReference,
          },
        );
        return { ok: true, duplicate: false, status: "pending", amount, transferSent: false };
      }

      if (outcome.status === "failed") {
        const { error: refundError } = await (supabaseAdmin as any).rpc(
          "finalize_paystack_withdrawal",
          {
            _admin_id: context.userId,
            _withdrawal_id: wd.id,
            _expected_reference: transferReference,
            _outcome: "failed",
            _message: outcome.message ?? null,
          },
        );
        if (refundError) throw new Error("Transfer failed and automatic refund needs review");
        throw new Error(outcome.message ?? "The payment provider rejected this transfer");
      }

      // Record Paystack's returned status; the status checker can finalize pending transfers.
      const savedStatus = outcome.status === "success" ? "paid" : "approved";
      if (outcome.status === "success") {
        const { error: finalizeError } = await (supabaseAdmin as any).rpc(
          "finalize_paystack_withdrawal",
          {
            _admin_id: context.userId,
            _withdrawal_id: wd.id,
            _expected_reference: transferReference,
            _outcome: "success",
            _transfer_code: outcome.transferCode ?? null,
          },
        );
        if (finalizeError)
          throw new Error(
            "Transfer succeeded but could not be finalized; check Paystack status before retrying",
          );
        return { ok: true, duplicate: false, status: "paid", amount, transferSent: true };
      }
      const { error: saveTransferError } = await supabaseAdmin
        .from("withdrawal_requests")
        .update({
          status: savedStatus,
          stage: savedStatus,
          bank_name: destination.bankName,
          account_number: destination.accountNumber,
          account_name: accountName,
          transfer_recipient_code: outcome.recipientCode ?? null,
          transfer_code: outcome.transferCode ?? null,
          transfer_reference: outcome.transferReference ?? null,
        })
        .eq("id", wd.id);
      if (saveTransferError) {
        throw new Error(
          "The transfer was initiated, but its final status could not be saved. Check Paystack status before retrying.",
        );
      }

      await supabaseAdmin.from("notifications").insert({
        user_id: wd.user_id,
        title: outcome.status === "success" ? "Withdrawal paid" : "Withdrawal approved",
        body:
          outcome.status === "success"
            ? `${naira} has been sent to ${accountName} (${destination.bankName}).`
            : `${naira} to ${accountName} (${destination.bankName}) is on its way. Ref ${outcome.transferReference ?? wd.reference}.`,
        category: "withdrawal",
      });
      await writeAdminAudit(
        supabaseAdmin,
        context.userId,
        "withdrawal.approved",
        "withdrawal_requests",
        wd.id,
        {
          transfer_code: outcome.transferCode ?? null,
          transfer_reference: outcome.transferReference ?? null,
          note: data.note ?? null,
        },
      );
      return { ok: true, duplicate: false, status: savedStatus, amount, transferSent: true };
    }

    // status === "paid": confirm an existing transfer or atomically debit an out-of-band payout.
    if (wd.transfer_code || ["transfer_initiating", "transfer_pending_review"].includes(wd.stage)) {
      throw new Error("Use Check Paystack status to confirm this transfer before marking it paid");
    }
    if (alreadyHasTransfer)
      throw new Error("Use Check Paystack status to confirm this transfer before marking it paid");
    if (destination) {
      const { error: destinationError } = await supabaseAdmin
        .from("withdrawal_requests")
        .update({
          bank_name: wd.bank_name ?? destination.bankName,
          account_number: wd.account_number ?? destination.accountNumber,
          account_name: wd.account_name ?? destination.accountName,
        })
        .eq("id", wd.id)
        .eq("status", "pending");
      if (destinationError) throw new Error("Could not save payout destination");
    }
    const { error: manualPayoutError } = await (supabaseAdmin as any).rpc(
      "mark_manual_withdrawal_paid",
      {
        _admin_id: context.userId,
        _withdrawal_id: wd.id,
        _note: data.note?.trim() || null,
      },
    );
    if (manualPayoutError)
      throw new Error(manualPayoutError.message || "Manual payout finalization failed");
    return { ok: true, duplicate: false, status: "paid", amount };
  });

/** Re-checks a transfer's live status with Paystack and finalizes the request. */
export const checkWithdrawalTransferServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const roles = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (roles.error) throw new Error("Unable to verify administrator role");
    const isAdmin = (roles.data ?? []).some((row) =>
      ["admin", "super_admin", "staff_admin", "finance"].includes(String((row as { role?: string }).role ?? "")),
    );
    if (!isAdmin) throw new Error("Unauthorized: admin privileges required");

    const supabaseAdmin = await importClient();
    const { data: wd } = await (supabaseAdmin as any)
      .from("withdrawal_requests")
      .select(
        "id, user_id, amount, status, reference, transfer_code, transfer_reference, bank_name, account_name, wallet_debited_at, wallet_refunded_at",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (!wd) throw new Error("Withdrawal request not found");
    if (!wd.transfer_code && !wd.transfer_reference) {
      throw new Error("No transfer has been sent for this request yet");
    }
    if (wd.status === "paid") {
      return { status: "paid", message: "Already finalized as paid" };
    }
    if (wd.wallet_refunded_at) {
      return {
        status: "failed",
        message: "This transfer was already confirmed failed and the wallet was refunded",
      };
    }

    const transferLookup = wd.transfer_code ?? wd.transfer_reference;
    if (!transferLookup) throw new Error("No transfer reference is available for this request");
    const { verifyTransfer } = await import("@/lib/paystack-transfers.server");
    const result = await verifyTransfer(transferLookup);
    const amount = Number(wd.amount);

    if (result.status === "success") {
      const { error } = await (supabaseAdmin as any).rpc("finalize_paystack_withdrawal", {
        _admin_id: context.userId,
        _withdrawal_id: wd.id,
        _expected_reference: transferLookup,
        _outcome: "success",
        _transfer_code: result.code ?? wd.transfer_code,
      });
      if (error) throw new Error(error.message || "Could not finalize successful transfer");
      return { status: "paid", message: "Transfer confirmed as paid" };
    }

    if (result.status === "failed") {
      const { error } = await (supabaseAdmin as any).rpc("finalize_paystack_withdrawal", {
        _admin_id: context.userId,
        _withdrawal_id: wd.id,
        _expected_reference: transferLookup,
        _outcome: "failed",
        _message: result.message ?? null,
      });
      if (error) throw new Error(error.message || "Could not safely finalize failed transfer");
      return { status: "failed", message: result.message ?? "Transfer failed — wallet refunded" };
    }

    return { status: "pending", message: result.message ?? "Transfer is still processing" };
  });

export function useUpdateWithdrawalStatus() {
  const qc = useQueryClient();
  const updateWithdrawalStatus = useServerFn(updateWithdrawalStatusServer);

  return useMutation({
    mutationFn: async ({
      id,
      status,
      note,
    }: {
      id: string;
      status: "approved" | "rejected" | "paid";
      note?: string;
    }) => {
      const result = await updateWithdrawalStatus({
        data: {
          id,
          status,
          note,
        },
      });
      return result;
    },
    onSuccess: (_result, variables) => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["withdrawals"] });
    },
  });
}

export function useCheckWithdrawalTransfer() {
  const qc = useQueryClient();
  const checkTransfer = useServerFn(checkWithdrawalTransferServer);
  return useMutation({
    mutationFn: ({ id }: { id: string }) => checkTransfer({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["withdrawals"] });
    },
  });
}

export function useUpdateTransactionStatus() {
  const qc = useQueryClient();
  const updateTransactionStatus = useServerFn(updateTransactionStatusServer);
  return useMutation({
    mutationFn: async ({
      id,
      status,
      stage,
      note,
    }: {
      id: string;
      status: "pending" | "processing" | "completed" | "rejected" | "cancelled";
      stage: string;
      note?: string;
    }) => {
      return updateTransactionStatus({ data: { id, status, stage, note } });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin"] }),
  });
}

const updateTransactionStatusSchema = z
  .object({
    id: z.string().uuid(),
    status: z.enum(["processing", "completed", "rejected", "cancelled"]),
    stage: z.string().min(1).max(40),
    note: z.string().max(400).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.status === "rejected" && !value.note?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message: "A rejection reason is required",
      });
    }
  });

export const updateTransactionStatusServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => updateTransactionStatusSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: roles, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (roleError) throw new Error("Unable to verify administrator role");
    if (
      !(roles ?? []).some((row) =>
        ["ADMIN", "SUPER_ADMIN", "STAFF_ADMIN", "FINANCE"].includes(String(row.role).toUpperCase()),
      )
    ) {
      throw new Error("Unauthorized: admin privileges required");
    }

    const stage =
      data.status === "completed"
        ? "payout_executed"
        : data.status === "rejected"
          ? "rejected"
          : data.stage;

    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const { data: result, error } = await (supabaseAdmin as any).rpc(
      "settle_exchange_transaction",
      {
        _transaction_id: data.id,
        _admin_id: context.userId,
        _target_status: data.status,
        _stage: stage,
        _note: data.note?.trim() ?? null,
      },
    );
    if (error) throw new Error(error.message || "Exchange update failed");
    return result as { ok: boolean; duplicate: boolean; status: string; amount: number };
  });

const adminRateUpdateSchema = z.object({
  kind: z.enum(["crypto", "giftcard"]),
  id: z.string().uuid(),
  buyRate: z.number().finite().nonnegative().max(1_000_000_000_000),
  sellRate: z.number().finite().nonnegative().max(1_000_000_000_000),
});

export const updateAdminRateServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => adminRateUpdateSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: roles, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (roleError) throw new Error("Unable to verify administrator role");
    if (
      !(roles ?? []).some((row) =>
        ["ADMIN", "SUPER_ADMIN", "STAFF_ADMIN", "FINANCE"].includes(String(row.role).toUpperCase()),
      )
    ) {
      throw new Error("Unauthorized: admin privileges required");
    }

    const table = data.kind === "crypto" ? "crypto_rates" : "giftcard_rates";
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const { data: updated, error } = await supabaseAdmin
      .from(table)
      .update({ buy_rate: data.buyRate, sell_rate: data.sellRate } as never)
      .eq("id", data.id)
      .select("id, buy_rate, sell_rate")
      .single();
    if (error) throw new Error(error.message || "Rate update failed");

    const { error: auditError } = await supabaseAdmin.from("audit_logs").insert({
      admin_id: context.userId,
      action: "rate.admin.update",
      entity_type: table,
      entity_id: data.id,
      details: { buy_rate: data.buyRate, sell_rate: data.sellRate },
    });
    if (auditError) console.error("[admin rates] audit insert failed", auditError.message);
    return updated;
  });

export function useUpdateAdminRate() {
  const qc = useQueryClient();
  const updateRate = useServerFn(updateAdminRateServer);
  return useMutation({
    mutationFn: (data: {
      kind: "crypto" | "giftcard";
      id: string;
      buyRate: number;
      sellRate: number;
    }) => updateRate({ data }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rates"] });
      qc.invalidateQueries({ queryKey: ["admin"] });
    },
  });
}

export function useSetProfileStatus() {
  const qc = useQueryClient();
  const setStatusServer = useServerFn(setAdminProfileStatusServer);
  return useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: string;
      status: "active" | "suspended" | "banned";
    }) => {
      return setStatusServer({ data: { id, status } });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "users"] }),
  });
}

const profileStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["active", "suspended", "banned"]),
});

export const setAdminProfileStatusServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => profileStatusSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdminRoles(context, ["admin", "super_admin", "staff_admin", "support"]);
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ account_status: data.status })
      .eq("id", data.id);
    if (error) throw new Error("Could not update account status");
    await supabaseAdmin.from("audit_logs").insert({
      admin_id: context.userId,
      action: `user.${data.status}`,
      entity_type: "profiles",
      entity_id: data.id,
      details: {},
    });
    return { ok: true };
  });

export function useAdjustWallet() {
  const qc = useQueryClient();
  const adjustWallet = useServerFn(adjustAdminWalletServer);
  return useMutation({
    mutationFn: async ({
      walletId,
      delta,
      reason,
    }: {
      walletId: string;
      delta: number;
      reason: string;
    }) => {
      return adjustWallet({ data: { walletId, delta, reason } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["wallet"] });
    },
  });
}

export function useAdminRoles() {
  const listRoles = useServerFn(listAdminRolesServer);
  return useQuery({
    queryKey: ["admin", "roles"],
    queryFn: () => listRoles({ data: undefined }),
  });
}

export const listAdminRolesServer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdminRoles(context, ["admin", "super_admin", "staff_admin", "support"]);
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const { data, error } = await supabaseAdmin.from("user_roles").select("user_id, role");
    if (error) throw new Error("Unable to load staff roles");
    return (data ?? []) as { user_id: string; role: string }[];
  });

const roleMutationSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["admin", "super_admin", "staff_admin", "finance", "support", "kyc_officer", "moderator"]),
});

export function useGrantRole() {
  const qc = useQueryClient();
  const mutateRole = useServerFn(mutateAdminRoleServer);
  return useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      return mutateRole({
        data: { userId, role: role as z.infer<typeof roleMutationSchema>["role"], grant: true },
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "roles"] }),
  });
}

export function useRevokeRole() {
  const qc = useQueryClient();
  const mutateRole = useServerFn(mutateAdminRoleServer);
  return useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      return mutateRole({
        data: { userId, role: role as z.infer<typeof roleMutationSchema>["role"], grant: false },
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "roles"] }),
  });
}

export const mutateAdminRoleServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => roleMutationSchema.extend({ grant: z.boolean() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdminRoles(context, ["admin", "super_admin", "staff_admin"]);
    if (data.userId === context.userId && !data.grant && data.role === "super_admin") {
      throw new Error("Use another super admin to change your own super admin role");
    }
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const { data: result, error } = await supabaseAdmin.rpc("admin_mutate_role", {
      _admin_id: context.userId,
      _target_user_id: data.userId,
      _role: data.role,
      _grant: data.grant,
    });
    if (error) throw new Error(error.message || "Role update failed");
    await supabaseAdmin.from("audit_logs").insert({
      admin_id: context.userId,
      action: data.grant ? "role.grant" : "role.revoke",
      entity_type: "user_roles",
      entity_id: data.userId,
      details: { role: data.role },
    });
    return result;
  });

export function useAuditLogs() {
  const loadAudit = useServerFn(loadAdminAuditLogsServer);
  return useQuery({
    queryKey: ["admin", "audit"],
    queryFn: () => loadAudit({ data: undefined }),
  });
}

export const loadAdminAuditLogsServer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdminRoles(context, ["admin", "super_admin", "staff_admin"]);
    let db: any = context.supabase; try { const mod = await import("@/integrations/supabase/client.server"); const probe = await mod.db.from("profiles").select("id").limit(1); if (!probe.error) db = mod.supabaseAdmin; } catch {}
    const { data, error } = await supabaseAdmin
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(`Unable to load audit logs: ${error.message}`);
    return (data ?? []) as {
      id: string;
      admin_id: string;
      action: string;
      entity_type: string | null;
      entity_id: string | null;
      details: Record<string, unknown> | null;
      created_at: string;
    }[];
  });
