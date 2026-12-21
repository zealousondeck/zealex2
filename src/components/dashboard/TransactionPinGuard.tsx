import { useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function useTransactionPin() {
  const [open, setOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [checking, setChecking] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void | Promise<void>) | null>(null);

  async function requirePin(action: () => void | Promise<void>) {
    const { data: hasPin } = await (supabase as any).rpc("has_user_tx_pin");
    if (!hasPin) {
      toast.error("Please set your 4-digit Transaction PIN in Profile before transacting.");
      return;
    }
    setPinInput("");
    setPendingAction(() => action);
    setOpen(true);
  }

  async function confirmPin(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinInput.trim())) {
      toast.error("Enter a valid 4-digit PIN");
      return;
    }
    setChecking(true);
    try {
      const { data: valid } = await (supabase as any).rpc("verify_user_tx_pin", { _pin: pinInput.trim() });
      if (!valid) {
        toast.error("Incorrect 4-digit Transaction PIN");
        return;
      }
      setOpen(false);
      setPinInput("");
      if (pendingAction) await pendingAction();
    } finally {
      setChecking(false);
    }
  }

  const PinModal = open ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <form onSubmit={confirmPin} className="liquid-glass w-full max-w-sm space-y-4 rounded-3xl p-6 text-center shadow-2xl">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-gold-soft text-gold">
          <Lock className="h-6 w-6" />
        </span>
        <div>
          <h3 className="font-display text-lg font-extrabold">Enter 4-Digit Transaction PIN</h3>
          <p className="mt-1 text-xs text-muted-foreground">Authorize this transaction securely with your personal PIN.</p>
        </div>
        <Input
          type="password"
          inputMode="numeric"
          maxLength={4}
          pattern="\d{4}"
          required
          autoFocus
          value={pinInput}
          onChange={(e) => setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
          placeholder="••••"
          className="text-center font-mono text-2xl tracking-[0.6em]"
        />
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="w-full rounded-full" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="submit" variant="gold" className="w-full rounded-full font-bold" disabled={checking}>
            <ShieldCheck className="mr-1.5 h-4 w-4" /> {checking ? "Verifying..." : "Authorize"}
          </Button>
        </div>
        <Link to="/dashboard/profile" onClick={() => setOpen(false)} className="block text-xs font-semibold text-gold hover:underline">
          Forgot PIN? Update in Profile
        </Link>
      </form>
    </div>
  ) : null;

  return { requirePin, PinModal };
}