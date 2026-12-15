import crypto from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/didit-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = (process.env.DIDIT_WEBHOOK_SECRET ?? "").trim();
        const rawBody = await request.text();
        if (secret) {
          const sig = request.headers.get("x-signature") ?? "";
          const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
          if (!sig || sig !== expected) {
            return new Response("Invalid signature", { status: 401 });
          }
        }

        const payload = JSON.parse(rawBody || "{}") as {
          session_id?: string;
          status?: string;
          vendor_data?: string;
        };

        const userId = String(payload.vendor_data ?? "").trim();
        const status = String(payload.status ?? "").toLowerCase();
        if (userId && status === "approved") {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          await supabaseAdmin
            .from("kyc_submissions")
            .update({
              status: "approved",
              provider_status: "approved",
              provider_verified_at: new Date().toISOString(),
            } as never)
            .eq("user_id", userId)
            .eq("provider", "didit");

          await supabaseAdmin.from("notifications").insert({
            user_id: userId,
            title: "Identity verified",
            body: "Your identity verification is approved. Full trading limits are now unlocked.",
            category: "kyc",
          });
        }

        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    },
  },
});