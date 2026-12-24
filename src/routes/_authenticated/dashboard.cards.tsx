import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CreditCard, Loader2, ShieldCheck } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { createEisyVirtualCard } from "@/lib/eisy/cards.server";
import { useAppSettings } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/dashboard/cards")({ component: VirtualDollarCardPage });

function VirtualDollarCardPage() {
  const { data: settings } = useAppSettings();
  const pt = (settings?.provider_toggles ?? {}) as Record<string, unknown>;
  const enabled = pt.service_cards !== false;
  const issueCard = useServerFn(createEisyVirtualCard);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    firstName: "", lastName: "", phone: "+234", idType: "NIN" as const, idNumber: "",
    dateOfBirth: "1995-01-01", line1: "", city: "Lagos", state: "Lagos", zipCode: "100001",
    country: "NG", cardBrand: "Mastercard" as const, amountUsd: "10",
  });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await issueCard({ data: { ...f, amountUsd: Number(f.amountUsd) || 10 } });
      toast.success("Virtual dollar card created!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Card issuance failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-10">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold-soft text-gold"><CreditCard className="h-5 w-5" /></span>
        <div>
          <h1 className="font-display text-2xl font-extrabold">Virtual Dollar Card</h1>
          <p className="text-sm text-muted-foreground">Issue USD Visa or Mastercard cards (${cardFeeUsd} creation fee · ₦{cardRateNgn.toLocaleString()}/$).</p>
        </div>
      </div>
      {!enabled ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">Virtual dollar card issuance is currently paused by administrator.</div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label>First Name</Label><Input required placeholder="Ada" value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></div>
            <div><Label>Last Name</Label><Input required placeholder="Lovelace" value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label>Phone Number (E.164)</Label><Input required placeholder="+2348012345678" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
            <div><Label>Date of Birth</Label><Input required type="date" value={f.dateOfBirth} onChange={(e) => setF({ ...f, dateOfBirth: e.target.value })} /></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>ID Type</Label>
              <Select value={f.idType} onValueChange={(v) => setF({ ...f, idType: v as typeof f.idType })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="NIN">NIN</SelectItem>
                  <SelectItem value="BVN">BVN</SelectItem>
                  <SelectItem value="PASSPORT">International Passport</SelectItem>
                  <SelectItem value="NATIONAL_ID">National ID Card</SelectItem>
                  <SelectItem value="DRIVERS_LICENSE">Driver's License</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>ID Number</Label><Input required placeholder="Enter ID number" value={f.idNumber} onChange={(e) => setF({ ...f, idNumber: e.target.value })} /></div>
          </div>
          <div><Label>Street Address (Max 50 chars)</Label><Input required maxLength={50} placeholder="12 Marina Road" value={f.line1} onChange={(e) => setF({ ...f, line1: e.target.value })} /></div>
          <div className="grid gap-4 sm:grid-cols-4">
            <div><Label>City</Label><Input required maxLength={20} placeholder="Lagos" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></div>
            <div><Label>State</Label><Input required maxLength={20} placeholder="Lagos" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} /></div>
            <div><Label>Postal Code</Label><Input required maxLength={10} placeholder="100001" value={f.zipCode} onChange={(e) => setF({ ...f, zipCode: e.target.value })} /></div>
            <div><Label>Country</Label><Input required maxLength={3} placeholder="NG" value={f.country} onChange={(e) => setF({ ...f, country: e.target.value.toUpperCase() })} /></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Card Brand</Label>
              <Select value={f.cardBrand} onValueChange={(v) => setF({ ...f, cardBrand: v as typeof f.cardBrand })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Mastercard">Mastercard (USD)</SelectItem>
                  <SelectItem value="Visa">Visa (USD)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Initial Funding (Min $2)</Label><Input required type="number" min="2" max="5000" step="any" placeholder="10" value={f.amountUsd} onChange={(e) => setF({ ...f, amountUsd: e.target.value })} /></div>
          </div>
          <Button type="submit" variant="gold" className="w-full font-bold" disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
            Issue Virtual Dollar Card (${f.amountUsd || "0"})
          </Button>
        </form>
      )}
    </div>
  );
}
