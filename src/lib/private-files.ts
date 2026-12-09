import { supabaseAdmin } from "@/integrations/supabase/client.server";

type PrivateBucket = "Trades" | "kyc-documents";

const staffRoles = {
  trade: ["admin", "super_admin", "finance"],
  kyc: ["admin", "super_admin", "kyc_officer"],
  deposits: ["admin", "super_admin", "finance"],
} as const;

function response(message: string, status: number): Response {
  return new Response(message, { status, headers: { "Cache-Control": "no-store" } });
}

function isSafeObjectPath(path: string): boolean {
  return (
    path.length > 0 &&
    path.length <= 500 &&
    !path.startsWith("/") &&
    !path.includes("\\") &&
    !path.includes("\0") &&
    path.split("/").every((segment) => segment.length > 0 && segment !== "." && segment !== "..")
  );
}

export async function getPrivateFileResponse(
  request: Request,
  bucket: PrivateBucket,
  path: string,
): Promise<Response> {
  if (!isSafeObjectPath(path)) return response("Not found", 404);

  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return response("Unauthorized", 401);

  const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
  const user = authData.user;
  if (authError || !user) return response("Unauthorized", 401);

  const ownsPath = path.startsWith(`${user.id}/`);
  const { data: roleRows, error: roleError } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);
  if (roleError) throw new Error(`Unable to authorize private file access: ${roleError.message}`);
  const roles = (roleRows ?? []).map((row) => String(row.role).toLowerCase());

  let allowed = ownsPath;
  if (bucket === "Trades" && !allowed) {
    allowed = roles.some((role) => (staffRoles.trade as readonly string[]).includes(role));
  }

  if (bucket === "kyc-documents" && !allowed) {
    const [idDocument, selfie, addressProof, depositProof] = await Promise.all([
      supabaseAdmin
        .from("kyc_submissions")
        .select("id")
        .eq("id_document_path", path)
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("kyc_submissions")
        .select("id")
        .eq("selfie_path", path)
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("kyc_submissions")
        .select("id")
        .eq("proof_of_address_path", path)
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("deposit_requests")
        .select("user_id")
        .eq("proof_path", path)
        .limit(1)
        .maybeSingle(),
    ]);

    const lookupError =
      idDocument.error ?? selfie.error ?? addressProof.error ?? depositProof.error;
    if (lookupError) {
      throw new Error(`Unable to authorize private file access: ${lookupError.message}`);
    }

    const isKycDocument = Boolean(idDocument.data?.id || selfie.data?.id || addressProof.data?.id);
    const isDepositProof = Boolean(depositProof.data?.user_id);
    const canReviewKyc = roles.some((role) => (staffRoles.kyc as readonly string[]).includes(role));
    const canReviewDeposits = roles.some((role) =>
      (staffRoles.deposits as readonly string[]).includes(role),
    );
    allowed =
      (isKycDocument && canReviewKyc) ||
      (isDepositProof && (canReviewDeposits || depositProof.data?.user_id === user.id));
  }

  if (!allowed) return response("Not found", 404);

  const { data: file, error: downloadError } = await supabaseAdmin.storage
    .from(bucket)
    .download(path);
  if (downloadError || !file) return response("Not found", 404);
  if (!["image/jpeg", "image/png", "application/pdf"].includes(file.type)) {
    return response("Unsupported file type", 415);
  }

  const filename =
    path
      .split("/")
      .pop()
      ?.replace(/[^a-zA-Z0-9._-]/g, "_") || "private-file";
  return new Response(file, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Content-Length": String(file.size),
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Type": file.type,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
