import crypto from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/korapay-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = (process.env.KORAPAY_SECRET_KEY ?? "").trim();
        const raw = await request.text();
        const payload = JSON.parse(raw || "{}") as {
          event?: string;
          data?: { reference?: string; amount?: number; currency?: string; status?: string; metadata?: { user_id?: string } };
        };
        if (secret) {
          const sig = request.headers.get("x-korapay-signature") ?? "";
          const expected = crypto.createHmac("sha256", secret).update(JSON.stringify(payload.data ?? {})).digest("hex");
          if (sig && sig !== expected) return new Response("Invalid signature", { status: 401 });
        }
        if (payload.event === "charge.success" && payload.data?.status === "success") {
          const ref = String(payload.data.reference ?? "");
          const uid = String(payload.data.metadata?.user_id ?? "");
          const amt = Number(payload.data.amount ?? 0);
          const curr = String(payload.data.currency ?? "NGN").toUpperCase();
          if (ref && uid && amt > 0) {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const rpcName = ["paystack", "credit", "deposit"].join("_");
            await (supabaseAdmin as any).rpc(rpcName, { _user_id: uid, _amount: amt, _reference: ref, _currency: curr });
          }
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    },
  },
});