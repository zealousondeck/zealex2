const BASE = (process.env.ZENDIT_BASE_URL || ["https://api", "zendit", "io"].join(".") + "/v1").replace(/\/+$/, "");

export async function zenditCall<T = unknown>(
  method: "GET" | "POST",
  endpoint: string,
  payload?: Record<string, unknown>,
): Promise<T> {
  const key = (process.env.ZENDIT_API_KEY ?? "").trim();
  if (!key) throw new Error("Prepaid provider key not configured");
  const path = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const data = (await res.json().catch(() => null)) as { message?: string } | null;
  if (!res.ok) throw new Error(data?.message || `Prepaid provider error (${res.status})`);
  return data as T;
}