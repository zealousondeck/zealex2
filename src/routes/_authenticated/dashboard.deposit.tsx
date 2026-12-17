import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowDownLeft, Loader2, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { StageTracker } from "@/components/dashboard/StageTracker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { nairaFormatter } from "@/lib/market-data";
import { ReceiptActions } from "@/components/dashboard/ReceiptActions";
import { PaystackButton, useVerifyDeposit } from "@/components/dashboard/PaystackButton";
import { useActiveCurrency, fmtCurr, type PaystackCurrency } from "@/lib/geo-wallets";
import { useServerFn } from "@tanstack/react-start";
import { initFlutterwaveDeposit } from "@/lib/flutterwave.functions";
import { clearAttempt, useDepositAttempts, type DepositAttempt } from "@/lib/deposit-attempts";

export const Route = createFileRoute("/_authenticated/dashboard/deposit")({
  component: DepositPage,
});

type DepositRow = {
  id: string;
  amount: number;
  currency: string;
  reference: string;
  stage: string;
  status: string;
  note: string | null;
  created_at: string;
  bank_name?: string | null;
  account_number?: string | null;
};

function DepositPage() {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState(""); const [activeCurrency, setActiveCurrency] = useActiveCurrency(); const [gateway, setGateway] = useState<"paystack" | "flutterwave">("paystack"); const [flwBusy, setFlwBusy] = useState(false); const startFlw = useServerFn(initFlutterwaveDeposit);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  const { data: history = [] } = useQuery({
    queryKey: ["deposits", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data } = await supabase
        .from("deposit_requests")
        .select("*")
        .order("created_at", { ascending: false });
      return (data ?? []) as DepositRow[];
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-success/10 text-success">
          <ArrowDownLeft className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold">Deposit</h1>
          <p className="text-sm text-muted-foreground">Fund your Zealex wallet instantly.</p>
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-gold/30 bg-gradient-to-br from-gold/5 to-transparent p-5">
        <div>
          <h2 className="text-base font-bold">Instant deposit</h2>
          <p className="text-xs text-muted-foreground">
            Pay with card, bank transfer, or USSD. Your wallet is credited automatically once the
            payment succeeds.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1"><button type="button" onClick={() => setGateway("paystack")} className={gateway === "paystack" ? "rounded-lg bg-gold py-1.5 text-xs font-bold text-gold-foreground" : "rounded-lg py-1.5 text-xs font-bold text-muted-foreground"}>Paystack</button><button type="button" onClick={() => setGateway("flutterwave")} className={gateway === "flutterwave" ? "rounded-lg bg-gold py-1.5 text-xs font-bold text-gold-foreground" : "rounded-lg py-1.5 text-xs font-bold text-muted-foreground"}>Flutterwave (NGN/GHS/KES/ZAR/XOF)</button></div>
        <div className="space-y-2">
          <div className="flex items-center justify-between"><Label htmlFor="pstk-amt">Amount ({activeCurrency})</Label><div className="inline-flex gap-1">{(["NGN", "GHS", "KES", "ZAR", "XOF"] as PaystackCurrency[]).map((c) => (<button key={c} type="button" onClick={() => setActiveCurrency(c)} className={c === activeCurrency ? "rounded bg-gold px-2 py-0.5 text-[10px] font-bold text-gold-foreground" : "rounded bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground"}>{c}</button>))}</div></div>
          <Input
            id="pstk-amt"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
          />
        </div>
        {gateway === "paystack" ? (<PaystackButton amount={Number(amount) || 0} currency={activeCurrency} onSuccess={() => { setAmount(""); queryClient.invalidateQueries({ queryKey: ["deposits"] }); queryClient.invalidateQueries({ queryKey: ["wallet"] }); queryClient.invalidateQueries({ queryKey: ["notifications"] }); queryClient.invalidateQueries({ queryKey: ["transactions"] }); }} />) : (<Button type="button" variant="gold" className="w-full font-bold" disabled={flwBusy || !(Number(amount) > 0)} onClick={async () => { setFlwBusy(true); try { const r = await startFlw({ data: { amount: Number(amount), currency: activeCurrency } }); if (r?.link) window.location.href = r.link; } catch (e) { toast.error(e instanceof Error ? e.message : "Unable to start payment"); } finally { setFlwBusy(false); } }}>{flwBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Pay {activeCurrency} {amount ? Number(amount).toLocaleString() : "0"} with Flutterwave</Button>)}
      </div>

      <PendingAttempts userId={userId} databaseRows={history} />

      <RequestHistory rows={history} title="Deposit history" />
    </div>
  );
}

/**
 * Unconfirmed checkout attempts. Nothing here verifies automatically — the
 * user decides when to re-check a payment, and every check is idempotent.
 */
function PendingAttempts({
  userId,
  databaseRows,
}: {
  userId: string | null;
  databaseRows: DepositRow[];
}) {
  const localAttempts = useDepositAttempts(userId);
  const databaseAttempts: DepositAttempt[] = databaseRows
    .filter((row) => row.status === "pending" && row.stage !== "paid")
    .slice(0, 20)
    .map((row) => ({
      reference: row.reference,
      amount: Number(row.amount),
      createdAt: row.created_at,
      status: "pending",
    }));
  const attempts = [
    ...databaseAttempts,
    ...localAttempts.filter(
      (local) => !databaseAttempts.some((row) => row.reference === local.reference),
    ),
  ];
  const queryClient = useQueryClient();
  const verifyDeposit = useVerifyDeposit();
  const [checking, setChecking] = useState<string | null>(null);

  if (attempts.length === 0) return null;

  async function check(a: DepositAttempt) {
    setChecking(a.reference);
    try {
      if (!userId) return;
      const res = await verifyDeposit(userId, a.reference, a.amount);
      if (res.ok) {
        toast.success(res.duplicate ? "Already credited" : "Deposit credited to your wallet");
        queryClient.invalidateQueries({ queryKey: ["deposits"] });
        queryClient.invalidateQueries({ queryKey: ["wallet"] });
        queryClient.invalidateQueries({ queryKey: ["transactions"] });
        queryClient.invalidateQueries({ queryKey: ["notifications"] });
      } else {
        toast.error(res.message);
      }
    } finally {
      setChecking(null);
    }
  }

  return (
    <div>
      <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">
        Unconfirmed payments
      </h2>
      <ul className="space-y-3">
        {attempts.map((a) => (
          <li
            key={a.reference}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4"
          >
            <div className="min-w-0">
              <p className="font-bold">{nairaFormatter.format(a.amount)}</p>
              <p className="truncate text-xs text-muted-foreground">
                Ref {a.reference} · {new Date(a.createdAt).toLocaleString()}
              </p>
              {a.reason && <p className="mt-1 text-xs text-destructive">{a.reason}</p>}
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={a.status} />
              <Button
                size="sm"
                variant="outline"
                onClick={() => check(a)}
                disabled={checking === a.reference}
              >
                {checking === a.reference ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="mr-2 h-4 w-4" />
                )}
                Check payment status
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Dismiss"
                onClick={() => userId && clearAttempt(userId, a.reference)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  pending: { label: "Pending", className: "bg-secondary text-muted-foreground" },
  processing: { label: "Processing", className: "bg-gold-soft text-foreground" },
  approved: { label: "Processing", className: "bg-gold-soft text-foreground" },
  completed: { label: "Completed", className: "bg-success/10 text-success" },
  paid: { label: "Completed", className: "bg-success/10 text-success" },
  failed: { label: "Failed", className: "bg-destructive/10 text-destructive" },
  rejected: { label: "Failed", className: "bg-destructive/10 text-destructive" },
  cancelled: { label: "Failed", className: "bg-destructive/10 text-destructive" },
};

export function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_STYLES[(status ?? "").toLowerCase()] ?? {
    label: status || "Pending",
    className: "bg-secondary text-muted-foreground",
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${meta.className}`}>
      {meta.label}
    </span>
  );
}

export function RequestHistory({ rows, title }: { rows: DepositRow[]; title: string }) {
  return (
    <div>
      <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">
        {title}
      </h2>
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          No requests yet.
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold">{nairaFormatter.format(Number(r.amount))}</p>
                  <p className="text-xs text-muted-foreground">
                    Ref {r.reference} · {new Date(r.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={r.status} />
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase">
                    {r.stage.replace("_", " ")}
                  </span>
                  <ReceiptActions
                    receipt={{
                      title: `${title.replace(/ history$/i, "")} receipt`,
                      reference: r.reference,
                      status: r.status,
                      createdAt: r.created_at,
                      transactionType: title.replace(/ history$/i, ""),
                      asset: title.toLowerCase().includes("withdraw") ? "Bank transfer" : "Naira wallet",
                      amount: Number(r.amount),
                      currency: r.currency,
                      bankName: r.bank_name,
                      accountNumber: r.account_number,
                    }}
                  />
                </div>
              </div>
              <StageTracker stage={r.stage} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
