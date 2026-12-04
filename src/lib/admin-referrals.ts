import { createServerFn, useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type TopReferrer = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  referral_code: string | null;
  referrals: number;
  earnings: number;
};

export function useReferralOverview() {
  const loadOverview = useServerFn(loadAdminReferralOverviewServer);
  return useQuery({
    queryKey: ["admin", "referrals"],
    queryFn: () => loadOverview({ data: undefined }),
  });
}

export const loadAdminReferralOverviewServer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: roles, error: roleError } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    if (roleError) throw new Error("Unable to verify referral permissions");
    if (!(roles ?? []).some((row) => ["admin", "super_admin", "finance"].includes(String(row.role).toLowerCase()))) {
      throw new Error("Unauthorized: referral access required");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: refs, error } = await supabaseAdmin.from("referrals").select("referrer_id, earnings, status");
    if (error) throw new Error("Unable to load referral records");
    const buckets = new Map<string, { count: number; earnings: number }>();
    for (const row of refs ?? []) {
      const current = buckets.get(row.referrer_id) ?? { count: 0, earnings: 0 };
      current.count += 1;
      current.earnings += Number(row.earnings || 0);
      buckets.set(row.referrer_id, current);
    }
    const ids = [...buckets.keys()];
    const { data: profiles, error: profileError } = ids.length
      ? await supabaseAdmin.from("profiles").select("id, full_name, email, referral_code").in("id", ids)
      : { data: [], error: null };
    if (profileError) throw new Error("Unable to load referral profiles");
    const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
    const top: TopReferrer[] = ids.map((id) => {
      const totals = buckets.get(id)!;
      const profile = profileMap.get(id);
      return {
        user_id: id,
        full_name: profile?.full_name ?? null,
        email: profile?.email ?? null,
        referral_code: profile?.referral_code ?? null,
        referrals: totals.count,
        earnings: totals.earnings,
      };
    }).sort((a, b) => b.earnings - a.earnings || b.referrals - a.referrals);
    return { top, totalRefs: refs?.length ?? 0, totalPaid: top.reduce((sum, row) => sum + row.earnings, 0) };
  });

const referralAdjustmentSchema = z.object({
  referrerId: z.string().uuid(),
  delta: z.number().finite().refine((value) => value !== 0 && Math.round(value * 100) === value * 100),
  reason: z.string().trim().min(1).max(400),
});

export const adjustReferralEarningsServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => referralAdjustmentSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: roles, error: roleError } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    if (roleError) throw new Error("Unable to verify referral permissions");
    if (!(roles ?? []).some((row) => ["admin", "super_admin", "finance"].includes(String(row.role).toLowerCase()))) {
      throw new Error("Unauthorized: referral adjustments require finance access");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await (supabaseAdmin as any).rpc("admin_adjust_referral_earnings", {
      _admin_id: context.userId,
      _referrer_id: data.referrerId,
      _delta: data.delta,
      _reason: data.reason,
    });
    if (error) throw new Error(error.message || "Referral adjustment failed");
    return result;
  });

export function useSetReferralEarnings() {
  const qc = useQueryClient();
  const adjust = useServerFn(adjustReferralEarningsServer);
  return useMutation({
    mutationFn: async ({
      referrerId,
      delta,
      reason,
    }: {
      referrerId: string;
      delta: number;
      reason: string;
    }) => {
      return adjust({ data: { referrerId, delta, reason } });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "referrals"] }),
  });
}
