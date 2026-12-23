import { useMyRoles } from "@/lib/permissions";
import { initKorapayDeposit, verifyKorapayDeposit } from "@/lib/korapay.functions";
import { useAppSettings } from "@/lib/settings";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowDownLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { PaystackButton } from "@/components/dashboard/PaystackButton";
import { useActiveCurrency, useGeoCountry, fmtCurr, type PaystackCurrency } from "@/lib/geo-wallets";
import { useServerFn } from "@tanstack/react-start";
import { initFlutterwaveDeposit, verifyFlutterwaveDeposit } from "@/lib/flutterwave.functions";

export const Route = createFileRoute("/_authenticated/dashboard/deposit")({
  component: DepositPage,
});

type DepositRow = { id: string; amount: number; currency: string; reference: string; status: string; created_at: string };

function DepositPage() {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [activeCurrency, setActiveCurrency] = useActiveCurrency();
  const { data: geo } = useGeoCountry();
  const { data: myRoles = [] } = useMyRoles();
  const isFullAdmin = myRoles.includes("admin") || myRoles.includes("super_admin");
  const [userCountry, setUserCountry] = useState<string>("");
  const detectedCountry = (userCountry || geo?.country || "NG").toUpperCase();
  const COUNTRY_TO_CURR: Record<string, PaystackCurrency> = { NG: "NGN", GH: "GHS", KE: "KES", ZA: "ZAR", CI: "XOF" };
  const lockedCurrency: PaystackCurrency = COUNTRY_TO_CURR[detectedCountry] ?? "NGN";
  const depositCurrency: PaystackCurrency = isFullAdmin ? activeCurrency : lockedCurrency;
  const { data: appSettings } = useAppSettings(); const pt = (appSettings?.provider_toggles ?? {}) as Record<string, unknown>; const paystackEnabled = pt.paystack !== false; const koraEnabled = pt.korapay !== false; const flwEnabled = pt.flutterwave !== false; const [gateway, setGateway] = useState<"paystack" | "korapay" | "flutterwave">("paystack"); const startKora = useServerFn(initKorapayDeposit); const verifyKora = useServerFn(verifyKorapayDeposit);
  const [flwBusy, setFlwBusy] = useState(false);
  const startFlw = useServerFn(initFlutterwaveDeposit); const verifyFlw = useServerFn(verifyFlutterwaveDeposit);

    useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const uid = data.user?.id ?? null;
      setUserId(uid); const uc = String((data.user?.user_metadata as Record<string, unknown>)?.country || ""); if (uc) setUserCountry(uc);
      if (uid && typeof window !== "undefined") {
        const sp = new URLSearchParams(window.location.search);
        const koraRef = sp.get("kora_ref") || sp.get("reference") || ""; if (koraRef) { verifyKora({ data: { reference: koraRef } }).then(() => { toast.success("Korapay deposit confirmed!"); queryClient.invalidateQueries({ queryKey: ["deposits"] }); queryClient.invalidateQueries({ queryKey: ["wallet"] }); queryClient.invalidateQueries({ queryKey: ["multi-wallets"] }); queryClient.invalidateQueries({ queryKey: ["transactions"] }); window.history.replaceState({}, "", "/dashboard/deposit"); }).catch(() => {}); } const txRef = sp.get("tx_ref") || "";
        const status = (sp.get("status") || "").toLowerCase();
        const txId = sp.get("transaction_id") || undefined;
        if (txRef && (status === "successful" || status === "completed")) {
          verifyFlw({ data: { txRef, transactionId: txId } })
            .then(() => {
              toast.success("Deposit confirmed and wallet credited!");
              queryClient.invalidateQueries({ queryKey: ["deposits"] });
              queryClient.invalidateQueries({ queryKey: ["wallet"] }); queryClient.invalidateQueries({ queryKey: ["multi-wallets"] });
              queryClient.invalidateQueries({ queryKey: ["transactions"] });
              window.history.replaceState({}, "", "/dashboard/deposit");
            })
            .catch(() => {});
        }
      }
    });
  }, [queryClient, verifyFlw]);

  const { data: history = [] } = useQuery({
    queryKey: ["deposits", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data } = await supabase.from("deposit_requests").select("*").eq("user_id", userId!).order("created_at", { ascending: false }).limit(20);
      return (data ?? []) as DepositRow[];
    },
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-10">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-success/15 text-success backdrop-blur-md">
          <ArrowDownLeft className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold">Deposit</h1>
          <p className="text-sm text-muted-foreground">Fund your Zealex wallet instantly in your preferred currency.</p>
        </div>
      </div>

      <div className="space-y-4 rounded-3xl border border-white/25 bg-card/75 p-6 shadow-xl backdrop-blur-2xl ring-1 ring-inset ring-white/20">
        <div className="flex w-full gap-1 rounded-2xl border border-white/15 bg-secondary/70 p-1 backdrop-blur-md">
          {(paystackEnabled && depositCurrency === "NGN") && (<button type="button" onClick={() => setGateway("paystack")} className={gateway === "paystack" ? "flex-1 rounded-xl bg-gold px-2 py-2 text-xs font-bold text-gold-foreground shadow-sm" : "flex-1 rounded-xl px-2 py-2 text-xs font-bold text-muted-foreground"}>Paystack (Naira)</button>)}{koraEnabled && (<button type="button" onClick={() => setGateway("korapay")} className={gateway === "korapay" ? "flex-1 rounded-xl bg-gold px-2 py-2 text-xs font-bold text-gold-foreground shadow-sm" : "flex-1 rounded-xl px-2 py-2 text-xs font-bold text-muted-foreground"}>Korapay (Multi-Currency)</button>)}
          {flwEnabled && (<button type="button" onClick={() => setGateway("flutterwave")} className={gateway === "flutterwave" ? "flex-1 rounded-xl bg-gold px-2 py-2 text-xs font-bold text-gold-foreground shadow-sm" : "flex-1 rounded-xl px-2 py-2 text-xs font-bold text-muted-foreground"}>Flutterwave (Multi-Currency)</button>)}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="pstk-amt">Amount ({depositCurrency})</Label>
            {isFullAdmin ? (<div className="inline-flex gap-1">
              {(["NGN", "GHS", "KES", "ZAR", "XOF"] as PaystackCurrency[]).map((c) => (
                <button key={c} type="button" onClick={() => setActiveCurrency(c)} className={c === activeCurrency ? "rounded-full bg-gold px-2.5 py-0.5 text-[10px] font-bold text-gold-foreground" : "rounded-full bg-secondary/80 px-2.5 py-0.5 text-[10px] font-bold text-muted-foreground"}>{c}</button>
              ))}
            </div>) : (<span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-[10px] font-bold text-gold">{depositCurrency} Only</span>)}
          </div>
          <Input id="pstk-amt" type="number" min="0" step="any" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="rounded-xl bg-background/70 backdrop-blur-md" />
        </div>

                {gateway === "paystack" ? (
          <PaystackButton
            amount={Number(amount) || 0}
            currency={depositCurrency}
            onSuccess={() => {
              setAmount("");
              queryClient.invalidateQueries({ queryKey: ["deposits"] });
              queryClient.invalidateQueries({ queryKey: ["wallet"] }); queryClient.invalidateQueries({ queryKey: ["multi-wallets"] });
              queryClient.invalidateQueries({ queryKey: ["transactions"] });
            }}
          />
        ) : gateway === "korapay" ? (
          <Button
            type="button"
            variant="gold"
            className="w-full rounded-xl font-bold"
            disabled={flwBusy || !(Number(amount) > 0)}
            onClick={async () => {
              setFlwBusy(true);
              try {
                const r = await startKora({ data: { amount: Number(amount), currency: depositCurrency } });
                if (r?.checkoutUrl) window.location.href = r.checkoutUrl;
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Unable to start Korapay");
              } finally {
                setFlwBusy(false);
              }
            }}
          >
            {flwBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Pay {depositCurrency} {amount ? Number(amount).toLocaleString() : "0"} with Korapay
          </Button>
        ) : (
          <Button
            type="button"
            variant="gold"
            className="w-full rounded-xl font-bold"
            disabled={flwBusy || !(Number(amount) > 0)}
            onClick={async () => {
              setFlwBusy(true);
              try {
                const r = await startFlw({ data: { amount: Number(amount), currency: depositCurrency } });
                if (r?.link) window.location.href = r.link;
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Unable to start payment");
              } finally {
                setFlwBusy(false);
              }
            }}
          >
            {flwBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Pay {depositCurrency} {amount ? Number(amount).toLocaleString() : "0"} with Flutterwave
          </Button>
        )}
      </div>

      <div className="space-y-3 rounded-3xl border border-white/25 bg-card/75 p-5 shadow-xl backdrop-blur-2xl ring-1 ring-inset ring-white/20">
        <h2 className="text-sm font-bold">Recent deposits</h2>
        {history.length === 0 ? (
          <p className="text-xs text-muted-foreground">No deposits yet.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {history.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-semibold">{r.reference}</p>
                  <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-success">+{fmtCurr(Number(r.amount), activeCurrency)}</p>
                  <span className="text-[10px] font-bold uppercase text-muted-foreground">{r.status}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const cls = s === "approved" || s === "completed" || s === "paid"
    ? "bg-success/15 text-success"
    : s === "rejected" || s === "failed" || s === "cancelled"
      ? "bg-destructive/15 text-destructive"
      : "bg-gold-soft text-gold";
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${cls}`}>{status}</span>;
}

export function RequestHistory({ rows, title }: { rows: Array<Record<string, unknown>>; title: string }) {
  return (
    <div className="space-y-3 rounded-3xl border border-white/25 bg-card/75 p-5 shadow-xl backdrop-blur-2xl">
      <h2 className="text-sm font-bold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No records yet.</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {rows.map((r, i) => (
            <li key={String(r.id ?? i)} className="flex items-center justify-between py-2.5 text-sm">
              <div>
                <p className="font-semibold">{String(r.reference ?? r.bank_name ?? "Request")}</p>
                <p className="text-xs text-muted-foreground">{r.created_at ? new Date(String(r.created_at)).toLocaleString() : ""}</p>
              </div>
              <div className="text-right">
                <p className="font-bold">{fmtCurr(Number(r.amount ?? 0))}</p>
                <StatusBadge status={String(r.status ?? "pending")} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}