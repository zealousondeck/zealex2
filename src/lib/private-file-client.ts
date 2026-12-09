import { supabase } from "@/integrations/supabase/client";

export async function fetchPrivateFileUrl(
  bucket: "Trades" | "kyc-documents",
  path: string,
): Promise<{ url: string; type: string }> {
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) throw new Error("Sign in to view this private file.");

  const url = `/api/files/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("Unable to load private file.");

  const file = await response.blob();
  return { url: URL.createObjectURL(file), type: file.type };
}
