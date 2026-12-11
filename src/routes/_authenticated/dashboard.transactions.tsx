import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search, ReceiptText } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { StageTracker } from "@/components/dashboard/StageTracker";
import { ReceiptActions } from "@/components/dashboard/ReceiptActions";
import { StatusBadge } from "./dashboard.index";
import { useTransactions, type Transaction } from "@/lib/dashboard-data";
import { nairaFormatter } from "@/lib/market-data";

export const Route = createFileRoute("/_authenticated/dashboard/transactions")({
  component: TransactionHistoryPage,
});

type CategoryFilter = "all" | "crypto" | "giftcard" | "deposit" | "withdrawal" | "bill";
type StatusFilter = "all" | "pending" | "completed" | "failed";
const PAGE_SIZE = 20;

function TransactionHistoryPage() {
  const { data: transactions = [], isLoading, isError } = useTransactions();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<Transaction | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      const normalizedStatus =
        tx.status === "failed" || tx.status === "rejected" || tx.status === "cancelled"
          ? "failed"
          : tx.status === "completed" || tx.status === "paid"
            ? "completed"
            : "pending";
      const categoryMatches =
        category === "all" ||
        (category === "crypto" && tx.category === "crypto") ||
        (category === "giftcard" && tx.category === "giftcard") ||
        (category === "deposit" && tx.category === "deposit") ||
        (category === "withdrawal" && tx.category === "withdrawal") ||
        (category === "bill" && ["bill", "bills", "bill_payment"].includes(tx.category));
      return (
        categoryMatches &&
        (status === "all" || normalizedStatus === status) &&
        (!term || tx.reference.toLowerCase().includes(term))
      );
    });
  }, [category, search, status, transactions]);

  const rows = filtered.slice(0, visibleCount);
  const selectedTransaction = selected
    ? transactions.find((tx) => tx.id === selected.id) ?? selected
    : null;

  return (
    <section className="space-y-6">
      <header className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold-soft">
          <ReceiptText className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold">Transaction history</h1>
          <p className="text-sm text-muted-foreground">Track every wallet activity and trade.</p>
        </div>
      </header>

      <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
        <label className="relative sm:col-span-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="Search reference"
            aria-label="Search transaction reference"
            className="pl-9"
          />
        </label>
        <Select
          value={category}
          onValueChange={(value) => {
            setCategory(value as CategoryFilter);
            setVisibleCount(PAGE_SIZE);
          }}
        >
          <SelectTrigger aria-label="Filter by category"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            <SelectItem value="crypto">Crypto</SelectItem>
            <SelectItem value="giftcard">Gift Cards</SelectItem>
            <SelectItem value="deposit">Deposits</SelectItem>
            <SelectItem value="withdrawal">Withdrawals</SelectItem>
            <SelectItem value="bill">Bills</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={status}
          onValueChange={(value) => {
            setStatus(value as StatusFilter);
            setVisibleCount(PAGE_SIZE);
          }}
        >
          <SelectTrigger aria-label="Filter by status"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="failed">Failed / Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <p className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading transactions…
        </p>
      ) : isError ? (
        <p role="alert" className="rounded-2xl border border-destructive/30 bg-card p-6 text-sm text-destructive">
          Unable to load your transaction history.
        </p>
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          No transactions match these filters.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <ul className="divide-y divide-border">
            {rows.map((tx) => (
              <li key={tx.id}>
                <button
                  type="button"
                  onClick={() => setSelected(tx)}
                  className="w-full space-y-3 p-4 text-left transition-colors hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold"
                >
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold-soft">
                      <ReceiptText className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold capitalize">
                        {tx.type} {tx.asset || tx.category}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {tx.reference} · {new Date(tx.created_at).toLocaleString()}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-bold">{nairaFormatter.format(Number(tx.amount))}</span>
                      <StatusBadge status={tx.status} />
                    </span>
                  </div>
                  <StageTracker stage={tx.stage ?? "submitted"} status={tx.status} note={tx.reviewer_notes} compact />
                </button>
              </li>
            ))}
          </ul>
          {filtered.length > visibleCount && (
            <div className="border-t border-border p-4 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                className="text-sm font-semibold text-gold hover:underline"
              >
                Load more
              </button>
            </div>
          )}
        </div>
      )}

      <Dialog open={selectedTransaction !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="fixed inset-y-0 right-0 left-auto top-0 h-dvh w-full max-w-md translate-x-0 translate-y-0 overflow-y-auto rounded-none border-l border-border bg-background p-5 sm:p-6">
          {selectedTransaction && <TransactionDetails tx={selectedTransaction} />}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function TransactionDetails({ tx }: { tx: Transaction }) {
  const isDebit = tx.type === "buy" || tx.type === "withdraw" || tx.type === "bill";
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Receipt & status</p>
        <DialogTitle className="mt-1 text-xl font-bold capitalize">{tx.type} {tx.asset || tx.category}</DialogTitle>
      </header>
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="text-sm text-muted-foreground">Amount</p>
        <p className="mt-1 text-2xl font-extrabold">
          <span className={isDebit ? "" : "text-success"}>{isDebit ? "−" : "+"}</span>
          {nairaFormatter.format(Number(tx.amount))}
        </p>
      </div>
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex justify-between gap-3 text-sm">
          <span className="text-muted-foreground">Reference</span>
          <span className="break-all text-right font-mono font-semibold">{tx.reference}</span>
        </div>
        <div className="flex justify-between gap-3 text-sm">
          <span className="text-muted-foreground">Date</span>
          <span className="text-right">{new Date(tx.created_at).toLocaleString()}</span>
        </div>
        <div className="flex justify-between gap-3 text-sm">
          <span className="text-muted-foreground">Status</span>
          <StatusBadge status={tx.status} />
        </div>
      </div>
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-semibold">Progress</h2>
        <StageTracker stage={tx.stage ?? "submitted"} status={tx.status} note={tx.reviewer_notes} />
      </div>
      {tx.reviewer_notes && tx.status !== "failed" && tx.status !== "rejected" && (
        <div className="rounded-2xl border border-border bg-secondary/40 p-4">
          <h2 className="text-sm font-semibold">Reviewer note</h2>
          <p className="mt-1 text-sm text-muted-foreground">{tx.reviewer_notes}</p>
        </div>
      )}
      <ReceiptActions
        receipt={{
          title: `${tx.type} ${tx.asset || tx.category} receipt`,
          reference: tx.reference,
          status: tx.status,
          stage: tx.stage,
          note: tx.reviewer_notes,
          createdAt: tx.created_at,
          transactionType: `${tx.type} · ${tx.category}`,
          asset: tx.asset,
          amount: Number(tx.amount),
          currency: "NGN",
          quantity: tx.quantity,
          quantityLabel: tx.category === "giftcard" ? "Card value" : "Quantity",
        }}
      />
    </div>
  );
}
