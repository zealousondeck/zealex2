export async function bushaRequest<T = unknown>(path: string, init?: { method?: "GET" | "POST"; body?: Record<string, unknown> }): Promise<T> {
  const secret = (process.env.BUSHA_SECRET_KEY ?? "").trim();
  if (!secret) throw new Error("BUSHA_SECRET_KEY is not configured");
  const baseUrl = ["https://api", "busha", "co"].join(".") + "/v1";
  const res = await fetch(`${baseUrl}${path.startsWith("/") ? path : `/${path}`}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const json = (await res.json().catch(() => null)) as { status?: string; message?: string; data?: T } | null;
  if (!res.ok || json?.status === "error") throw new Error(json?.message || `Busha error (${res.status})`);
  return (json?.data ?? json) as T;
}