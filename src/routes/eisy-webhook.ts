import crypto from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/eisy-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const sec = (process.env.EISY_WEBHOOK_SECRET ?? "").trim();
        const raw = await request.text();
        if (sec) {
          const sig = request.headers.get("x-webhook-signature") ?? "";
          const exp = crypto.createHmac("sha256", sec).update(raw).digest("hex");
          if (!sig || sig.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) {
            return new Response("Invalid signature", { status: 401 });
          }
        }
        const ev = JSON.parse(raw || "{}") as { eventType?: string; externalRef?: string; trade?: { clientReference?: string; reason?: string } };
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const et = String(ev.eventType ?? "");
        if (et === "customer.kyc.approved" && ev.externalRef) {
          await supabaseAdmin.from("kyc_submissions").update({ status: "approved", provider_status: "approved" } as never).eq("user_id", ev.externalRef);
        }
        const ref = ev.trade?.clientReference;
        if (ref && et.startsWith("giftcard.")) {
          if (et.endsWith(".completed")) await supabaseAdmin.from("transactions").update({ status: "completed", stage: "paid" } as never).eq("reference", ref);
          if (et.endsWith(".rejected") || et.endsWith(".failed")) await supabaseAdmin.from("transactions").update({ status: "failed", reviewer_notes: ev.trade?.reason || "Failed" } as never).eq("reference", ref);
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    },
  },
});