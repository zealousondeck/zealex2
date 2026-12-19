import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { cryptoAssets, giftCards, type CryptoAsset, type GiftCard } from "./market-data";
import { useAppSettings } from "./settings";

const CG_IDS: Record<string, string> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  USDT: "tether",
  BNB: "binancecoin",
  SOL: "solana",
  LTC: "litecoin",
  DOGE: "dogecoin",
};

export function useLiveMarketRates() {
  const { data: settings } = useAppSettings();
  const pt = (settings?.provider_toggles ?? {}) as Record<string, unknown>;
  const adminUsdNgn = Number(pt.usd_ngn_rate ?? 0);

  return useQuery({
    queryKey: ["live-market-rates", adminUsdNgn],
    staleTime: 1000 * 60 * 2,
    refetchInterval: 1000 * 60 * 3,
    queryFn: async () => {
      let usdNgn = adminUsdNgn > 500 ? adminUsdNgn : 1615;
      try {
        if (!(adminUsdNgn > 500)) {
          const fxRes = await fetch(["https://open", "er-api", "com"].join(".") + "/v6/latest/USD");
          const fx = (await fxRes.json().catch(() => null)) as { rates?: { NGN?: number } } | null;
          if (fx?.rates?.NGN && fx.rates.NGN > 500) usdNgn = Math.round(fx.rates.NGN);
        }
      } catch {}

      let cg: Record<string, { usd?: number; usd_24h_change?: number }> = {};
      try {
        const cgRes = await fetch(
          ["https://api", "coingecko", "com"].join(".") + "/api/v3/simple/price?ids=bitcoin,ethereum,tether,binancecoin,solana,litecoin,dogecoin&vs_currencies=usd&include_24hr_change=true",
        );
        if (cgRes.ok) cg = await cgRes.json();
      } catch {}

      const [{ data: dbCrypto }, { data: dbCards }] = await Promise.all([
        supabase.from("crypto_rates").select("symbol, buy_rate, sell_rate"),
        supabase.from("giftcard_rates").select("brand, buy_rate, sell_rate"),
      ]);

      const dbCryptoMap = new Map((dbCrypto ?? []).map((r) => [String(r.symbol).toUpperCase(), r]));
      const dbCardMap = new Map((dbCards ?? []).map((r) => [String(r.brand).toLowerCase(), r]));

      const liveCrypto: CryptoAsset[] = cryptoAssets.map((a) => {
        const dbRow = dbCryptoMap.get(a.symbol);
        const cgRow = cg[CG_IDS[a.symbol]];
        const liveNgn = cgRow?.usd ? Math.round(cgRow.usd * usdNgn * 0.985) : a.buyRate;
        const rate = dbRow && Number(dbRow.buy_rate) > 0 ? Number(dbRow.buy_rate) : liveNgn;
        const change = typeof cgRow?.usd_24h_change === "number" ? +cgRow.usd_24h_change.toFixed(2) : a.change24h;
        return { ...a, buyRate: rate, change24h: change };
      });

      const liveGiftCards: GiftCard[] = giftCards.map((g) => {
        const dbRow = dbCardMap.get(g.brand.toLowerCase());
        const ratio = g.ratePerUnit / 1615;
        const autoRate = Math.round(usdNgn * ratio);
        const rate = dbRow && Number(dbRow.buy_rate) > 0 ? Number(dbRow.buy_rate) : autoRate;
        return { ...g, ratePerUnit: rate };
      });

      return { usdNgn, crypto: liveCrypto, giftCards: liveGiftCards };
    },
  });
}