import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Save, Trash2, RefreshCw, Download, Loader2 } from "lucide-react";
import {
  useCryptoRates,
  useGiftcardRates,
  useUpsertCryptoRate,
  useUpsertGiftcardRate,
  useToggleRate,
  useDeleteRate,
  type CryptoRate,
  type GiftcardRate,
} from "@/lib/rates";
import { useCryptoMarket, useCryptoMargins } from "@/lib/crypto-exchange";
import { nairaFormatter } from "@/lib/market-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useHasPermission } from "@/lib/permissions";
import { CryptoMarginPanel } from "@/components/admin/CryptoMarginPanel";

export const Route = createFileRoute("/_authenticated/admin/rates")({
  component: RatesPage,
});

function downloadRateFlyer(coinList: CryptoRate[], giftList: GiftcardRate[]) {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const g = canvas.getContext("2d");
  if (!g) return;

  const bg = g.createLinearGradient(0, 0, 1280, 720);
  bg.addColorStop(0, "#FBF8F1");
  bg.addColorStop(0.55, "#F5EFE0");
  bg.addColorStop(1, "#E8D8B5");
  g.fillStyle = bg;
  g.fillRect(0, 0, 1280, 720);

  g.fillStyle = "#D9A441";
  g.beginPath();
  g.arc(72, 62, 22, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#1A120A";
  g.font = "900 22px sans-serif";
  g.fillText("Z", 64, 70);
  g.fillStyle = "#8A5A15";
  g.font = "800 32px sans-serif";
  g.fillText("Zealex", 104, 73);

  g.textAlign = "center";
  g.fillStyle = "#0F172A";
  g.font = "800 46px sans-serif";
  g.fillText("Market Updates", 640, 118);

  const now = new Date();
  const datePart = now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }).toUpperCase();
  const timePart = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase();
  g.fillStyle = "#475569";
  g.font = "700 18px sans-serif";
  g.fillText(`${datePart}, ${timePart} WAT`, 640, 154);
  g.textAlign = "left";

  const usdtRow = coinList.find((c) => c.symbol.toUpperCase() === "USDT");
  const usdtNgn = Number(usdtRow?.buy_rate || 1580);
  const usdtGhs = Math.round((usdtNgn / 104) * 100) / 100;

  const hdrGrad = g.createLinearGradient(92, 198, 512, 198);
  hdrGrad.addColorStop(0, "#B88328");
  hdrGrad.addColorStop(1, "#7A4B0F");

  g.fillStyle = "#FFFFFF";
  g.fillRect(92, 198, 420, 148);
  g.strokeStyle = "#E2D6BA";
  g.lineWidth = 1.5;
  g.strokeRect(92, 198, 420, 148);
  g.fillStyle = hdrGrad;
  g.fillRect(92, 198, 420, 44);
  g.fillStyle = "#FFFFFF";
  g.font = "700 19px sans-serif";
  g.textAlign = "center";
  g.fillText("USDT Rates", 302, 227);
  g.textAlign = "left";

  g.fillStyle = "#008751";
  g.fillRect(142, 260, 10, 18);
  g.fillStyle = "#FFFFFF";
  g.fillRect(152, 260, 10, 18);
  g.fillStyle = "#008751";
  g.fillRect(162, 260, 10, 18);
  g.fillStyle = "#0F172A";
  g.font = "700 20px sans-serif";
  g.fillText("NGN:", 198, 276);
  g.fillText(nairaFormatter.format(usdtNgn), 305, 276);

  g.fillStyle = "#CE1126";
  g.fillRect(142, 310, 30, 6);
  g.fillStyle = "#FCD116";
  g.fillRect(142, 316, 30, 6);
  g.fillStyle = "#006B3F";
  g.fillRect(142, 322, 30, 6);
  g.fillStyle = "#0F172A";
  g.fillText("GHS:", 198, 326);
  g.fillText(`GH₵ ${usdtGhs.toFixed(2)}`, 305, 326);

  const activeCards = giftList.filter((item) => item.is_active).slice(0, 2);
  if (activeCards.length > 0) {
    g.fillStyle = "#FFFFFF";
    g.fillRect(92, 368, 420, 148);
    g.strokeStyle = "#E2D6BA";
    g.strokeRect(92, 368, 420, 148);
    g.fillStyle = hdrGrad;
    g.fillRect(92, 368, 420, 44);
    g.fillStyle = "#FFFFFF";
    g.textAlign = "center";
    g.fillText("Top Gift Cards ($100+)", 302, 397);
    g.textAlign = "left";
    activeCards.forEach((gc, idx) => {
      const y = 444 + idx * 50;
      g.fillStyle = "#0F172A";
      g.font = "700 18px sans-serif";
      g.fillText(gc.brand.slice(0, 14), 124, y);
      g.fillStyle = "#8A5A15";
      g.fillText(`${nairaFormatter.format(Number(gc.buy_rate || 0))}/$`, 315, y);
    });
  }

  const coins = coinList.filter((c) => c.is_active && c.symbol.toUpperCase() !== "USDT").slice(0, 5);
  const tableH = 44 + Math.max(coins.length, 1) * 54;
  g.fillStyle = "#FFFFFF";
  g.fillRect(558, 198, 630, tableH);
  g.strokeStyle = "#E2D6BA";
  g.strokeRect(558, 198, 630, tableH);
  g.fillStyle = hdrGrad;
  g.fillRect(558, 198, 630, 44);
  g.fillStyle = "#FFFFFF";
  g.font = "700 19px sans-serif";
  g.textAlign = "center";
  g.fillText("Crypto Rates (NGN)", 873, 227);
  g.textAlign = "left";

  coins.forEach((c, idx) => {
    const rowTop = 242 + idx * 54;
    g.fillStyle = "#D9A441";
    g.beginPath();
    g.arc(614, rowTop + 27, 15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1A120A";
    g.font = "800 14px sans-serif";
    g.textAlign = "center";
    g.fillText(c.symbol.slice(0, 3), 614, rowTop + 32);
    g.textAlign = "left";

    g.fillStyle = "#0F172A";
    g.font = "700 20px sans-serif";
    g.fillText(`${c.symbol}:`, 654, rowTop + 34);
    g.fillText(nairaFormatter.format(Number(c.buy_rate || 0)), 775, rowTop + 34);

    const chg = Number(c.change_24h || 0);
    const up = chg >= 0;
    g.fillStyle = up ? "#16A34A" : "#DC2626";
    g.font = "700 18px sans-serif";
    g.fillText(`${up ? "▲" : "▼"} ${Math.abs(chg).toFixed(2)}%`, 1035, rowTop + 34);
  });

  g.fillStyle = "rgba(255, 255, 255, 0.9)";
  g.fillRect(210, 588, 860, 74);
  g.strokeStyle = "#D9A441";
  g.strokeRect(210, 588, 860, 74);
  g.textAlign = "center";
  g.fillStyle = "#1E293B";
  g.font = "600 16px sans-serif";
  g.fillText("Trade USDT, Bitcoin, Gift Cards & Digital Services with instant Naira payouts on zealexexchange.com", 640, 620);
  g.fillStyle = "#7A4B0F";
  g.font = "700 14px sans-serif";
  g.fillText("Owned & operated by Jinfson Enterprises (RC 8786365)", 640, 646);
  g.textAlign = "left";

  const link = document.createElement("a");
  link.download = `zealex-market-updates-${now.toISOString().slice(0, 10)}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
function RatesPage() {
  const { allowed } = useHasPermission("manage_rates");
  const { data: cryptoRates = [] } = useCryptoRates();
  const { data: giftCardRates = [] } = useGiftcardRates();
  const upsertCrypto = useUpsertCryptoRate();
  const upsertGift = useUpsertGiftcardRate();
  const market = useCryptoMarket();
  const { margins } = useCryptoMargins();
  const [syncing, setSyncing] = useState(false);
  const [giftCardMargin, setGiftCardMargin] = useState("5");

  if (!allowed) return <NoAccess />;

  async function syncAllLiveRates() {
    setSyncing(true);
    try {
      const fresh = await market.refetch();
      const prices = fresh.data?.prices ?? market.data?.prices ?? [];
      for (const row of cryptoRates) {
        const live = prices.find((p) => p.symbol.toUpperCase() === row.symbol.toUpperCase());
        if (live && live.ngn > 0) {
          const marginPct = Number(margins[row.symbol.toUpperCase()] ?? 3);
          const buyRate = Math.round(live.ngn * (1 - marginPct / 100));
          const sellRate = Math.round(live.ngn * (1 + marginPct / 100));
          await upsertCrypto.mutateAsync({
            ...row,
            buy_rate: buyRate,
            sell_rate: sellRate,
            change_24h: Number((live.change24h ?? 0).toFixed(2)),
          });
        }
      }

      const usdtNairaRate = prices.find((p) => p.symbol === "USDT")?.ngn || 1615;
      const marginPercent = Math.max(0, Math.min(40, Number(giftCardMargin) || 0));
      for (const card of giftCardRates) {
        if (Number(card.buy_rate) > 0) {
          const baseRatio = Number(card.buy_rate) / 1615;
          const syncedBuyRate = Math.round(usdtNairaRate * baseRatio * (1 - marginPercent / 100));
          const syncedSellRate = Math.round(usdtNairaRate * baseRatio * (1 + marginPercent / 100));
          if (syncedBuyRate > 0) {
            await upsertGift.mutateAsync({ ...card, buy_rate: syncedBuyRate, sell_rate: syncedSellRate });
          }
        }
      }
      toast.success("All Crypto & Gift Card rates synced to live market prices!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sync live rates");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Rate Management</h1>
          <p className="text-sm text-muted-foreground">Live market prices + your profit margins. Updates take effect immediately.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs">
            <span className="font-semibold text-muted-foreground">Gift Card Margin %:</span>
            <Input type="number" min="0" max="40" step="0.5" className="h-7 w-16 text-xs font-bold" value={giftCardMargin} onChange={(e) => setGiftCardMargin(e.target.value)} />
          </div>
          <Button variant="outline" onClick={syncAllLiveRates} disabled={syncing}>
            {syncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Sync Live Rates
          </Button>
          <Button variant="gold" onClick={() => { downloadRateFlyer(cryptoRates, giftCardRates); toast.success("Rate flyer downloaded!"); }}>
            <Download className="mr-2 h-4 w-4" /> Download Rate Flyer
          </Button>
        </div>
      </div>

      <Tabs defaultValue="crypto">
        <TabsList>
          <TabsTrigger value="crypto">Crypto</TabsTrigger>
          <TabsTrigger value="giftcard">Gift Cards</TabsTrigger>
          <TabsTrigger value="margins">Crypto Margins &amp; Wallets</TabsTrigger>
        </TabsList>
        <TabsContent value="crypto" className="mt-4"><CryptoRatesTable /></TabsContent>
        <TabsContent value="giftcard" className="mt-4"><GiftcardRatesTable /></TabsContent>
        <TabsContent value="margins" className="mt-4"><CryptoMarginPanel /></TabsContent>
      </Tabs>
    </div>
  );
}

function NoAccess() {
  return <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">You don't have permission to access this section.</div>;
}
function CryptoRatesTable() {
  const { data, isLoading } = useCryptoRates();
  const market = useCryptoMarket();
  const upsert = useUpsertCryptoRate();
  const toggle = useToggleRate("crypto");
  const del = useDeleteRate("crypto");
  const [draft, setDraft] = useState<Partial<CryptoRate>>({});

  async function saveNew() {
    if (!draft.symbol || !draft.name) return toast.error("Symbol & name required");
    try {
      await upsert.mutateAsync({
        symbol: draft.symbol.toUpperCase(),
        name: draft.name,
        network: draft.network ?? "",
        buy_rate: Number(draft.buy_rate ?? 0),
        sell_rate: Number(draft.sell_rate ?? 0),
        change_24h: Number(draft.change_24h ?? 0),
        is_active: true,
      });
      setDraft({});
      toast.success("Rate added");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Add new</p>
        <div className="grid gap-2 md:grid-cols-6">
          <Input placeholder="Symbol" value={draft.symbol ?? ""} onChange={(e) => setDraft({ ...draft, symbol: e.target.value })} />
          <Input placeholder="Name" value={draft.name ?? ""} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <Input placeholder="Network" value={draft.network ?? ""} onChange={(e) => setDraft({ ...draft, network: e.target.value })} />
          <Input type="number" placeholder="Buy NGN" value={draft.buy_rate ?? ""} onChange={(e) => setDraft({ ...draft, buy_rate: Number(e.target.value) })} />
          <Input type="number" placeholder="Sell NGN" value={draft.sell_rate ?? ""} onChange={(e) => setDraft({ ...draft, sell_rate: Number(e.target.value) })} />
          <Button variant="gold" onClick={saveNew} disabled={upsert.isPending}>
            <Plus className="mr-1 h-4 w-4" /> Add
          </Button>
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-secondary/40 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-3">Symbol</th>
                <th className="px-3 py-3">Live Market</th>
                <th className="px-3 py-3">Margin %</th>
                <th className="px-3 py-3">Buy NGN</th>
                <th className="px-3 py-3">Sell NGN</th>
                <th className="px-3 py-3">Active</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">Loading...</td>
                </tr>
              )}
              {(data ?? []).map((r) => {
                const live = market.data?.prices?.find((item) => item.symbol.toUpperCase() === r.symbol.toUpperCase())?.ngn ?? 0;
                return (
                  <CryptoRow
                    key={r.id}
                    row={r}
                    liveMarket={live}
                    onSave={(patch) => upsert.mutateAsync({ ...r, ...patch })}
                    onToggle={(v) => toggle.mutate({ id: r.id, is_active: v })}
                    onDelete={() => del.mutate(r.id)}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
function CryptoRow({ row, liveMarket, onSave, onToggle, onDelete }: { row: CryptoRate; liveMarket: number; onSave: (patch: Partial<CryptoRate>) => Promise<unknown>; onToggle: (v: boolean) => void; onDelete: () => void; }) {
  const [buy, setBuy] = useState(row.buy_rate);
  const [sell, setSell] = useState(row.sell_rate);
  const [marginInput, setMarginInput] = useState("3");
  const dirty = buy !== row.buy_rate || sell !== row.sell_rate;

  function applyMargin(valueText: string) {
    setMarginInput(valueText);
    const rateMargin = Number(valueText);
    if (liveMarket > 0 && Number.isFinite(rateMargin) && rateMargin >= 0 && rateMargin <= 50) {
      setBuy(Math.round(liveMarket * (1 - rateMargin / 100)));
      setSell(Math.round(liveMarket * (1 + rateMargin / 100)));
    }
  }

  return (
    <tr className="hover:bg-secondary/30">
      <td className="px-3 py-2 font-bold">{row.symbol}<span className="block text-[11px] font-normal text-muted-foreground">{row.name}</span></td>
      <td className="px-3 py-2 font-semibold text-gold">{liveMarket > 0 ? nairaFormatter.format(liveMarket) : "—"}</td>
      <td className="px-3 py-2"><Input type="number" step="0.5" className="h-8 w-20" value={marginInput} onChange={(e) => applyMargin(e.target.value)} /></td>
      <td className="px-3 py-2"><Input type="number" className="h-8 w-28" value={buy} onChange={(e) => setBuy(Number(e.target.value))} /></td>
      <td className="px-3 py-2"><Input type="number" className="h-8 w-28" value={sell} onChange={(e) => setSell(Number(e.target.value))} /></td>
      <td className="px-3 py-2"><Switch checked={row.is_active} onCheckedChange={onToggle} /></td>
      <td className="px-3 py-2 text-right">
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="gold" disabled={!dirty} onClick={async () => { await onSave({ buy_rate: buy, sell_rate: sell }); toast.success("Saved"); }}><Save className="h-3.5 w-3.5" /></Button>
          <Button size="sm" variant="outline" onClick={() => { if (confirm(`Delete ${row.symbol}?`)) onDelete(); }}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      </td>
    </tr>
  );
}

function GiftcardRatesTable() {
  const { data, isLoading } = useGiftcardRates();
  const market = useCryptoMarket();
  const upsert = useUpsertGiftcardRate();
  const toggle = useToggleRate("giftcard");
  const del = useDeleteRate("giftcard");
  const [draft, setDraft] = useState<Partial<GiftcardRate>>({});
  const usdNgnBase = market.data?.prices?.find((item) => item.symbol === "USDT")?.ngn || 1615;

  async function saveNew() {
    if (!draft.brand) return toast.error("Brand required");
    try {
      await upsert.mutateAsync({
        brand: draft.brand,
        category: draft.category ?? "Retail",
        currency: draft.currency ?? "USD",
        card_type: draft.card_type ?? "Physical",
        buy_rate: Number(draft.buy_rate ?? 0),
        sell_rate: Number(draft.sell_rate ?? 0),
        is_active: true,
      });
      setDraft({});
      toast.success("Added");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Add new</p>
        <div className="grid gap-2 md:grid-cols-7">
          <Input placeholder="Brand" value={draft.brand ?? ""} onChange={(e) => setDraft({ ...draft, brand: e.target.value })} />
          <Input placeholder="Category" value={draft.category ?? ""} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
          <Input placeholder="Currency" value={draft.currency ?? ""} onChange={(e) => setDraft({ ...draft, currency: e.target.value })} />
          <Input placeholder="Type" value={draft.card_type ?? ""} onChange={(e) => setDraft({ ...draft, card_type: e.target.value })} />
          <Input type="number" placeholder="Buy NGN" value={draft.buy_rate ?? ""} onChange={(e) => setDraft({ ...draft, buy_rate: Number(e.target.value) })} />
          <Input type="number" placeholder="Sell NGN" value={draft.sell_rate ?? ""} onChange={(e) => setDraft({ ...draft, sell_rate: Number(e.target.value) })} />
          <Button variant="gold" onClick={saveNew} disabled={upsert.isPending}>
            <Plus className="mr-1 h-4 w-4" /> Add
          </Button>
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-secondary/40 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-3">Brand</th>
                <th className="px-3 py-3">Live FX Base</th>
                <th className="px-3 py-3">Margin %</th>
                <th className="px-3 py-3">Buy NGN</th>
                <th className="px-3 py-3">Sell NGN</th>
                <th className="px-3 py-3">Active</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">Loading...</td>
                </tr>
              )}
              {(data ?? []).map((r) => (
                <GiftRow
                  key={r.id}
                  row={r}
                  usdNgnBase={usdNgnBase}
                  onSave={(patch) => upsert.mutateAsync({ ...r, ...patch })}
                  onToggle={(v) => toggle.mutate({ id: r.id, is_active: v })}
                  onDelete={() => del.mutate(r.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
function GiftRow({ row, usdNgnBase, onSave, onToggle, onDelete }: { row: GiftcardRate; usdNgnBase: number; onSave: (patch: Partial<GiftcardRate>) => Promise<unknown>; onToggle: (v: boolean) => void; onDelete: () => void; }) {
  const [buy, setBuy] = useState(row.buy_rate);
  const [sell, setSell] = useState(row.sell_rate);
  const [marginInput, setMarginInput] = useState("5");
  const dirty = buy !== row.buy_rate || sell !== row.sell_rate;

  function applyMargin(valueText: string) {
    setMarginInput(valueText);
    const rateMargin = Number(valueText);
    if (usdNgnBase > 0 && Number.isFinite(rateMargin) && rateMargin >= 0 && rateMargin <= 50) {
      setBuy(Math.round(usdNgnBase * (1 - rateMargin / 100)));
      setSell(Math.round(usdNgnBase * (1 + rateMargin / 100)));
    }
  }

  return (
    <tr className="hover:bg-secondary/30">
      <td className="px-3 py-2 font-bold">{row.brand}<span className="block text-[11px] font-normal text-muted-foreground">{row.currency} · {row.card_type}</span></td>
      <td className="px-3 py-2 font-semibold text-gold">{nairaFormatter.format(usdNgnBase)}/$</td>
      <td className="px-3 py-2"><Input type="number" step="0.5" className="h-8 w-20" value={marginInput} onChange={(e) => applyMargin(e.target.value)} /></td>
      <td className="px-3 py-2"><Input type="number" className="h-8 w-24" value={buy} onChange={(e) => setBuy(Number(e.target.value))} /></td>
      <td className="px-3 py-2"><Input type="number" className="h-8 w-24" value={sell} onChange={(e) => setSell(Number(e.target.value))} /></td>
      <td className="px-3 py-2"><Switch checked={row.is_active} onCheckedChange={onToggle} /></td>
      <td className="px-3 py-2 text-right">
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="gold" disabled={!dirty} onClick={async () => { await onSave({ buy_rate: buy, sell_rate: sell }); toast.success("Saved"); }}><Save className="h-3.5 w-3.5" /></Button>
          <Button size="sm" variant="outline" onClick={() => { if (confirm(`Delete ${row.brand}?`)) onDelete(); }}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      </td>
    </tr>
  );
}