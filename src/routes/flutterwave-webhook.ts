import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/flutterwave-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const hash = (process.env.FLUTTERWAVE_WEBHOOK_HASH ?? "").trim();
        if (hash && (request.headers.get("verif-hash") ?? "") !== hash) {
          return new Response("Invalid signature", { status: 401 });
        }
        const payload = (await request.json().catch(() => null)) as {
          event?: string;
          data?: { tx_ref?: string; amount?: number; currency?: string; status?: string; meta?: { user_id?: string } };
        } | null;

        if (payload?.event === "charge.completed" && payload.data?.status === "successful") {
          const ref = String(payload.data.tx_ref ?? "");
          const uid = String(payload.data.meta?.user_id ?? "");
          const amt = Number(payload.data.amount ?? 0);
          const curr = String(payload.data.currency ?? "NGN").toUpperCase();
          if (ref && uid && amt > 0) {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            await supabaseAdmin.rpc("paystack_credit_deposit", {
              _user_id: uid, _amount: amt, _reference: ref, _currency: curr,
            });
          }
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    },
  },
});
