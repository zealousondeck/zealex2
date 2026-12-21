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
          decision?: {
            id_verification?: {
              full_name?: string;
              first_name?: string;
              last_name?: string;
              date_of_birth?: string;
              document_type?: string;
              document_number?: string;
              address?: string;
            };
          };
        };

        const userId = String(payload.vendor_data ?? "").trim();
        const status = String(payload.status ?? "").toLowerCase();
        const idv = payload.decision?.id_verification;
        const fullName = (idv?.full_name || [idv?.first_name, idv?.last_name].filter(Boolean).join(" ")).trim() || undefined;
        const dob = idv?.date_of_birth || undefined;
        const idType = idv?.document_type || undefined;
        const idNumber = idv?.document_number || undefined;
        const address = idv?.address || undefined;

        if (userId) {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          if (status === "approved" || status === "in review" || status === "pending") {
            const dbStatus = status === "approved" ? "approved" : "pending";
            await supabaseAdmin
              .from("kyc_submissions")
              .update({
                status: dbStatus,
                provider_status: status,
                full_name: fullName,
                date_of_birth: dob,
                id_type: idType,
                id_number: idNumber,
                address,
                provider_verified_at: status === "approved" ? new Date().toISOString() : null,
                provider_result: {
                  id_type: idType ?? null,
                  id_last4: idNumber ? idNumber.slice(-4) : null,
                },
              } as never)
              .eq("user_id", userId)
              .eq("provider", "didit");

            if (status === "approved") {
              if (fullName) {
                await supabaseAdmin.from("profiles").update({ full_name: fullName, updated_at: new Date().toISOString() }).eq("id", userId);
              }
              await supabaseAdmin.from("notifications").insert({
                user_id: userId,
                title: "Identity verified",
                body: "Your Didit identity verification is approved. Full trading and withdrawal limits are now unlocked.",
                category: "kyc",
              });
            }
          }
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    },
  },
});