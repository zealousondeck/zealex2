import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FileText, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { useAuditLogs } from "@/lib/admin-data";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/admin/audit")({ component: AdminAuditPage });

function AdminAuditPage() {
  const { data: logs, isLoading } = useAuditLogs();
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);
  const [copied, setCopied] = useState(false);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Audit log</h1>
        <p className="mt-1 text-sm text-muted-foreground">Click any log entry to inspect the full provider error, stack trace, or payload.</p>
      </header>
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
        {isLoading ? <div className="space-y-3 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div> : (logs ?? []).length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-12 text-center"><FileText className="h-6 w-6 text-muted-foreground" /><p className="font-semibold">No audit entries yet</p></div>
        ) : (
          <ul className="divide-y divide-border">
            {(logs ?? []).map((l) => (
              <li key={l.id}>
                <button type="button" onClick={() => setSelected(l as unknown as Record<string, unknown>)} className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-sm transition-colors hover:bg-secondary/50">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-foreground">{l.action}</p>
                    <p className="truncate text-xs text-muted-foreground">{l.entity ?? ""} · {typeof l.details === "object" && l.details !== null ? JSON.stringify(l.details) : ""}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="text-xs font-semibold text-gold">Inspect</span>
                    <p className="text-[11px] text-muted-foreground">{new Date(l.created_at).toLocaleString("en-NG", { dateStyle: "short", timeStyle: "short" })}</p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between pr-6">
              <span>{String(selected?.action ?? "Audit Log Details")}</span>
              <Button type="button" size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(JSON.stringify(selected, null, 2)); setCopied(true); toast.success("Log copied"); setTimeout(() => setCopied(false), 1500); }}>
                {copied ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />} Copy JSON
              </Button>
            </DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-3 text-sm">
              <div className="grid gap-2 rounded-xl border border-border bg-secondary/40 p-3 text-xs sm:grid-cols-2">
                <div><span className="text-muted-foreground">Entity:</span> <span className="font-semibold">{String(selected.entity ?? "—")}</span></div>
                <div><span className="text-muted-foreground">Timestamp:</span> <span className="font-semibold">{new Date(String(selected.created_at)).toLocaleString()}</span></div>
              </div>
              <pre className="max-h-96 overflow-auto rounded-xl border border-border bg-ink p-4 font-mono text-xs text-ink-foreground whitespace-pre-wrap break-all">{JSON.stringify(selected.details ?? selected, null, 2)}</pre>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}