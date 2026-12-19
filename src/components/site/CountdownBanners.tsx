import { useEffect, useState } from "react";
import { Rocket, Wrench } from "lucide-react";
import { useAppSettings } from "@/lib/settings";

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
  const target = String(pt.launch_countdown_target || "2026-12-25T00:00:00Z");
  const [left, setLeft] = useState(() => formatRemaining(target));

  useEffect(() => {
    setLeft(formatRemaining(target));
    const timer = window.setInterval(() => setLeft(formatRemaining(target)), 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  if (!enabled || !left) return null;

  return (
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