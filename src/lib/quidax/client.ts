const QUIDAX_BASE_URL = (process.env.QUIDAX_BASE_URL || "https://quidax.io").replace(/\/+$/, "");

const NETWORK_MAP: Record<string, string> = {
  TRC20: "trc20",
  ERC20: "erc20",
  BEP20: "bep20",
  Bitcoin: "btc",
  Solana: "sol",
};

export async function quidaxRequest<T>(path: string, init: { method?: "GET" | "POST"; body?: Record<string, unknown> } = {}): Promise<T> {
  const secret = (process.env.QUIDAX_SECRET_KEY ?? "").trim();
  if (!secret) throw new Error("QUIDAX_SECRET_KEY is not configured on the server.");

  const res = await fetch(`${QUIDAX_BASE_URL}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });

  const json = (await res.json().catch(() => null)) as { status?: string; message?: string; data?: T } | null;
  if (!res.ok || json?.status === "error") {
    console.error("[Provider] Crypto address request failed", { status: res.status, message: json?.message }); throw new Error("Unable to generate a deposit address right now. Please try again shortly.");
  }
  return (json?.data ?? json) as T;
}

export async function createQuidaxDepositAddress(asset: string, network?: string): Promise<{ address: string; id: string }> {
  const currency = asset.trim().toLowerCase();
  const net = network ? NETWORK_MAP[network] ?? network.toLowerCase() : undefined;
  const query = net ? `?network=${encodeURIComponent(net)}` : "";

  // 1. Check existing payment address first
  const existing = await quidaxRequest<{ id?: string; address?: string } | Array<{ id?: string; address?: string }>>(
    `/users/me/wallets/${encodeURIComponent(currency)}/addresses${query}`,
    { method: "GET" },
  ).catch(() => null);

  const list = Array.isArray(existing) ? existing : existing ? [existing] : [];
  const found = list.find((item) => Boolean(item?.address));
  if (found?.address) {
    return { address: found.address, id: String(found.id ?? `qdx-${currency}-${net ?? "default"}`) };
  }

  // 2. Create a new payment address on Quidax
  const created = await quidaxRequest<{ id?: string; address?: string }>(
    `/users/me/wallets/${encodeURIComponent(currency)}/addresses${query}`,
    { method: "POST", body: net ? { network: net } : {} },
  );

  let address = String(created?.address ?? "");
  const addrId = String(created?.id ?? "");

  // Quidax generates some addresses asynchronously; poll once if address is still provisioning
  if (!address && addrId) {
    await new Promise((r) => setTimeout(r, 1500));
    const fetched = await quidaxRequest<{ address?: string }>(
      `/users/me/wallets/${encodeURIComponent(currency)}/addresses/${encodeURIComponent(addrId)}`,
      { method: "GET" },
    ).catch(() => null);
    address = String(fetched?.address ?? "");
  }

  if (!address) {
    throw new Error("Quidax is provisioning your deposit address. Please click Generate again in a few seconds.");
  }

  return { address, id: addrId || `qdx-${currency}-${Date.now()}` };
}