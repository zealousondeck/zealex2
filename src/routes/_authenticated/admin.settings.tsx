import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { useAppSettings, useUpdateSetting } from "@/lib/settings";
import { DEFAULT_COUNTRY_SERVICES, PAYSTACK_COUNTRIES, type PaystackCountryCode } from "@/lib/geo-wallets";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  component: SettingsPage,
});

const FIELDS: { key: string; label: string; type: "text" | "number" | "email" | "phone" }[] = [
  { key: "exchange_name", label: "Exchange name", type: "text" },
  { key: "support_email", label: "Support email", type: "email" },
  { key: "support_phone", label: "Support phone", type: "phone" },
  { key: "referral_percentage", label: "Referral commission (%)", type: "number" },
  { key: "min_withdrawal", label: "Minimum withdrawal (NGN)", type: "number" },
  { key: "max_withdrawal", label: "Maximum withdrawal (NGN)", type: "number" },
];

type Fact = { id: string; label: string; body: string; active: boolean };

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || `fact_${Math.random().toString(36).slice(2, 8)}`;

function SettingsPage() {
  const { data, isLoading } = useAppSettings();
  const update = useUpdateSetting();
  const [form, setForm] = useState<Record<string, string>>({});
  const [maintenance, setMaintenance] = useState(false); const [launchEnabled, setLaunchEnabled] = useState(true); const [launchTarget, setLaunchTarget] = useState("2026-12-25T00:00"); const [maintEnd, setMaintEnd] = useState(""); const [providers, setProviders] = useState({ christmas_cap: true, sell_crypto: false, buy_crypto: true, sell_giftcard: true, buy_giftcard: true, paystack: true, korapay: true, flutterwave: true, didit: true, eisy: true, zendit: true, blockradar: true, busha: true, quidax: true, sogo: false, sogo_crypto: false, sogo_giftcard: true, service_bills: true, service_esim: true, service_cards: true, service_rmb: false, withdrawal_bank_fee: 50, virtual_card_fee_usd: 2, virtual_card_rate_ngn: 1620, esim_rate_ngn: 1620, bills_fee_percent: 0, bitrefill: false, dojah: false }); const [countryServices, setCountryServices] = useState(DEFAULT_COUNTRY_SERVICES);
  const [facts, setFacts] = useState<Fact[]>([]);

  useEffect(() => {
    if (!data) return;
    const f: Record<string, string> = {};
    for (const field of FIELDS) f[field.key] = String(data[field.key] ?? "");
    setForm(f);
    setMaintenance(Boolean(data.maintenance_mode)); const pt = (data.provider_toggles ?? {}) as Record<string, unknown>; setProviders({ christmas_cap: pt.christmas_cap !== false, sell_crypto: Boolean(pt.sell_crypto), buy_crypto: pt.buy_crypto !== false, sell_giftcard: pt.sell_giftcard !== false, buy_giftcard: pt.buy_giftcard !== false, paystack: pt.paystack !== false, korapay: pt.korapay !== false, flutterwave: pt.flutterwave !== false, didit: pt.didit !== false, eisy: pt.eisy !== false, zendit: pt.zendit !== false, blockradar: pt.blockradar !== false, busha: pt.busha !== false, quidax: pt.quidax !== false, sogo: Boolean(pt.sogo), sogo_crypto: Boolean(pt.sogo_crypto ?? pt.sogo), service_bills: pt.service_bills !== false, service_esim: pt.service_esim !== false, service_cards: pt.service_cards !== false, service_rmb: Boolean(pt.service_rmb), withdrawal_bank_fee: Number(pt.withdrawal_bank_fee ?? 50), virtual_card_fee_usd: Number(pt.virtual_card_fee_usd ?? 2), virtual_card_rate_ngn: Number(pt.virtual_card_rate_ngn ?? 1620), esim_rate_ngn: Number(pt.esim_rate_ngn ?? 1620), bills_fee_percent: Number(pt.bills_fee_percent ?? 0), sogo_giftcard: pt.sogo_giftcard !== false && (pt.sogo_giftcard === true || pt.sogo !== false), bitrefill: Boolean(pt.bitrefill), dojah: Boolean(pt.dojah) }); setLaunchEnabled(pt.launch_countdown_enabled !== false); if (pt.launch_countdown_target) setLaunchTarget(String(pt.launch_countdown_target).slice(0, 16)); if (pt.maintenance_end_at) setMaintEnd(String(pt.maintenance_end_at).slice(0, 16)); const cs = (data.country_services ?? {}) as Record<string, Record<string, boolean>>; setCountryServices({ NG: { ...DEFAULT_COUNTRY_SERVICES.NG, ...cs.NG }, GH: { ...DEFAULT_COUNTRY_SERVICES.GH, ...cs.GH }, KE: { ...DEFAULT_COUNTRY_SERVICES.KE, ...cs.KE }, ZA: { ...DEFAULT_COUNTRY_SERVICES.ZA, ...cs.ZA }, CI: { ...DEFAULT_COUNTRY_SERVICES.CI, ...cs.CI } });
    const raw = data.assistant_facts;
    if (Array.isArray(raw)) {
      setFacts(
        raw
          .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
          .map((item) => ({
            id: String(item.id ?? ""),
            label: String(item.label ?? ""),
            body: String(item.body ?? ""),
            active: item.active !== false,
          })),
      );
    }
  }, [data]);

  async function save() {
    try {
      const cleaned: Fact[] = [];
      const seen = new Set<string>();
      for (const fact of facts) {
        if (!fact.label.trim() && !fact.body.trim()) continue;
        if (!fact.label.trim() || !fact.body.trim()) {
          throw new Error(`Fact "${fact.label || fact.id}" needs both a label and text`);
        }
        const id = fact.id.trim() || slugify(fact.label);
        if (seen.has(id)) throw new Error(`Duplicate fact key: ${id}`);
        seen.add(id);
        cleaned.push({ id, label: fact.label.trim(), body: fact.body.trim(), active: fact.active });
      }
      for (const field of FIELDS) {
        const raw = form[field.key] ?? "";
        const value = field.type === "number" ? Number(raw) : raw;
        await update.mutateAsync({ key: field.key, value });
      }
      await update.mutateAsync({ key: "maintenance_mode", value: maintenance }); await update.mutateAsync({ key: "provider_toggles", value: { ...providers, launch_countdown_enabled: launchEnabled, launch_countdown_target: launchTarget ? new Date(launchTarget).toISOString() : "2026-12-25T00:00:00Z", maintenance_end_at: maintEnd ? new Date(maintEnd).toISOString() : "" } }); await update.mutateAsync({ key: "country_services", value: countryServices });
      await update.mutateAsync({ key: "assistant_facts", value: cleaned });
      setFacts(cleaned);
      toast.success("Settings saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    }
  }

  function patchFact(index: number, patch: Partial<Fact>) {
    setFacts((list) => list.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }

  function addFact() {
    setFacts((list) => [
      ...list,
      { id: "", label: "", body: "", active: true },
    ]);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Global configuration for Zealex Exchange</p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <div key={f.key} className="space-y-2">
                  <Label htmlFor={f.key}>{f.label}</Label>
                  <Input
                    id={f.key}
                    type={f.type === "number" ? "number" : "text"}
                    value={form[f.key] ?? ""}
                    onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            <div className="mt-6 flex items-center justify-between rounded-xl border border-border p-4">
              <div>
                <p className="font-semibold">Maintenance mode</p>
                <p className="text-xs text-muted-foreground">
                  When enabled, users see a maintenance banner across the app.
                </p>
              </div>
              <Switch checked={maintenance} onCheckedChange={setMaintenance} />
            </div>
                        <div className="mt-6 space-y-4 rounded-xl border border-gold/40 bg-gold-soft/15 p-4">
              <div>
                <p className="font-semibold">Brand Festive &amp; Live Launch Countdown Controls</p>
                <p className="text-xs text-muted-foreground">
                  Toggle the Christmas Cap on the Zealex logo or configure the Live Launch Countdown banner.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                  <div>
                    <p className="text-sm font-semibold">Christmas Cap on Zealex Logo</p>
                    <p className="text-[11px] text-muted-foreground">Show festive cap on Zealex coin (turn off after Christmas)</p>
                  </div>
                  <Switch checked={providers.christmas_cap} onCheckedChange={(v) => setProviders((p) => ({ ...p, christmas_cap: v }))} />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                  <div>
                    <p className="text-sm font-semibold">Live Launch Countdown Banner</p>
                    <p className="text-[11px] text-muted-foreground">Show countdown bar on homepage</p>
                  </div>
                  <Switch checked={launchEnabled} onCheckedChange={setLaunchEnabled} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="launch-target">Live Launch Target Date &amp; Time</Label>
                  <Input id="launch-target" type="datetime-local" value={launchTarget} onChange={(e) => setLaunchTarget(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="maint-end">Maintenance Est. Resume (Optional)</Label>
                  <Input id="maint-end" type="datetime-local" value={maintEnd} onChange={(e) => setMaintEnd(e.target.value)} />
                </div>
              </div>
            </div>

                        <div className="mt-6 space-y-4 rounded-xl border border-border p-4">
              <div>
                <p className="font-semibold">Service Pricing &amp; Withdrawal Bank Charges</p>
                <p className="text-xs text-muted-foreground">
                  Adjust service fees, exchange rates, and withdrawal bank charges at any time.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="wd-fee">Withdrawal Bank Charge (NGN)</Label>
                  <Input id="wd-fee" type="number" min="0" value={providers.withdrawal_bank_fee} onChange={(e) => setProviders((p) => ({ ...p, withdrawal_bank_fee: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="card-fee">Virtual Card Issuance Fee ($)</Label>
                  <Input id="card-fee" type="number" min="0" step="0.5" value={providers.virtual_card_fee_usd} onChange={(e) => setProviders((p) => ({ ...p, virtual_card_fee_usd: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="card-rate">Virtual Card Dollar Rate (NGN/$)</Label>
                  <Input id="card-rate" type="number" min="500" value={providers.virtual_card_rate_ngn} onChange={(e) => setProviders((p) => ({ ...p, virtual_card_rate_ngn: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="esim-rate">eSIM Dollar Rate (NGN/$)</Label>
                  <Input id="esim-rate" type="number" min="500" value={providers.esim_rate_ngn} onChange={(e) => setProviders((p) => ({ ...p, esim_rate_ngn: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bills-fee">Bills Convenience Fee (%)</Label>
                  <Input id="bills-fee" type="number" min="0" max="20" step="0.5" value={providers.bills_fee_percent} onChange={(e) => setProviders((p) => ({ ...p, bills_fee_percent: Number(e.target.value) }))} />
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-3 rounded-xl border border-border p-4">
              <div>
                <p className="font-semibold">Partner API Integrations</p>
                <p className="text-xs text-muted-foreground">
                  Enable or pause external liquidity and verification providers in real time.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                  <div>
                    <p className="text-sm font-semibold">Bills &amp; Utility Payments</p>
                    <p className="text-[11px] text-muted-foreground">Airtime, Data, Power, TV &amp; Sports</p>
                  </div>
                  <Switch checked={providers.service_bills} onCheckedChange={(v) => setProviders((p) => ({ ...p, service_bills: v }))} />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                  <div>
                    <p className="text-sm font-semibold">Travel eSIMs (QR)</p>
                    <p className="text-[11px] text-muted-foreground">Global eSIM Data Packages &amp; QR Codes</p>
                  </div>
                  <Switch checked={providers.service_esim} onCheckedChange={(v) => setProviders((p) => ({ ...p, service_esim: v }))} />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                  <div>
                    <p className="text-sm font-semibold">Virtual Dollar Card</p>
                    <p className="text-[11px] text-muted-foreground">USD Visa &amp; Mastercard Issuance</p>
                  </div>
                  <Switch checked={providers.service_cards} onCheckedChange={(v) => setProviders((p) => ({ ...p, service_cards: v }))} />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                  <div>
                    <p className="text-sm font-semibold">Buy RMB (Coming Soon)</p>
                    <p className="text-[11px] text-muted-foreground">Alipay / WeChat CNY Supplier Payouts</p>
                  </div>
                  <Switch checked={providers.service_rmb} onCheckedChange={(v) => setProviders((p) => ({ ...p, service_rmb: v }))} />
                </div>
<div className="flex items-center justify-between rounded-lg border border-border bg-background p-3"><div><p className="text-sm font-semibold">Sell Crypto</p><p className="text-[11px] text-muted-foreground">Allow users to submit Sell Crypto orders</p></div><Switch checked={providers.sell_crypto} onCheckedChange={(v) => setProviders((p) => ({ ...p, sell_crypto: v }))} /></div>
<div className="flex items-center justify-between rounded-lg border border-border bg-background p-3"><div><p className="text-sm font-semibold">Buy Crypto</p><p className="text-[11px] text-muted-foreground">Allow users to Buy Crypto with NGN</p></div><Switch checked={providers.buy_crypto} onCheckedChange={(v) => setProviders((p) => ({ ...p, buy_crypto: v }))} /></div>
<div className="flex items-center justify-between rounded-lg border border-border bg-background p-3"><div><p className="text-sm font-semibold">Sell Gift Cards</p><p className="text-[11px] text-muted-foreground">Allow users to sell gift cards</p></div><Switch checked={providers.sell_giftcard} onCheckedChange={(v) => setProviders((p) => ({ ...p, sell_giftcard: v }))} /></div>
<div className="flex items-center justify-between rounded-lg border border-border bg-background p-3"><div><p className="text-sm font-semibold">Buy Gift Cards</p><p className="text-[11px] text-muted-foreground">Allow users to buy gift cards</p></div><Switch checked={providers.buy_giftcard} onCheckedChange={(v) => setProviders((p) => ({ ...p, buy_giftcard: v }))} /></div>
<div className="flex items-center justify-between rounded-lg border border-border bg-background p-3"><div><p className="text-sm font-semibold">Blockradar WaaS</p><p className="text-[11px] text-muted-foreground">USDT/USDC Addresses &amp; Auto-Sweep</p></div><Switch checked={providers.blockradar} onCheckedChange={(v) => setProviders((p) => ({ ...p, blockradar: v }))} /></div>
<div className="flex items-center justify-between rounded-lg border border-border bg-background p-3"><div><p className="text-sm font-semibold">Busha Crypto-NGN</p><p className="text-[11px] text-muted-foreground">Instant Crypto-to-Naira Rail</p></div><Switch checked={providers.busha} onCheckedChange={(v) => setProviders((p) => ({ ...p, busha: v }))} /></div>
<div className="flex items-center justify-between rounded-lg border border-border bg-background p-3"><div><p className="text-sm font-semibold">Paystack API</p><p className="text-[11px] text-muted-foreground">Primary Naira Checkout &amp; Payouts</p></div><Switch checked={providers.paystack} onCheckedChange={(v) => setProviders((p) => ({ ...p, paystack: v }))} /></div>
<div className="flex items-center justify-between rounded-lg border border-border bg-background p-3"><div><p className="text-sm font-semibold">Korapay API</p><p className="text-[11px] text-muted-foreground">Multi-Currency Gateway</p></div><Switch checked={providers.korapay} onCheckedChange={(v) => setProviders((p) => ({ ...p, korapay: v }))} /></div>
<div className="flex items-center justify-between rounded-lg border border-border bg-background p-3"><div><p className="text-sm font-semibold">Didit KYC</p><p className="text-[11px] text-muted-foreground">Primary Biometric ID</p></div><Switch checked={providers.didit} onCheckedChange={(v) => setProviders((p) => ({ ...p, didit: v }))} /></div>
<div className="flex items-center justify-between rounded-lg border border-border bg-background p-3"><div><p className="text-sm font-semibold">Flutterwave API</p><p className="text-[11px] text-muted-foreground">Multi-Currency Gateway</p></div><Switch checked={providers.flutterwave} onCheckedChange={(v) => setProviders((p) => ({ ...p, flutterwave: v }))} /></div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                  <div>
                    <p className="text-sm font-semibold">Eisy Global API</p>
                    <p className="text-[11px] text-muted-foreground">Virtual Cards &amp; Gift Cards</p>
                  </div>
                  <Switch checked={providers.eisy} onCheckedChange={(v) => setProviders((p) => ({ ...p, eisy: v }))} />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                  <div>
                    <p className="text-sm font-semibold">Zendit API</p>
                    <p className="text-[11px] text-muted-foreground">eSIMs, Top-Ups &amp; Vouchers</p>
                  </div>
                  <Switch checked={providers.zendit} onCheckedChange={(v) => setProviders((p) => ({ ...p, zendit: v }))} />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                  <div>
                    <p className="text-sm font-semibold">Quidax API</p>
                    <p className="text-[11px] text-muted-foreground">Crypto Buy &amp; Sell</p>
                  </div>
                  <Switch checked={providers.quidax} onCheckedChange={(v) => setProviders((p) => ({ ...p, quidax: v }))} />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                  <div>
                    <p className="text-sm font-semibold">Sogo Crypto API</p>
                    <p className="text-[11px] text-muted-foreground">Automated Sogo Crypto Deposit Addresses</p>
                  </div>
                  <Switch checked={providers.sogo_crypto} onCheckedChange={(v) => setProviders((p) => ({ ...p, sogo_crypto: v }))} />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                  <div>
                    <p className="text-sm font-semibold">Sogo Gift Card API</p>
                    <p className="text-[11px] text-muted-foreground">Automated Sogo Gift Card Processing</p>
                  </div>
                  <Switch checked={providers.sogo_giftcard} onCheckedChange={(v) => setProviders((p) => ({ ...p, sogo_giftcard: v }))} />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                  <div>
                    <p className="text-sm font-semibold">Dojah KYC</p>
                    <p className="text-[11px] text-muted-foreground">Identity Verification</p>
                  </div>
                  <Switch checked={providers.dojah} onCheckedChange={(v) => setProviders((p) => ({ ...p, dojah: v }))} />
                </div>
              </div>
            </div>
          </>
        )}
      </div>

                                    <div className="mt-6 space-y-4 rounded-xl border border-border p-4">
              <div>
                <p className="font-semibold">Service Pricing &amp; Withdrawal Bank Charges</p>
                <p className="text-xs text-muted-foreground">
                  Adjust service fees, exchange rates, and withdrawal bank charges at any time.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="wd-fee">Withdrawal Bank Charge (NGN)</Label>
                  <Input id="wd-fee" type="number" min="0" value={providers.withdrawal_bank_fee} onChange={(e) => setProviders((p) => ({ ...p, withdrawal_bank_fee: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="card-fee">Virtual Card Issuance Fee ($)</Label>
                  <Input id="card-fee" type="number" min="0" step="0.5" value={providers.virtual_card_fee_usd} onChange={(e) => setProviders((p) => ({ ...p, virtual_card_fee_usd: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="card-rate">Virtual Card Dollar Rate (NGN/$)</Label>
                  <Input id="card-rate" type="number" min="500" value={providers.virtual_card_rate_ngn} onChange={(e) => setProviders((p) => ({ ...p, virtual_card_rate_ngn: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="esim-rate">eSIM Dollar Rate (NGN/$)</Label>
                  <Input id="esim-rate" type="number" min="500" value={providers.esim_rate_ngn} onChange={(e) => setProviders((p) => ({ ...p, esim_rate_ngn: Number(e.target.value) }))} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bills-fee">Bills Convenience Fee (%)</Label>
                  <Input id="bills-fee" type="number" min="0" max="20" step="0.5" value={providers.bills_fee_percent} onChange={(e) => setProviders((p) => ({ ...p, bills_fee_percent: Number(e.target.value) }))} />
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-3 rounded-xl border border-border p-4">
              <div>
                <p className="font-semibold">Country &amp; Regional Service Controls (Paystack Markets)</p>
                <p className="text-xs text-muted-foreground">
                  Choose which services appear in each country based on user IP location.
                </p>
              </div>
              <div className="space-y-2">
                {(Object.keys(PAYSTACK_COUNTRIES) as PaystackCountryCode[]).map((code) => {
                  const cfg = countryServices[code];
                  return (
                    <div key={code} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-3">
                      <div className="min-w-36">
                        <p className="text-sm font-bold">{PAYSTACK_COUNTRIES[code].name} ({PAYSTACK_COUNTRIES[code].currency})</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        {(["crypto", "giftcard", "bills", "cards"] as const).map((svc) => (
                          <label key={svc} className="flex items-center gap-1.5 font-semibold capitalize">
                            <Switch
                              checked={cfg[svc]}
                              onCheckedChange={(v) => setCountryServices((prev) => ({ ...prev, [code]: { ...prev[code], [svc]: v } }))}
                            />
                            {svc === "giftcard" ? "Gift Cards" : svc === "cards" ? "Dollar Card" : svc}
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

      {/* Zealex Assistant confirmed facts */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold">Zealex Assistant facts</h2>
            <p className="text-sm text-muted-foreground">
              Confirmed facts the assistant may quote. Deactivated facts are hidden from answers.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={addFact}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add fact
          </Button>
        </div>

        {!isLoading && facts.length === 0 && (
          <p className="mt-4 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            No facts yet — add one so the assistant answers from confirmed details instead of the
            fallback.
          </p>
        )}

        <div className="mt-4 space-y-3">
          {facts.map((fact, index) => (
            <div
              key={`${fact.id}-${index}`}
              className={
                fact.active
                  ? "space-y-3 rounded-xl border border-border bg-background p-4"
                  : "space-y-3 rounded-xl border border-border bg-secondary/40 p-4 opacity-70"
              }
            >
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-40 flex-1 space-y-1.5">
                  <Label htmlFor={`fact-label-${index}`}>Label</Label>
                  <Input
                    id={`fact-label-${index}`}
                    value={fact.label}
                    maxLength={60}
                    placeholder="e.g. Payout timing"
                    onChange={(e) => patchFact(index, { label: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-4 pb-1.5">
                  <div className="flex items-center gap-2">
                    <Switch
                      id={`fact-active-${index}`}
                      checked={fact.active}
                      onCheckedChange={(checked) => patchFact(index, { active: checked })}
                    />
                    <Label htmlFor={`fact-active-${index}`} className="text-xs">
                      {fact.active ? "Active" : "Deactivated"}
                    </Label>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${fact.label || "fact"}`}
                    onClick={() => setFacts((list) => list.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`fact-body-${index}`}>Confirmed text</Label>
                <Textarea
                  id={`fact-body-${index}`}
                  rows={2}
                  maxLength={600}
                  value={fact.body}
                  placeholder="Exactly what the assistant may tell users"
                  onChange={(e) => patchFact(index, { body: e.target.value })}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <Button variant="gold" onClick={save} disabled={update.isPending}>
          Save all changes
        </Button>
      </div>
    </div>
  );
}
