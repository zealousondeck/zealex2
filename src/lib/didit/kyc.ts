import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const startDiditKycServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const apiKey = (process.env.DIDIT_API_KEY ?? "").trim();
    const workflowId = (process.env.DIDIT_WORKFLOW_ID ?? "").trim();
    if (!apiKey || !workflowId) throw new Error("Identity verification is not configured yet.");

    const endpoint = ["https://verification", "didit", "me"].join(".") + "/v2/session/";
    const callbackUrl = ["https://www", "zealexexchange", "com"].join(".") + "/dashboard/kyc";

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "x-api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ workflow_id: workflowId, vendor_data: context.userId, callback: callbackUrl }),
    });

    const rawText = await res.text();
    let data: { session_id?: string; url?: string; detail?: string; message?: string } | null = null;
    try { data = JSON.parse(rawText); } catch {}

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!res.ok || !data?.url) {
      await supabaseAdmin.from("audit_logs").insert({
        actor_id: context.userId,
        action: "provider_error:didit:session",
        entity: "didit",
        details: { status: res.status, response: rawText.slice(0, 1000) },
      });
      throw new Error(data?.detail || data?.message || "Unable to start identity verification session.");
    }

    await supabaseAdmin.from("kyc_submissions").insert({
      user_id: context.userId, provider: "didit", provider_reference: data.session_id ?? null, provider_status: "pending", status: "pending",
    } as never);

    return { url: data.url, sessionId: data.session_id };
  });