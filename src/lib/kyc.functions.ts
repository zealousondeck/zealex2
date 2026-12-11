import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const schema = z.object({
  fullName: z.string().trim().min(2).max(80),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  address: z.string().trim().min(5).max(300),
  idType: z.enum(["nin", "passport", "drivers_license", "voters_card"]),
  idNumber: z.string().trim().min(4).max(40),
  idDocumentPath: z.string().max(500),
  selfiePath: z.string().max(500),
  proofOfAddressPath: z.string().max(500).optional(),
});

export const submitKycServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => schema.parse(data))
  .handler(async ({ data, context }) => {
    const userId = context.userId;
    if (!data.idDocumentPath.startsWith(`${userId}/id-`) || !data.selfiePath.startsWith(`${userId}/selfie-`)) {
      throw new Error("ID and selfie documents must be uploaded to their matching account folders");
    }
    if (data.proofOfAddressPath && !data.proofOfAddressPath.startsWith(`${userId}/address-`)) {
      throw new Error("Address proof must be uploaded to your account folder");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: previous, error: previousError } = await supabaseAdmin
      .from("kyc_submissions")
      .select("id, status, provider")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (previousError) throw new Error("Could not check your existing verification status");
    if (previous?.status === "pending" && previous.provider !== "dojah") {
      throw new Error("Your KYC submission is already under review");
    }
    if (previous?.status === "approved") throw new Error("Your identity is already verified");

    const paths = [data.idDocumentPath, data.selfiePath, data.proofOfAddressPath].filter((value): value is string => Boolean(value));
    const downloads = await Promise.all(paths.map((path) => supabaseAdmin.storage.from("kyc-documents").download(path)));
    for (const { data: file, error } of downloads) {
      if (error || !file) throw new Error("A required KYC document could not be verified");
      if (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "application/pdf"].includes(file.type)) {
        throw new Error("KYC documents must be JPEG, PNG, or PDF and no larger than 5 MB");
      }
    }

    const submission = {
      full_name: data.fullName,
      date_of_birth: data.dateOfBirth,
      address: data.address,
      id_type: data.idType,
      id_number: data.idNumber,
      id_document_path: data.idDocumentPath,
      selfie_path: data.selfiePath,
      proof_of_address_path: data.proofOfAddressPath ?? null,
      status: "pending",
      provider: null,
      provider_reference: null,
      provider_status: null,
      provider_result: null,
      provider_verified_at: null,
    };
    const { error } = previous?.status === "pending"
      ? await supabaseAdmin.from("kyc_submissions").update(submission).eq("id", previous.id)
      : await supabaseAdmin.from("kyc_submissions").insert({ ...submission, user_id: userId });
    if (error) throw new Error("Could not submit KYC for review");

    const { error: notificationError } = await supabaseAdmin.from("notifications").insert({
      user_id: userId,
      title: "KYC submitted",
      body: "Your identity verification is under review.",
      category: "kyc",
    });
    if (notificationError) console.error("[kyc] submission notification failed", notificationError.message);
    return { status: "pending" as const };
  });

export const startDojahKycServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const appId = process.env.DOJAH_APP_ID;
    const publicKey = process.env.DOJAH_PUBLIC_KEY;
    const widgetId = process.env.DOJAH_WIDGET_ID;
    if (!appId || !publicKey || !widgetId) {
      throw new Error("Dojah verification is not configured. Please use the manual form.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: providerReference, error } = await supabaseAdmin.rpc("start_dojah_kyc", {
      _user_id: context.userId,
    });
    if (error || !providerReference) {
      if (error?.message.includes("attempt limit")) {
        throw new Error("You have reached the Dojah attempt limit. Please try again later.");
      }
      throw new Error("Could not start Dojah verification. Please use the manual form.");
    }

    return { appId, publicKey, widgetId, providerReference };
  });
