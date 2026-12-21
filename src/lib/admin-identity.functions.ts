import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getUserOriginsServer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: roles } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    const allowed = (roles ?? []).some((r) => ["admin", "super_admin", "staff_admin"].includes(String(r.role)));
    if (!allowed) throw new Error("Unauthorized");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const map: Record<string, { country: string; lastSignIn: string | null }> = {};
    for (const u of data?.users ?? []) {
      const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
      map[u.id] = {
        country: String(meta.country || "NG").toUpperCase(),
        lastSignIn: u.last_sign_in_at ?? null,
      };
    }
    return map;
  });

export const updateUserIdentityServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({
    userId: z.string().uuid(),
    fullName: z.string().min(2).max(100),
    phone: z.string().max(30).default(""),
    country: z.string().min(2).max(10).default("NG"),
  }).parse(raw))
  .handler(async ({ data, context }) => {
    const { data: roles } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    const isFullAdmin = (roles ?? []).some((r) => ["admin", "super_admin"].includes(String(r.role)));
    if (!isFullAdmin) throw new Error("Only full Admins can edit user identity records");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("profiles").update({
      full_name: data.fullName.trim(),
      phone: data.phone.trim() || null,
      updated_at: new Date().toISOString(),
    }).eq("id", data.userId);
    await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      user_metadata: { full_name: data.fullName.trim(), phone: data.phone.trim(), country: data.country.toUpperCase() },
    });
    await supabaseAdmin.from("audit_logs").insert({
      admin_id: context.userId,
      action: "user.identity.updated",
      entity_type: "profiles",
      entity_id: data.userId,
      details: { full_name: data.fullName, phone: data.phone, country: data.country },
    });
    return { ok: true };
  });