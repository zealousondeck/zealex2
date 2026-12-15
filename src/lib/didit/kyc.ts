import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const startDiditKycServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const apiKey = (process.env.DIDIT_API_KEY ?? "").trim();
    const workflowId = (process.env.DIDIT_WORKFLOW_ID ?? "").trim();
    if (!apiKey || !workflowId) {
      throw new Error("Didit KYC credentials are not configured yet.");
    }

    const res = await fetch("https://didit.me", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        workflow_id: workflowId,
        vendor_data: context.userId,
        callback: "https://zealexexchange.com",
      }),
    });

    const data = (await res.json().catch(() => null)) as { session_id?: string; url?: string; detail?: string } | null;
    if (!res.ok || !data?.url) {
      throw new Error(data?.detail || "Unable to start identity verification session.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("kyc_submissions").insert({
      user_id: context.userId,
      provider: "didit",
      provider_reference: data.session_id ?? null,
      provider_status: "pending",
      status: "pending",
    } as never);

    return { url: data.url, sessionId: data.session_id };
  });