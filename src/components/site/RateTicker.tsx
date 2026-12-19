import { TrendingDown, TrendingUp } from "lucide-react";
import { cryptoAssets, giftCards, nairaFormatter } from "@/lib/market-data";
import { useLiveMarketRates } from "@/lib/live-rates";
import { cn } from "@/lib/utils";

export function RateTicker() {
  const { data } = useLiveMarketRates();
  const cList = data?.crypto ?? cryptoAssets;
  const gList = data?.giftCards ?? giftCards;

  const ticks = [
    ...cList.map((c) => ({ label: c.symbol, value: nairaFormatter.format(c.buyRate), change: c.change24h })),
    ...gList.slice(0, 5).map((g) => ({ label: `${g.brand} ${g.currency}`, value: `${nairaFormatter.format(g.ratePerUnit)}/$`, change: g.change24h })),
  ];
  const row = [...ticks, ...ticks];

  return (
    <div className="relative overflow-hidden border-y border-border/60 bg-ink py-3">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-ink to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-ink to-transparent" />
      <div className="flex w-max animate-marquee items-center gap-8 whitespace-nowrap">
        {row.map((t, i) => {
          const up = t.change >= 0;
          return (
            <div key={i} className="flex items-center gap-2.5 text-sm">
              <span className="font-display font-bold text-ink-foreground">{t.label}</span>
              <span className="font-semibold text-ink-foreground/70">{t.value}</span>
              <span className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-bold", up ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive")}>
                {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                {up ? "+" : ""}{t.change}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}