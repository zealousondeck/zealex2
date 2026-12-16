import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Globe, Loader2, Phone, Zap } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { submitZenditPurchase } from "@/lib/zendit/services.server";
import { useAppSettings } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/dashboard/bills")({ component: BillsPaymentPage });

function BillsPaymentPage() {
  const { data: settings } = useAppSettings();
  const pt = (settings?.provider_toggles ?? {}) as Record<string, unknown>;
  const enabled = pt.zendit !== false;
  const buy = useServerFn(submitZenditPurchase);
  const [kind, setKind] = useState<"TOPUP" | "VOUCHER" | "ESIM">("TOPUP");
  const [offerId, setOfferId] = useState("");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await buy({ data: { kind, offerId: offerId.trim(), recipient: recipient.trim(), value: amount ? Number(amount) : undefined } });
      toast.success("Order submitted successfully!");
      setOfferId("");
      setRecipient("");
      setAmount("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Service unavailable");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-10">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Bills, Airtime &amp; Travel eSIMs</h1>
        <p className="text-sm text-muted-foreground">Instant mobile top-ups, utility vouchers, and global travel eSIM data plans.</p>
      </div>
      {!enabled ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">Bills and eSIM services are currently paused by administrator.</div>
      ) : (
        <div className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-soft">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-secondary p-1">
            <button type="button" onClick={() => setKind("TOPUP")} className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${kind === "TOPUP" ? "bg-gold text-gold-foreground" : "text-muted-foreground"}`}><Phone className="h-3.5 w-3.5" /> Airtime / Data</button>
            <button type="button" onClick={() => setKind("VOUCHER")} className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${kind === "VOUCHER" ? "bg-gold text-gold-foreground" : "text-muted-foreground"}`}><Zap className="h-3.5 w-3.5" /> Utilities / TV</button>
            <button type="button" onClick={() => setKind("ESIM")} className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${kind === "ESIM" ? "bg-gold text-gold-foreground" : "text-muted-foreground"}`}><Globe className="h-3.5 w-3.5" /> Travel eSIM</button>
          </div>
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <Label>{kind === "TOPUP" ? "Carrier / Bundle Offer ID" : kind === "VOUCHER" ? "Utility / Biller Offer ID" : "eSIM Plan Offer ID"}</Label>
              <Input required placeholder={kind === "TOPUP" ? "e.g. MTN_NG_TOPUP" : kind === "VOUCHER" ? "e.g. IKEDC_PREPAID" : "e.g. ESIM_GLOBAL_5GB"} value={offerId} onChange={(e) => setOfferId(e.target.value)} />
            </div>
            <div>
              <Label>{kind === "TOPUP" ? "Recipient Phone (E.164)" : kind === "VOUCHER" ? "Meter / Account / Smartcard Number" : "Email / Existing ICCID (Optional)"}</Label>
              <Input required placeholder={kind === "TOPUP" ? "+2348012345678" : kind === "VOUCHER" ? "Enter meter or account ID" : "you@example.com"} value={recipient} onChange={(e) => setRecipient(e.target.value)} />
            </div>
            {kind !== "ESIM" && (
              <div>
                <Label>Amount (For Range Offers)</Label>
                <Input type="number" min="1" step="any" placeholder="1000" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
            )}
            <Button type="submit" variant="gold" className="w-full font-bold" disabled={busy}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {kind === "TOPUP" ? "Send Top-Up" : kind === "VOUCHER" ? "Pay Utility Bill" : "Purchase Travel eSIM"}
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
