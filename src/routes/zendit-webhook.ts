import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/zendit-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as {
          transactionId?: string;
          status?: string;
          error?: { message?: string };
        } | null;

        const ref = String(body?.transactionId ?? "").trim();
        const st = String(body?.status ?? "").toUpperCase();
        if (ref) {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          if (st === "DONE") {
            await supabaseAdmin
              .from("transactions")
              .update({ status: "completed", stage: "paid" } as never)
              .eq("reference", ref);
          } else if (st === "FAILED") {
            await supabaseAdmin
              .from("transactions")
              .update({ status: "failed", reviewer_notes: body?.error?.message || "Delivery failed" } as never)
              .eq("reference", ref);
          }
        }

        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    },
  },
});