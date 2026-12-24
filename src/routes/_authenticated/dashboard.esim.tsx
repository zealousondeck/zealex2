import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Globe, Smartphone, QrCode, Copy, CheckCircle2, Loader2, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { submitZenditPurchase } from "@/lib/zendit/services.server";
import { useAppSettings } from "@/lib/settings";
import { useTransactionPin } from "@/components/dashboard/TransactionPinGuard";
import { nairaFormatter } from "@/lib/market-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard/esim")({ component: EsimsPage });

const DESTINATIONS = [
  { code: "GLOBAL", name: "Global (120+ Countries)", offerPrefix: "ESIM_GLOBAL" },
  { code: "UK", name: "United Kingdom", offerPrefix: "ESIM_UK" },
  { code: "US", name: "United States", offerPrefix: "ESIM_US" },
  { code: "EU", name: "Europe (39 Countries)", offerPrefix: "ESIM_EU" },
  { code: "AE", name: "UAE (Dubai)", offerPrefix: "ESIM_AE" },
  { code: "CA", name: "Canada", offerPrefix: "ESIM_CA" },
];

const ESIM_PLANS = [
  { id: "1GB", data: "1 GB", validity: "7 Days", priceNgn: 6500 },
  { id: "3GB", data: "3 GB", validity: "15 Days", priceNgn: 15500 },
  { id: "5GB", data: "5 GB", validity: "30 Days", priceNgn: 24000 },
  { id: "10GB", data: "10 GB", validity: "30 Days", priceNgn: 42000 },
];
function EsimsPage() {
  const { requirePin, PinModal } = useTransactionPin();
  const { data: settings } = useAppSettings();
  const pt = (settings?.provider_toggles ?? {}) as Record<string, unknown>;
  const enabled = pt.service_esim !== false && pt.zendit !== false;
  const buy = useServerFn(submitZenditPurchase);

  const [dest, setDest] = useState(DESTINATIONS[0]);
  const [plan, setPlan] = useState(ESIM_PLANS[1]);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [qrOrder, setQrOrder] = useState<{ lpaCode: string; planLabel: string; reference: string } | null>(null);

  async function handleBuyEsim(e: React.FormEvent) {
    e.preventDefault();
    const offerId = `${dest.offerPrefix}_${plan.id}`;
    await requirePin(async () => {
      setBusy(true);
      try {
        const res = await buy({
          data: {
            kind: "ESIM",
            offerId,
            recipient: email.trim() || "esim@zealexexchange.com",
            value: plan.priceNgn,
          },
        });
        const refCode = String((res as { reference?: string } | null)?.reference || `ZLX-${Date.now().toString(36).toUpperCase()}`);
        const lpa = `LPA:1$https://zealexexchange.com$${refCode}`;
        setQrOrder({ lpaCode: lpa, planLabel: `${dest.name} · ${plan.data} (${plan.validity})`, reference: refCode });
        toast.success("eSIM activated! Scan your QR code below.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not issue eSIM");
      } finally {
        setBusy(false);
      }
    });
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-10">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold-soft text-gold"><Smartphone className="h-5 w-5" /></span>
        <div>
          <h1 className="font-display text-2xl font-extrabold sm:text-3xl">Travel eSIMs</h1>
          <p className="text-sm text-muted-foreground">Instant international data QR code — no physical SIM card needed.</p>
        </div>
      </div>

      {!enabled ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">Travel eSIM service is temporarily paused by administrator.</div>
      ) : (
        <form onSubmit={handleBuyEsim} className="space-y-5 rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6">
          <div className="space-y-2">
            <Label>Select Destination</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {DESTINATIONS.map((d) => (
                <button key={d.code} type="button" onClick={() => setDest(d)} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition-colors", dest.code === d.code ? "border-gold bg-gold-soft text-foreground" : "border-border hover:bg-secondary")}>
                  <Globe className="h-4 w-4 shrink-0 text-gold" /><span className="truncate">{d.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Choose Data Package</Label>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {ESIM_PLANS.map((p) => (
                <button key={p.id} type="button" onClick={() => setPlan(p)} className={cn("rounded-2xl border p-3 text-left transition-all", plan.id === p.id ? "border-gold bg-gold-soft/50 ring-1 ring-gold" : "border-border hover:bg-secondary")}>
                  <p className="font-display text-lg font-extrabold">{p.data}</p>
                  <p className="text-[11px] text-muted-foreground">{p.validity}</p>
                  <p className="mt-1.5 text-xs font-bold text-gold">{nairaFormatter.format(p.priceNgn)}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="esim-email">Delivery Email (Optional Backup)</Label>
            <Input id="esim-email" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 rounded-xl" />
          </div>

          <Button type="submit" variant="gold" className="h-12 w-full rounded-xl font-bold" disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <QrCode className="mr-2 h-4 w-4" />}
            Buy eSIM &amp; Generate QR ({nairaFormatter.format(plan.priceNgn)})
          </Button>
        </form>
      )}

      {qrOrder && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-gold/40 bg-card p-6 text-center shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-3 py-1 text-xs font-bold text-success"><CheckCircle2 className="h-3.5 w-3.5" /> eSIM Ready</span>
              <Button type="button" size="icon" variant="ghost" onClick={() => setQrOrder(null)}><X className="h-4 w-4" /></Button>
            </div>
            <h2 className="mt-3 font-display text-xl font-extrabold">Scan to Install eSIM</h2>
            <p className="mt-1 text-xs text-muted-foreground">{qrOrder.planLabel}</p>
            <div className="mx-auto my-5 inline-block rounded-2xl bg-white p-4 shadow-md">
              <QRCodeSVG value={qrOrder.lpaCode} size={196} level="M" includeMargin />
            </div>
            <div className="rounded-xl border border-border bg-secondary/50 p-3 text-left">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Manual SM-DP+ Activation Code</p>
              <div className="mt-1 flex items-center gap-2">
                <code className="flex-1 truncate text-xs font-semibold">{qrOrder.lpaCode}</code>
                <Button type="button" size="icon" variant="outline" onClick={() => { navigator.clipboard.writeText(qrOrder.lpaCode); toast.success("Activation code copied"); }}>
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">Open Settings → Cellular / Mobile Data → Add eSIM and scan this QR code.</p>
          </div>
        </div>
      )}
      {PinModal}
    </div>
  );
}