import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Sparkles, ArrowRight, X, CheckCircle2, Bitcoin, Gift, ArrowDownLeft, CreditCard, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";

const STEPS = [
  {
    title: "Hi! I'm Janet — What would you like to do today?",
    body: "Let Janet guide you through Zealex Exchange and its services! Pick an action below to jump straight in, or click Next for a 20-second tour.",
  },
  {
    title: "1. Multi-Currency Wallet (Deposit & Withdraw)",
    body: "Fund your wallet in NGN, GHS, KES, ZAR, or XOF via Paystack or Flutterwave, and withdraw directly to verified bank or Mobile Money accounts.",
  },
  {
    title: "2. Instant Crypto & Gift Card Trading",
    body: "Buy or sell BTC, ETH, USDT, SOL, and popular gift cards at live rates—protected by your personal 4-digit Transaction PIN.",
  },
  {
    title: "3. Virtual Dollar Cards, Bills & Travel eSIMs",
    body: "Create USD Visa/Mastercard virtual cards, top up airtime/data, pay electricity & TV bills, or activate global travel eSIMs.",
  },
  {
    title: "4. Refer & Earn ₦3,000 Per Active Friend",
    body: "Share your referral link under Referrals. Every friend who signs up with your link and completes a transaction earns you an instant ₦3,000 wallet bonus!",
  },
];

export function JanetTour() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    supabase.auth.getUser().then(({ data }) => {
      const uid = data.user?.id || "guest";
      if (!window.localStorage.getItem(`zealex_janet_tour_seen_${uid}`)) {
        window.setTimeout(() => setOpen(true), 150);
      }
    });
  }, []);

  useEffect(() => {
    const openTour = () => { setStep(0); setOpen(true); };
    window.addEventListener("zealex:start-janet-tour", openTour);
    return () => window.removeEventListener("zealex:start-janet-tour", openTour);
  }, []);

  function closeTour() {
    if (typeof window !== "undefined") { supabase.auth.getUser().then(({ data }) => { window.localStorage.setItem(`zealex_janet_tour_seen_${data.user?.id || "guest"}`, "true"); }); }
    setOpen(false);
  }

  function jumpTo(path: string, search?: Record<string, string>) {
    closeTour();
    void navigate({ to: path as never, search: search as never });
  }

  if (!open) return null;
  const item = STEPS[step];
  const isFinal = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center">
      <div className="liquid-glass relative w-full max-w-md space-y-4 rounded-3xl p-6 shadow-2xl">
        <button type="button" onClick={closeTour} aria-label="Close tour" className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full bg-secondary/80 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gold text-gold-foreground shadow-gold">
            <Sparkles className="h-6 w-6" />
          </span>
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-gold">Janet · Zealex Guide ({step + 1}/{STEPS.length})</span>
            <h2 className="font-display text-lg font-extrabold leading-snug">{item.title}</h2>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-muted-foreground">{item.body}</p>

        {step === 0 && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button type="button" onClick={() => jumpTo("/dashboard/deposit")} className="flex items-center gap-2 rounded-2xl border border-white/25 bg-secondary/70 px-3 py-2.5 text-xs font-bold hover:border-gold"><ArrowDownLeft className="h-4 w-4 text-gold" /> Deposit Funds</button>
            <button type="button" onClick={() => jumpTo("/dashboard/exchange", { tab: "crypto", mode: "sell" })} className="flex items-center gap-2 rounded-2xl border border-white/25 bg-secondary/70 px-3 py-2.5 text-xs font-bold hover:border-gold"><Bitcoin className="h-4 w-4 text-gold" /> Trade Crypto</button>
            <button type="button" onClick={() => jumpTo("/dashboard/exchange", { tab: "giftcard", mode: "sell" })} className="flex items-center gap-2 rounded-2xl border border-white/25 bg-secondary/70 px-3 py-2.5 text-xs font-bold hover:border-gold"><Gift className="h-4 w-4 text-gold" /> Sell Gift Card</button>
            <button type="button" onClick={() => jumpTo("/dashboard/cards")} className="flex items-center gap-2 rounded-2xl border border-white/25 bg-secondary/70 px-3 py-2.5 text-xs font-bold hover:border-gold"><CreditCard className="h-4 w-4 text-gold" /> Virtual Card</button>
            <button type="button" onClick={() => jumpTo("/dashboard/bills")} className="col-span-2 flex items-center justify-center gap-2 rounded-2xl border border-white/25 bg-secondary/70 px-3 py-2.5 text-xs font-bold hover:border-gold"><Receipt className="h-4 w-4 text-gold" /> Pay Bills / Airtime / Travel eSIM</button>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <div className="flex gap-1.5">
            {STEPS.map((_, idx) => (
              <span key={idx} className={`h-1.5 rounded-full transition-all ${idx === step ? "w-6 bg-gold" : "w-1.5 bg-muted-foreground/30"}`} />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={() => setStep((prev) => prev - 1)}>Back</Button>
            )}
            <Button type="button" variant="gold" size="sm" className="rounded-full px-5 font-bold" onClick={() => (isFinal ? closeTour() : setStep((prev) => prev + 1))}>
              {isFinal ? <><CheckCircle2 className="mr-1.5 h-4 w-4" /> Finish</> : <>Next <ArrowRight className="ml-1.5 h-4 w-4" /></>}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}