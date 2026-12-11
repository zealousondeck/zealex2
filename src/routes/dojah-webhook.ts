import crypto from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type DojahStep = { status?: unknown; data?: Record<string, unknown> };
type DojahEvent = {
  reference_id?: unknown;
  verification_status?: unknown;
  status?: unknown;
  id_type?: unknown;
  value?: unknown;
  verification_value?: unknown;
  data?: Record<string, DojahStep>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function summarize(event: DojahEvent) {
  const steps: Record<string, boolean | null> = {};
  for (const [name, step] of Object.entries(event.data ?? {})) {
    if (isRecord(step) && typeof step.status === "boolean") {
      steps[name] = step.status;
    }
  }

  const idStep = event.data?.id;
  const governmentStep = event.data?.government_data;
  const idRecord = isRecord(idStep?.data) ? idStep.data : {};
  const governmentRecord = isRecord(governmentStep?.data) ? governmentStep.data : {};
  const ninRecord = isRecord(governmentRecord.nin) ? governmentRecord.nin : {};
  const ninEntity = isRecord(ninRecord.entity) ? ninRecord.entity : {};
  const identifierCandidates = [
    event.value,
    event.verification_value,
    idRecord.id_data && isRecord(idRecord.id_data) ? idRecord.id_data.document_number : undefined,
    ninEntity.nin,
  ];
  const identifier = identifierCandidates.find(
    (value): value is string | number =>
      (typeof value === "string" || typeof value === "number") && String(value).length > 0,
  );
  const idLast4 = identifier === undefined ? null : String(identifier).slice(-4);
  const idType = typeof event.id_type === "string" ? event.id_type.slice(0, 40) : null;

  const governmentIdSteps = ["government_data", "id"].filter((key) =>
    Object.prototype.hasOwnProperty.call(event.data ?? {}, key),
  );
  const governmentIdPassed =
    governmentIdSteps.length > 0 && governmentIdSteps.every((key) => steps[key] === true);
  const selfiePassed = steps.selfie === true;
  const livenessPassed =
    !Object.prototype.hasOwnProperty.call(event.data ?? {}, "liveness") ||
    steps.liveness === true;
  const completed = event.verification_status === "Completed";
  const approved =
    completed && event.status === true && governmentIdPassed && selfiePassed && livenessPassed;

  return {
    summary: { steps, id_type: idType, id_last4: idLast4 },
    providerStatus:
      typeof event.verification_status === "string"
        ? event.verification_status.slice(0, 40)
        : "Unknown",
    approved,
    verifiedAt: completed ? new Date().toISOString() : null,
  };
}

export const Route = createFileRoute("/dojah-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text();
        const signature = request.headers.get("x-dojah-signature") ?? "";
        const secret = process.env.DOJAH_WEBHOOK_SECRET;
        if (!secret || !signature) return new Response("Unauthorized", { status: 401 });

        const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
        const actualBuffer = Buffer.from(signature, "utf8");
        const expectedBuffer = Buffer.from(expected, "utf8");
        if (
          actualBuffer.length !== expectedBuffer.length ||
          !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
        ) {
          return new Response("Unauthorized", { status: 401 });
        }

        let payload: unknown;
        try {
          payload = JSON.parse(rawBody);
        } catch {
          return new Response("Malformed JSON", { status: 400 });
        }
        if (!isRecord(payload)) return new Response("Malformed event", { status: 400 });

        const event = payload as DojahEvent;
        if (typeof event.reference_id !== "string" || !event.reference_id.trim()) {
          return new Response("Missing reference", { status: 400 });
        }
        const { summary, providerStatus, approved, verifiedAt } = summarize(event);
        const { data: knownReference, error: lookupError } = await supabaseAdmin
          .from("kyc_submissions")
          .select("id")
          .eq("provider", "dojah")
          .eq("provider_reference", event.reference_id)
          .maybeSingle();
        if (lookupError) {
          return new Response("Unable to process event", { status: 500 });
        }
        if (!knownReference) return new Response(null, { status: 200 });

        const { error } = await supabaseAdmin.rpc("record_dojah_kyc_result", {
          _provider_reference: event.reference_id,
          _provider_status: providerStatus,
          _provider_result: summary,
          _approve: approved,
          _verified_at: verifiedAt,
        });
        if (error) return new Response("Unable to process event", { status: 500 });
        return new Response(null, { status: 200 });
      },
    },
  },
});
