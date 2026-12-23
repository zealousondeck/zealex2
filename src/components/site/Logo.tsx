import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { useAppSettings } from "@/lib/settings";

export function ZealexCoin({ className, christmasCap }: { className?: string; christmasCap?: boolean }) {
  const { data: settings } = useAppSettings();
  const pt = (settings?.provider_toggles ?? {}) as Record<string, unknown>;
  const showCap = christmasCap !== undefined ? christmasCap : pt.christmas_cap !== false;

  return (
    <svg viewBox="0 0 84 84" className={cn("overflow-visible", className)} aria-hidden="true">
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
        <linearGradient id="zx-hat" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#EF4444" />
          <stop offset="65%" stopColor="#DC2626" />
          <stop offset="100%" stopColor="#7F1D1D" />
        </linearGradient>
      </defs>

      <g transform={showCap ? "translate(16, 16)" : "translate(10, 10)"}>
        <circle cx="32" cy="32" r="30" fill="url(#zx-coin)" />
        <circle cx="32" cy="32" r="30" fill="none" stroke="url(#zx-rim)" strokeWidth="2.2" />
        <circle cx="32" cy="32" r="25" fill="none" stroke="#00000028" strokeWidth="1" />
        <rect x="26" y="8" width="3.2" height="48" rx="1" fill="#1A120A" />
        <rect x="34.8" y="8" width="3.2" height="48" rx="1" fill="#1A120A" />
        <path d="M20 20 H44 L24 44 H44" fill="none" stroke="#1A120A" strokeWidth="6" strokeLinecap="square" strokeLinejoin="miter" />
      </g>

      {showCap && (
        <g>
          <path
            d="M54 20 C44 4, 18 4, 10 26 C6 36, 7 44, 11 49 L22 44 C20 35, 29 22, 50 22 Z"
            fill="url(#zx-hat)"
          />
          <path
            d="M14 43 C15 26, 31 14, 53 16 C56 16.5, 57 22, 53 23 C35 22, 23 31, 22 45 C21.5 49, 13.5 48, 14 43 Z"
            fill="#FFFFFF"
            stroke="#E5E7EB"
            strokeWidth="1"
          />
          <circle cx="10" cy="51" r="6.8" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="1" />
        </g>
      )}
    </svg>
  );
}

export function Logo({ className, invert = false }: { className?: string; invert?: boolean }) {
  return (
    <Link to="/" className={cn("group inline-flex items-center gap-2", className)}>
      <ZealexCoin className="h-11 w-11 shrink-0 drop-shadow-sm transition-transform group-hover:rotate-6" />
      <span className={cn("font-display text-lg font-extrabold tracking-tight", invert ? "text-ink-foreground" : "text-foreground")}>
        Zealex
      </span>
    </Link>
  );
}