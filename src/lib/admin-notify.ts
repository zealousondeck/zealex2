import { createServerFn, useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type NotificationHistory = {
  id: string;
  user_id: string;
  title: string;
  body: string | null;
  category: string;
  read: boolean;
  created_at: string;
};

const NOTIFICATION_ROLES = ["admin", "super_admin", "support", "moderator"];

async function assertCanSend(context: { supabase: any; userId: string }) {
  const { data: roles, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
  if (error) throw new Error("Unable to verify notification permissions");
  if (!(roles ?? []).some((row: { role: string }) => NOTIFICATION_ROLES.includes(String(row.role).toLowerCase()))) {
    throw new Error("Unauthorized: notification permission required");
  }
}

const historySchema = z.object({ search: z.string().max(200).default(""), category: z.string().max(40).default("all") });

export const listNotificationHistoryServer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => historySchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertCanSend(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let query = supabaseAdmin.from("notifications").select("*").order("created_at", { ascending: false }).limit(300);
    if (data.category !== "all") query = query.eq("category", data.category);
    const search = data.search.trim();
    if (search) query = query.or(`title.ilike.%${search}%,body.ilike.%${search}%`);
    const { data: rows, error } = await query;
    if (error) throw new Error("Unable to load notification history");
    return (rows ?? []) as NotificationHistory[];
  });

export function useNotificationHistory(search: string, category: string) {
  const listHistory = useServerFn(listNotificationHistoryServer);
  return useQuery({
    queryKey: ["admin", "notif-history", search, category],
    queryFn: () => listHistory({ data: { search, category } }),
  });
}

const broadcastSchema = z.object({
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().max(2000).default(""),
  category: z.enum(["system", "promo", "security", "transaction"]),
  targetUserId: z.string().uuid().optional(),
});

export const sendBroadcastServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => broadcastSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertCanSend(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let userIds: string[];
    if (data.targetUserId) {
      const { data: profile, error } = await supabaseAdmin.from("profiles").select("id").eq("id", data.targetUserId).maybeSingle();
      if (error) throw new Error("Unable to verify notification recipient");
      if (!profile) throw new Error("Notification recipient not found");
      userIds = [profile.id];
    } else {
      const { data: profiles, error } = await supabaseAdmin.from("profiles").select("id").eq("account_status", "active");
      if (error) throw new Error("Unable to load notification recipients");
      userIds = (profiles ?? []).map((profile) => profile.id);
    }
    if (!userIds.length) throw new Error("No recipients found");

    for (let i = 0; i < userIds.length; i += 500) {
      const rows = userIds.slice(i, i + 500).map((user_id) => ({
        user_id,
        title: data.title,
        body: data.body || null,
        category: data.category,
      }));
      const { error } = await supabaseAdmin.from("notifications").insert(rows);
      if (error) throw new Error("Unable to send all in-app notifications");
    }

    const { error: auditError } = await supabaseAdmin.from("audit_logs").insert({
      admin_id: context.userId,
      action: "notification.broadcast",
      entity_type: "notifications",
      details: { recipients: userIds.length, title: data.title, category: data.category, target: data.targetUserId ?? "all" },
    });
    if (auditError) console.error("[admin notify] audit insert failed", auditError.message);
    return { recipients: userIds.length, delivery: "in_app" as const };
  });

export function useSendBroadcast() {
  const qc = useQueryClient();
  const send = useServerFn(sendBroadcastServer);
  return useMutation({
    mutationFn: (data: z.infer<typeof broadcastSchema>) => send({ data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "notif-history"] }),
  });
}
