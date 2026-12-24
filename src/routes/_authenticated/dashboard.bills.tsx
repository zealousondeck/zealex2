import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Phone, Wifi, Zap, Tv, Trophy, Loader2, CheckCircle2 } from "lucide-react";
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

export const Route = createFileRoute("/_authenticated/dashboard/bills")({ component: BillsPaymentPage });

type Telco = "MTN" | "Airtel" | "Glo" | "9mobile";
const TELCOS: { id: Telco; name: string; color: string; prefix: string }[] = [
  { id: "MTN", name: "MTN", color: "bg-[#FFCC00] text-black", prefix: "MTN_NG" },
  { id: "Airtel", name: "Airtel", color: "bg-[#E60000] text-white", prefix: "AIRTEL_NG" },
  { id: "Glo", name: "Glo", color: "bg-[#00A859] text-white", prefix: "GLO_NG" },
  { id: "9mobile", name: "9mobile", color: "bg-[#006B3F] text-white", prefix: "9MOBILE_NG" },
];

function detectTelco(phone: string): Telco | null {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("234")) d = "0" + d.slice(3);
  if (d.length < 4) return null;
  const p4 = d.slice(0, 4);
  if (["0803","0806","0703","0706","0813","0816","0810","0814","0903","0906","0913","0916","0704"].includes(p4)) return "MTN";
  if (["0802","0808","0708","0812","0701","0902","0901","0904","0907","0912","0911"].includes(p4)) return "Airtel";
  if (["0805","0807","0705","0815","0811","0905","0915"].includes(p4)) return "Glo";
  if (["0809","0818","0817","0909","0908"].includes(p4)) return "9mobile";
  return null;
}

const DATA_PLANS = [
  { id: "DATA_500MB", label: "500 MB", days: "7 Days", price: 300 },
  { id: "DATA_1GB", label: "1.5 GB", days: "30 Days", price: 1000 },
  { id: "DATA_3GB", label: "3.5 GB", days: "30 Days", price: 1500 },
  { id: "DATA_6GB", label: "6.5 GB", days: "30 Days", price: 2500 },
  { id: "DATA_15GB", label: "15 GB", days: "30 Days", price: 5000 },
  { id: "DATA_40GB", label: "40 GB", days: "30 Days", price: 10000 },
];

const BILLERS = {
  electricity: [
    { id: "IKEDC_PREPAID", name: "Ikeja Electric" },
    { id: "EKEDC_PREPAID", name: "Eko Electric" },
    { id: "AEDC_PREPAID", name: "Abuja Electric" },
    { id: "PHEDC_PREPAID", name: "Port Harcourt Electric" },
  ],
  tv: [
    { id: "DSTV_NG", name: "DStv" },
    { id: "GOTV_NG", name: "GOtv" },
    { id: "STARTIMES_NG", name: "Startimes" },
  ],
};
function BillsPaymentPage() {
  const { requirePin, PinModal } = useTransactionPin();
  const { data: settings } = useAppSettings();
  const pt = (settings?.provider_toggles ?? {}) as Record<string, unknown>;
  const enabled = pt.service_bills !== false && pt.zendit !== false;
  const buy = useServerFn(submitZenditPurchase);

  const [tab, setTab] = useState<"airtime" | "data" | "electricity" | "tv" | "betting">("airtime");
  const [phone, setPhone] = useState("");
  const [telco, setTelco] = useState<Telco>("MTN");
  const [detected, setDetected] = useState(false);
  const [amount, setAmount] = useState("500");
  const [plan, setPlan] = useState(DATA_PLANS[1]);
  const [biller, setBiller] = useState(BILLERS.electricity[0].id);
  const [meter, setMeter] = useState("");
  const [busy, setBusy] = useState(false);

  function onPhoneChange(v: string) {
    setPhone(v);
    const match = detectTelco(v);
    if (match) { setTelco(match); setDetected(true); } else { setDetected(false); }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const isTelco = tab === "airtime" || tab === "data";
    const target = isTelco ? phone.trim() : meter.trim();
    if (!target) return toast.error(isTelco ? "Enter phone number" : "Enter meter / smartcard / ID");
    const payVal = tab === "data" ? plan.price : Number(amount) || 0;
    if (payVal < 50) return toast.error("Minimum amount is NGN 50");
    const meta = TELCOS.find((t) => t.id === telco) ?? TELCOS[0];
    const offerId = tab === "airtime" ? `${meta.prefix}_TOPUP` : tab === "data" ? `${meta.prefix}_${plan.id}` : tab === "betting" ? "SPORTS_NG_TOPUP" : biller;
    const recipient = target.startsWith("0") && isTelco ? `+234${target.slice(1)}` : target;

    await requirePin(async () => {
      setBusy(true);
      try {
        await buy({ data: { kind: isTelco ? "TOPUP" : "VOUCHER", offerId, recipient, value: payVal } });
        toast.success(`${tab.toUpperCase()} payment of ${nairaFormatter.format(payVal)} successful!`);
        setPhone(""); setMeter("");
      } catch (err) { toast.error(err instanceof Error ? err.message : "Payment failed"); } finally { setBusy(false); }
    });
  }
  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-10">
      <div>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl">Bills &amp; Utility Payments</h1>
        <p className="text-sm text-muted-foreground">Instant airtime, data bundles, electricity tokens, and cable TV from your wallet.</p>
      </div>
      {!enabled ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">Bills payment is paused by administrator.</div>
      ) : (
        <div className="space-y-5 rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6">
          <div className="grid grid-cols-5 gap-1 rounded-2xl bg-secondary p-1">
            {[
              { id: "airtime", label: "Airtime", icon: Phone },
              { id: "data", label: "Data", icon: Wifi },
              { id: "electricity", label: "Power", icon: Zap },
              { id: "tv", label: "TV", icon: Tv },
              { id: "betting", label: "Sports", icon: Trophy },
            ].map((item) => (
              <button key={item.id} type="button" onClick={() => { setTab(item.id as typeof tab); if (item.id === "tv") setBiller(BILLERS.tv[0].id); if (item.id === "electricity") setBiller(BILLERS.electricity[0].id); }} className={cn("flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold sm:flex-row sm:text-xs", tab === item.id ? "bg-gold text-gold-foreground shadow-xs" : "text-muted-foreground")}>
                <item.icon className="h-3.5 w-3.5" /><span>{item.label}</span>
              </button>
            ))}
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            {(tab === "airtime" || tab === "data") ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="bill-phone">Phone Number</Label>
                    {detected && <span className="inline-flex items-center gap-1 text-xs font-bold text-success"><CheckCircle2 className="h-3.5 w-3.5" /> {telco} detected</span>}
                  </div>
                  <Input id="bill-phone" type="tel" placeholder="0803 123 4567" value={phone} onChange={(e) => onPhoneChange(e.target.value)} className="h-12 rounded-xl text-base font-semibold" />
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {TELCOS.map((t) => (
                    <button key={t.id} type="button" onClick={() => { setTelco(t.id); setDetected(false); }} className={cn("flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold", telco === t.id ? "border-gold ring-2 ring-gold/40 bg-secondary" : "border-border opacity-70")}>
                      <span className={cn("grid h-5 w-5 place-items-center rounded-full text-[10px] font-black", t.color)}>{t.name[0]}</span>
                      <span>{t.name}</span>
                    </button>
                  ))}
                </div>
                {tab === "airtime" ? (
                  <div className="space-y-2">
                    <Label>Select or Enter Amount (NGN)</Label>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {[100, 200, 500, 1000, 2000, 5000].map((v) => (
                        <button key={v} type="button" onClick={() => setAmount(String(v))} className={cn("rounded-xl border py-2 text-xs font-extrabold", Number(amount) === v ? "border-gold bg-gold-soft" : "border-border")}>₦{v.toLocaleString()}</button>
                      ))}
                    </div>
                    <Input type="number" min="50" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-12 rounded-xl font-bold" />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {DATA_PLANS.map((p) => (
                      <button key={p.id} type="button" onClick={() => setPlan(p)} className={cn("rounded-xl border p-3 text-left", plan.id === p.id ? "border-gold bg-gold-soft/50 ring-1 ring-gold" : "border-border")}>
                        <p className="font-display text-base font-extrabold">{p.label}</p>
                        <p className="text-[11px] text-muted-foreground">{p.days}</p>
                        <p className="mt-1 text-xs font-bold text-gold">{nairaFormatter.format(p.price)}</p>
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                {tab !== "betting" && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {BILLERS[tab].map((b) => (
                      <button key={b.id} type="button" onClick={() => setBiller(b.id)} className={cn("rounded-xl border px-3 py-2.5 text-left text-xs font-bold", biller === b.id ? "border-gold bg-gold-soft" : "border-border")}>{b.name}</button>
                    ))}
                  </div>
                )}
                <Input required placeholder={tab === "electricity" ? "Prepaid Meter Number" : tab === "tv" ? "Smartcard / IUC Number" : "Account User ID"} value={meter} onChange={(e) => setMeter(e.target.value)} className="h-12 rounded-xl" />
                <Input type="number" min="100" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-12 rounded-xl font-bold" />
              </>
            )}
            <Button type="submit" variant="gold" className="h-12 w-full rounded-xl font-bold" disabled={busy}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Pay {nairaFormatter.format(tab === "data" ? plan.price : Number(amount) || 0)}
            </Button>
          </form>
        </div>
      )}
      {PinModal}
    </div>
  );
}