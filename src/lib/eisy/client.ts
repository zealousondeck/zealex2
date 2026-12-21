import crypto from "node:crypto";
import { ProxyAgent, fetch as undiciFetch } from "undici";

let tokenCache: { token: string; exp: number } | null = null;
let cachedProxyUrl = "";
let cachedDispatcher: ProxyAgent | undefined;

function getFetch(): typeof fetch {
  const proxyUrl = (process.env.EISY_PROXY_URL || process.env.QUOTAGUARDSTATIC_URL || process.env.FIXIE_URL || "").trim();
  if (!proxyUrl) return fetch;
  if (!cachedDispatcher || cachedProxyUrl !== proxyUrl) {
    cachedProxyUrl = proxyUrl;
    cachedDispatcher = new ProxyAgent(proxyUrl);
  }
  return ((input: RequestInfo | URL, init?: RequestInit) =>
    undiciFetch(input as never, { ...(init as never), dispatcher: cachedDispatcher })) as unknown as typeof fetch;
}

function cfg() {
  const url = (process.env.EISY_API_URL ?? "").trim().replace(/\/+$/, "");
  const id = (process.env.EISY_CLIENT_ID ?? "").trim();
  const sec = (process.env.EISY_CLIENT_SECRET ?? "").trim();
  const ukey = (process.env.EISY_UNIQUE_KEY ?? "").trim();
  if (!url || !id || !sec || !ukey) throw new Error("Partner API credentials missing");
  const u = new URL(url);
  return { url, origin: u.origin, base: u.pathname, id, sec, ukey };
}

export function signEisy(m: string, path: string, ref: string, id: string, sec: string, ukey: string) {
  const raw = [m.toUpperCase(), encodeURIComponent(path), ref, id, sec, ukey].join("&");
  const hex = crypto.createHash("sha1").update(raw, "utf8").digest("hex");
  return Buffer.from(hex, "utf8").toString("base64");
}

async function fetchToken() {
  if (tokenCache && Date.now() < tokenCache.exp) return tokenCache.token;
  const c = cfg();
  const auth = Buffer.from(`${c.id}:${c.sec}`).toString("base64");
  const fx = getFetch();
  const r = await fx(`${c.url}/api/v1/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
    body: JSON.stringify({ grant_type: "client_credentials" }),
  });
  const d = (await r.json().catch(() => null)) as { status?: boolean; access_token?: string; expires_in?: number; message?: string } | null;
  if (!r.ok || !d?.status || !d.access_token) throw new Error(d?.message || "Partner auth failed");
  tokenCache = { token: d.access_token, exp: Date.now() + Math.max(60, (d.expires_in ?? 3600) - 120) * 1000 };
  return d.access_token;
}

export async function eisyCall<T = unknown>(method: "GET" | "POST", path: string, body?: Record<string, unknown>): Promise<T> {
  const c = cfg();
  const tok = await fetchToken();
  const full = `${c.base}${path.startsWith("/") ? path : `/${path}`}`;
  const ref = crypto.randomUUID();
  const sig = signEisy(method, full, ref, c.id, c.sec, c.ukey);
  const fx = getFetch();
  const r = await fx(`${c.origin}${full}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}`, Reference: ref, UniqueKey: c.ukey, Signature: sig },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = (await r.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null;
  if (!r.ok || d?.status === false) throw new Error(d?.message || `Partner error (${r.status})`);
  return (d?.data ?? d) as T;
}