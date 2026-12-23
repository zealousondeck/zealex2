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

        const payload = JSON.parse(rawBody || "{}") as Record<string, any>;
        const userId = String(payload.vendor_data ?? "").trim();
        const sessionId = String(payload.session_id ?? "").trim();
        const status = String(payload.status ?? "").toLowerCase();

        let decision = payload.decision ?? {};
        const apiKey = (process.env.DIDIT_API_KEY ?? "").trim();
        if (sessionId && apiKey && !decision?.id_verification) {
          try {
            const res = await fetch(`https://didit.me{encodeURIComponent(sessionId)}/decision/`, {
              headers: { "x-api-key": apiKey },
            });
            if (res.ok) {
              const fullDecision = await res.json();
              decision = fullDecision?.decision ?? fullDecision ?? decision;
            }
          } catch (err) {
            console.error("[didit-webhook] decision fetch error:", err);
          }
        }

        const rawIdv = Array.isArray(decision?.id_verification)
          ? decision.id_verification[0]
          : decision?.id_verification ?? decision?.kyc ?? {};

        const fullName = (
          rawIdv?.full_name ||
          [rawIdv?.first_name, rawIdv?.last_name].filter(Boolean).join(" ")
        ).trim() || undefined;
        const dob = rawIdv?.date_of_birth || rawIdv?.dob || undefined;
        const idType = rawIdv?.document_type || rawIdv?.id_type || undefined;
        const idNumber = rawIdv?.document_number || rawIdv?.personal_number || rawIdv?.id_number || undefined;
        const address = rawIdv?.address || rawIdv?.formatted_address || undefined;

        if (userId) {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          if (status === "approved" || status === "in review" || status === "pending") {
            const dbStatus = status === "approved" ? "approved" : "pending";
            const { data: prof } = await supabaseAdmin
              .from("profiles")
              .select("full_name")
              .eq("id", userId)
              .maybeSingle();

            const resolvedName = fullName || (prof?.full_name ? String(prof.full_name).trim() : undefined);

            const updateFields: Record<string, unknown> = {
              status: dbStatus,
              provider_status: status,
              provider_verified_at: status === "approved" ? new Date().toISOString() : null,
              provider_result: {
                id_type: idType ?? null,
                id_last4: idNumber ? String(idNumber).slice(-4) : null,
              },
            };
            if (resolvedName) updateFields.full_name = resolvedName;
            if (dob) updateFields.date_of_birth = dob;
            if (idType) updateFields.id_type = idType;
            if (idNumber) updateFields.id_number = idNumber;
            if (address) updateFields.address = address;

            await supabaseAdmin
              .from("kyc_submissions")
              .update(updateFields as never)
              .eq("user_id", userId);

            if (status === "approved") {
              if (resolvedName) {
                await supabaseAdmin
                  .from("profiles")
                  .update({ full_name: resolvedName, updated_at: new Date().toISOString() })
                  .eq("id", userId);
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