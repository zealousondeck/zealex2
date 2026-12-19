import { useEffect, useState } from "react";
import { Sparkles, ArrowRight, X, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const STEPS = [
  {
    title: "Hi, I'm Janet! Welcome to Zealex Exchange",
    body: "Let Janet guide you through Zealex Exchange and its services. In under 30 seconds, you'll see how to fund your wallet, trade Crypto & Gift Cards, and earn ₦3,000 per referral.",
  },
  {
    title: "1. Multi-Currency Wallet (Deposit & Withdraw)",
    body: "Use Deposit & Withdraw on your Available Balance card to fund via Paystack (Naira) or Flutterwave (NGN, GHS, KES, ZAR, XOF) and cash out directly to verified bank or Mobile Money accounts.",
  },
  {
    title: "2. Instant Crypto & Gift Card Trading",
    body: "Tap Crypto or Gift Cards to buy or sell at live market rates—or lock your preferred target price with Auto-Rate Target Lock so Zealex executes automatically.",
  },
  {
    title: "3. Virtual Dollar Cards, Bills & Travel eSIMs",
    body: "Open Services to issue USD Visa/Mastercard virtual cards, buy airtime & data, pay electricity/TV bills, or activate global travel eSIMs.",
  },
  {
    title: "4. Refer & Earn ₦3,000 Per Active Friend",
    body: "Share your unique referral link under Rewards / Refer & Earn. Every friend who signs up with your link and completes a transaction earns you an instant ₦3,000 wallet bonus!",
  },
];

export function JanetTour() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.localStorage.getItem("zealex_janet_tour_seen")) {
      const t = window.setTimeout(() => setOpen(true), 900);
      return () => window.clearTimeout(t);
    }
  }, []);

  useEffect(() => {
    const start = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener("zealex:start-janet-tour", start);
    return () => window.removeEventListener("zealex:start-janet-tour", start);
  }, []);

  function finish() {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("zealex_janet_tour_seen", "true");
    }
    setOpen(false);
  }

  if (!open) return null;
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center">
      <div className="liquid-glass relative w-full max-w-md space-y-4 rounded-3xl p-6 shadow-2xl">
        <button type="button" onClick={finish} aria-label="Close tour" className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full bg-secondary/80 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gold text-gold-foreground shadow-gold">
            <Sparkles className="h-6 w-6" />
          </span>
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-gold">Janet · Zealex Tour Guide ({step + 1}/{STEPS.length})</span>
            <h2 className="font-display text-lg font-extrabold leading-snug">{current.title}</h2>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-muted-foreground">{current.body}</p>

        <div className="flex items-center justify-between pt-2">
          <div className="flex gap-1.5">
            {STEPS.map((_, i) => (
              <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? "w-6 bg-gold" : "w-1.5 bg-muted-foreground/30"}`} />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={() => setStep((s) => s - 1)}>
                Back
              </Button>
            )}
            <Button type="button" variant="gold" size="sm" className="rounded-full px-5 font-bold" onClick={() => (isLast ? finish() : setStep((s) => s + 1))}>
              {isLast ? <><CheckCircle2 className="mr-1.5 h-4 w-4" /> Get Started</> : <>Next <ArrowRight className="ml-1.5 h-4 w-4" /></>}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}