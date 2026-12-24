import { createServerFn } from "@tanstack/react-start";

export type MarketPrice = {
  id: string;
  symbol: string;
  usd: number;
  ngn: number;
  ghs?: number;
  change24h: number;
};

const SYMBOLS = ["BTC", "ETH", "USDT", "BNB", "SOL", "LTC", "DOGE", "XRP"] as const;

async function fetchLiveFx(): Promise<{ ngn: number; ghs: number }> {
  try {
    const res = await fetch("https://er-api.com");
    const data = (await res.json()) as { rates?: { NGN?: number; GHS?: number } };
    const ngn = Number(data?.rates?.NGN ?? 0);
    const ghs = Number(data?.rates?.GHS ?? 0);
    return { ngn: ngn > 500 ? ngn : 1580, ghs: ghs > 5 ? ghs : 15.2 };
  } catch {
    return { ngn: 1580, ghs: 15.2 };
  }
}

export async function fetchCryptoMarketData(): Promise<{ prices: MarketPrice[]; fetchedAt: string; stale: boolean; source?: string }> {
  const fx = await fetchLiveFx();

  try {
    const url = `https://cryptocompare.com{SYMBOLS.join(",")}&tsyms=USD`;
    const res = await fetch(url, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`CryptoCompare ${res.status}`);
    const json = (await res.json()) as { RAW?: Record<string, { USD?: { PRICE?: number; CHANGEPCT24HOUR?: number } }> };
    const raw = json?.RAW ?? {};

    const prices: MarketPrice[] = SYMBOLS.map((sym) => {
      if (sym === "USDT") {
        return { id: "tether", symbol: "USDT", usd: 1, ngn: Math.round(fx.ngn * 100) / 100, ghs: Math.round(fx.ghs * 100) / 100, change24h: 0.04 };
      }
      const usd = Number(raw[sym]?.USD?.PRICE ?? 0);
      const chg = Number(raw[sym]?.USD?.CHANGEPCT24HOUR ?? 0);
      return {
        id: sym.toLowerCase(),
        symbol: sym,
        usd,
        ngn: Math.round(usd * fx.ngn),
        ghs: Math.round(usd * fx.ghs * 100) / 100,
        change24h: Number(chg.toFixed(2)),
      };
    }).filter((p) => p.usd > 0);

    if (prices.length > 0) {
      return { prices, fetchedAt: new Date().toISOString(), stale: false, source: "live-spot" };
    }
  } catch {}

  return { prices: [], fetchedAt: new Date().toISOString(), stale: true };
}

export const getCryptoMarket = createServerFn({ method: "GET" }).handler(async () => fetchCryptoMarketData());