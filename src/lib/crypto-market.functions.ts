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

  // 1. Check if Partner API (Quidax) is enabled in Admin Settings
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: toggleRow } = await supabaseAdmin.from("app_settings").select("value").eq("key", "provider_toggles").maybeSingle();
    const toggles = (toggleRow?.value ?? {}) as Record<string, unknown>;
    if (toggles.quidax !== false && process.env.QUIDAX_SECRET_KEY) {
      const qRes = await fetch("https://quidax.com", {
        headers: { Authorization: `Bearer ${process.env.QUIDAX_SECRET_KEY}`, accept: "application/json" },
      });
      if (qRes.ok) {
        const qJson = (await qRes.json()) as { data?: Record<string, { ticker?: { last?: string; open?: string } }> };
        const tickers = qJson?.data ?? {};
        const prices: MarketPrice[] = SYMBOLS.map((sym) => {
          if (sym === "USDT") {
            const usdtNgn = Number(tickers["usdtngn"]?.ticker?.last ?? fx.ngn);
            return { id: "tether", symbol: "USDT", usd: 1, ngn: usdtNgn > 500 ? usdtNgn : fx.ngn, ghs: fx.ghs, change24h: 0.05 };
          }
          const t = tickers[`${sym.toLowerCase()}ngn`]?.ticker;
          const u = tickers[`${sym.toLowerCase()}usdt`]?.ticker;
          const usd = Number(u?.last ?? 0);
          const ngn = Number(t?.last ?? (usd > 0 ? usd * fx.ngn : 0));
          const open = Number(u?.open ?? usd);
          const chg = open > 0 && usd > 0 ? ((usd - open) / open) * 100 : 0;
          return { id: sym.toLowerCase(), symbol: sym, usd, ngn, ghs: usd * fx.ghs, change24h: Number(chg.toFixed(2)) };
        }).filter((p) => p.ngn > 0);
        if (prices.length >= 4) {
          return { prices, fetchedAt: new Date().toISOString(), stale: false, source: "quidax" };
        }
      }
    }
  } catch {}

  // 2. Primary Real-Time Global Market Feed (Binance 24h Ticker + Live USD/NGN & USD/GHS FX)
  try {
    const pairs = JSON.stringify(["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "LTCUSDT", "DOGEUSDT", "XRPUSDT"]);
    const res = await fetch(`https://binance.com{encodeURIComponent(pairs)}`);
    if (!res.ok) throw new Error(`Binance ${res.status}`);
    const list = (await res.json()) as Array<{ symbol: string; lastPrice: string; priceChangePercent: string }>;
    const map = new Map(list.map((item) => [item.symbol.replace("USDT", ""), item]));

    const prices: MarketPrice[] = SYMBOLS.map((sym) => {
      if (sym === "USDT") {
        return { id: "tether", symbol: "USDT", usd: 1, ngn: Math.round(fx.ngn * 100) / 100, ghs: Math.round(fx.ghs * 100) / 100, change24h: 0.04 };
      }
      const row = map.get(sym);
      const usd = Number(row?.lastPrice ?? 0);
      const chg = Number(row?.priceChangePercent ?? 0);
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
      return { prices, fetchedAt: new Date().toISOString(), stale: false, source: "live-market" };
    }
  } catch {}

  return { prices: [], fetchedAt: new Date().toISOString(), stale: true };
}

export const getCryptoMarket = createServerFn({ method: "GET" }).handler(
  async () => fetchCryptoMarketData(),
);