import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { useAppSettings } from "@/lib/settings";

export function ZealexCoin({ className, christmasCap }: { className?: string; christmasCap?: boolean }) {
  const { data: settings } = useAppSettings();
  const pt = (settings?.provider_toggles ?? {}) as Record<string, unknown>;
  const showCap = christmasCap !== undefined ? christmasCap : pt.christmas_cap !== false;

  return (
    <svg viewBox="0 0 72 72" className={cn("overflow-visible", className)} aria-hidden="true">
      <defs>
        <linearGradient id="zx-coin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F5C860" />
          <stop offset="55%" stopColor="#D9A441" />
          <stop offset="100%" stopColor="#8A5A15" />
        </linearGradient>
        <linearGradient id="zx-rim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE7A1" />
          <stop offset="100%" stopColor="#7A4B0F" />
        </linearGradient>
        <linearGradient id="zx-hat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#EF4444" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
      </defs>
      {/* Main Gold Coin shifted slightly down-right so Santa Cap crowns the top cleanly */}
      <g transform={showCap ? "translate(4, 8)" : "translate(4, 4)"}>
        <circle cx="32" cy="32" r="29" fill="url(#zx-coin)" />
        <circle cx="32" cy="32" r="29" fill="none" stroke="url(#zx-rim)" strokeWidth="2" />
        <circle cx="32" cy="32" r="24" fill="none" stroke="#00000022" strokeWidth="1" />
        <rect x="26" y="9" width="3.2" height="46" rx="1" fill="#1A120A" />
        <rect x="34.8" y="9" width="3.2" height="46" rx="1" fill="#1A120A" />
        <path d="M20 20 H44 L24 44 H44" fill="none" stroke="#1A120A" strokeWidth="6" strokeLinecap="square" strokeLinejoin="miter" />
      </g>
      {showCap && (
        <g transform="translate(2, 0) rotate(-14 26 16)">
          {/* Velvet Red Santa Cap */}
          <path d="M10 20 C13 4, 34 -1, 48 10 C40 12, 35 16, 34 20 Z" fill="url(#zx-hat)" />
          {/* White Fluffy Pom-Pom */}
          <circle cx="50" cy="11" r="4.8" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="0.8" />
          {/* White Fur Trim */}
          <rect x="7" y="17.5" width="30" height="7" rx="3.5" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="0.8" />
        </g>
      )}
    </svg>
  );
}

export function Logo({ className, invert = false }: { className?: string; invert?: boolean }) {
  return (
    <Link to="/" className={cn("group inline-flex items-center gap-2", className)}>
      <ZealexCoin className="h-10 w-10 shrink-0 drop-shadow-sm transition-transform group-hover:rotate-6" />
      <span className={cn("font-display text-lg font-extrabold tracking-tight", invert ? "text-ink-foreground" : "text-foreground")}>
        Zealex
      </span>
    </Link>
  );
}