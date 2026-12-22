export async function blockradarRequest<T = unknown>(path: string, init?: { method?: "GET" | "POST"; body?: Record<string, unknown> }): Promise<T> {
  const apiKey = (process.env.BLOCKRADAR_API_KEY ?? "").trim();
  if (!apiKey) throw new Error("BLOCKRADAR_API_KEY is not configured");
  const baseUrl = ["https://api", "blockradar", "co"].join(".") + "/v1";
  const res = await fetch(`${baseUrl}${path.startsWith("/") ? path : `/${path}`}`, {
    method: init?.method ?? "GET",
    headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const json = (await res.json().catch(() => null)) as { statusCode?: number; message?: string; data?: T } | null;
  if (!res.ok) throw new Error(json?.message || `Blockradar error (${res.status})`);
  return (json?.data ?? json) as T;
}

export async function createBlockradarAddress(params: { walletId?: string; label: string; metadata?: Record<string, unknown> }) {
  const walletId = (params.walletId || process.env.BLOCKRADAR_WALLET_ID || "").trim();
  if (!walletId) throw new Error("BLOCKRADAR_WALLET_ID is missing");
  return blockradarRequest<{ id: string; address: string; blockchain?: { name?: string } }>(`/wallets/${encodeURIComponent(walletId)}/addresses`, {
    method: "POST",
    body: { label: params.label, disableAutoSweep: false, enableGaslessWithdraw: true, metadata: params.metadata ?? {} },
  });
}