import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { z } from "zod";
import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { useWallet, useTransactions } from "@/lib/dashboard-data";
import { nairaFormatter } from "@/lib/market-data";
import { Skeleton } from "@/components/ui/skeleton";
import { TransactionRow } from "./dashboard.index";

const searchSchema = z.object({
  action: z.enum(["deposit", "withdraw"]).optional(),
});

export const Route = createFileRoute("/_authenticated/dashboard/wallet")({
  validateSearch: searchSchema,
  component: UnifiedWalletPage,
});

function UnifiedWalletPage() {
  const { action } = Route.useSearch();
  const navigate = useNavigate();
  const { data: wallet, isLoading: walletLoading } = useWallet();
  const { data: transactions, isLoading: txLoading } = useTransactions(50);

  useEffect(() => {
    if (action === "deposit") {
      navigate({ to: "/dashboard/deposit", replace: true });
    } else if (action === "withdraw") {
      navigate({ to: "/dashboard/withdraw", replace: true });
    }
  }, [action, navigate]);

  const fundingHistory = (transactions ?? []).filter(
    (tx) => tx.category === "deposit" || tx.category === "withdrawal",
  );

  return (
    <div className="space-y-8">
      <div className="rounded-3xl bg-ink p-6 text-ink-foreground shadow-card sm:p-8">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-foreground/70">
          <Wallet className="h-4 w-4 text-gold" /> Available Wallet Balance
        </div>
        <div className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          {walletLoading ? (
            <Skeleton className="h-10 w-44 bg-white/10" />
          ) : (
            nairaFormatter.format(wallet?.balance ?? 0)
          )}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Link
            to="/dashboard/deposit"
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gold px-4 py-3 text-sm font-bold text-gold-foreground shadow-gold transition-colors hover:brightness-105"
          >
            <ArrowDownLeft className="h-4 w-4" /> Deposit
          </Link>
          <Link
            to="/dashboard/withdraw"
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-ink-foreground/20 bg-ink-foreground/10 px-4 py-3 text-sm font-bold text-ink-foreground transition-colors hover:bg-ink-foreground/15"
          >
            <ArrowUpRight className="h-4 w-4" /> Withdraw
          </Link>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Deposit &amp; Withdrawal History
        </h2>
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
          {txLoading ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : fundingHistory.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No deposits or withdrawals yet. Fund your wallet to get started.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {fundingHistory.map((tx) => (
                <TransactionRow key={tx.id} tx={tx} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}