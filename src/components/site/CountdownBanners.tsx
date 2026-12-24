import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Rocket, Wrench, Sparkles, ArrowRight, X } from "lucide-react";
import { useAppSettings } from "@/lib/settings";
import { ZealexCoin } from "@/components/site/Logo";
import { Button } from "@/components/ui/button";

function formatRemaining(targetIso: string) {
  const diff = new Date(targetIso).getTime() - Date.now();
  if (Number.isNaN(diff) || diff <= 0) return null;
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  return { days, hours, minutes, seconds };
}

export function LaunchCountdownBanner() {
  const { data: settings } = useAppSettings();
  const pt = (settings?.provider_toggles ?? {}) as Record<string, unknown>;
  const enabled = pt.launch_countdown_enabled !== false;
  const target = String(pt.launch_countdown_target || "2026-12-25T00:00:00+01:00");
  const [left, setLeft] = useState(() => formatRemaining(target));
  const [showLivePopup, setShowLivePopup] = useState(false);

  useEffect(() => {
    const check = () => {
      const rem = formatRemaining(target);
      setLeft(rem);
      const targetMs = new Date(target).getTime();
      const elapsed = Date.now() - targetMs;
      if (enabled && !rem && !Number.isNaN(targetMs) && elapsed >= 0 && elapsed < 24 * 3600 * 1000) {
        const key = `zealex_live_celebrated_${target}`;
        if (typeof window !== "undefined" && !window.localStorage.getItem(key)) {
          window.localStorage.setItem(key, "1");
          setShowLivePopup(true);
        }
      }
    };
    check();
    const timer = window.setInterval(check, 1000);
    return () => window.clearInterval(timer);
  }, [target, enabled]);

  return (
    <>
      {enabled && left && (
        <div className="mx-3 mt-2 rounded-full border border-gold/40 bg-ink px-4 py-2 text-center text-xs text-ink-foreground shadow-soft">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-2 sm:gap-3">
            <span className="inline-flex items-center gap-1.5 font-bold text-gold">
              <Rocket className="h-3.5 w-3.5" /> Official Live Launch Countdown:
            </span>
            <div className="inline-flex items-center gap-1.5 font-mono font-extrabold">
              <span className="rounded-lg bg-white/10 px-2 py-0.5">{left.days}d</span>
              <span className="rounded-lg bg-white/10 px-2 py-0.5">{String(left.hours).padStart(2, "0")}h</span>
              <span className="rounded-lg bg-white/10 px-2 py-0.5">{String(left.minutes).padStart(2, "0")}m</span>
              <span className="rounded-lg bg-gold px-2 py-0.5 text-gold-foreground">{String(left.seconds).padStart(2, "0")}s</span>
            </div>
          </div>
        </div>
      )}

      {showLivePopup && (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-black/75 p-4 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-gold/50 bg-ink p-7 text-center text-ink-foreground shadow-2xl">
            <button
              type="button"
              aria-label="Close launch popup"
              onClick={() => setShowLivePopup(false)}
              className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-ink-foreground/70 hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="mx-auto flex justify-center">
              <ZealexCoin className="h-20 w-20 drop-shadow-lg" />
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gold/20 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-gold">
              <Sparkles className="h-3.5 w-3.5" /> Official Launch
            </div>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white">
              Hurray! We&apos;re Live!
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-foreground/80">
              Zealex Exchange is officially open for instant Gift Card &amp; Crypto trading, Bills, Travel eSIMs, and Virtual Dollar Cards.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <Button variant="gold" size="lg" className="w-full font-bold" asChild onClick={() => setShowLivePopup(false)}>
                <Link to="/auth">
                  Start Trading Now <ArrowRight className="ml-1.5 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function MaintenanceCountdownNotice() {
  const { data: settings } = useAppSettings();
  const isMaintenance = Boolean(settings?.maintenance_mode);
  const pt = (settings?.provider_toggles ?? {}) as Record<string, unknown>;
  const eta = String(pt.maintenance_end_at || "");
  const [left, setLeft] = useState(() => (eta ? formatRemaining(eta) : null));

  useEffect(() => {
    if (!eta) { setLeft(null); return; }
    setLeft(formatRemaining(eta));
    const timer = window.setInterval(() => setLeft(formatRemaining(eta)), 1000);
    return () => window.clearInterval(timer);
  }, [eta]);

  if (!isMaintenance) return null;

  return (
    <div role="status" className="border-b border-gold/40 bg-gold-soft px-4 py-2.5 text-center text-xs font-bold text-foreground sm:text-sm">
      <span className="inline-flex flex-wrap items-center justify-center gap-2">
        <Wrench className="h-4 w-4 text-gold" />
        <span>Scheduled Maintenance Active: Some trading or payout services may be temporarily paused.</span>
        {left && (
          <span className="rounded-full bg-ink px-3 py-0.5 font-mono text-xs text-gold">
            Est. Resume: {left.days > 0 ? `${left.days}d ` : ""}{String(left.hours).padStart(2, "0")}h {String(left.minutes).padStart(2, "0")}m {String(left.seconds).padStart(2, "0")}s
          </span>
        )}
      </span>
    </div>
  );
}