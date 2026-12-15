import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createServerFn, useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type SettingsMap = Record<string, unknown>;

export function useAppSettings() {
  return useQuery({
    queryKey: ["app-settings"],
    queryFn: async (): Promise<SettingsMap> => {
      const { data, error } = await supabase.from("app_settings").select("key, value");
      if (error) throw error;
      const map: SettingsMap = {};
      for (const r of (data ?? []) as { key: string; value: unknown }[]) {
        map[r.key] = r.value;
      }
      return map;
    },
  });
}

export function useUpdateSetting() {
  const qc = useQueryClient();
  const updateSetting = useServerFn(updateAdminSettingServer);
  return useMutation({
    mutationFn: async ({ key, value }: { key: string; value: unknown }) => {
      return updateSetting({ data: { key, value } });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["app-settings"] }),
  });
}

const adminSettingSchema = z.object({
  key: z.enum([
    "exchange_name",
    "support_email",
    "support_phone",
    "referral_percentage",
    "referral_percent",
    "min_withdrawal",
    "max_withdrawal",
    "maintenance_mode",
    "assistant_facts",
    "crypto_margins",
    "crypto_deposit_wallets", "provider_toggles", "country_services",
  ]),
  value: z.unknown(),
});

export const updateAdminSettingServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => adminSettingSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: roles, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (roleError) throw new Error("Unable to verify administrator role");
    if (!(roles ?? []).some((row) => ["admin", "super_admin"].includes(String(row.role).toLowerCase()))) {
      throw new Error("Unauthorized: settings access required");
    }
    const serialized = JSON.stringify(data.value);
    if (serialized === undefined || serialized.length > 20_000) throw new Error("Setting value is invalid or too large");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const keys = data.key === "referral_percentage" || data.key === "referral_percent"
      ? ["referral_percentage", "referral_percent"]
      : [data.key];
    for (const key of keys) {
      const { error } = await supabaseAdmin
        .from("app_settings")
        .upsert({ key, value: data.value as never, updated_by: context.userId }, { onConflict: "key" });
      if (error) throw new Error(error.message || `Unable to save ${key}`);
    }
    await supabaseAdmin.from("audit_logs").insert({
      admin_id: context.userId,
      action: "settings.update",
      entity_type: "app_settings",
      entity_id: data.key,
      details: { key: data.key },
    });
    return { ok: true };
  });
