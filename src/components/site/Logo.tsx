import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { useAppSettings } from "@/lib/settings";

export function ZealexCoin({ className, christmasCap }: { className?: string; christmasCap?: boolean }) {
  const { data: settings } = useAppSettings();
  const pt = (settings?.provider_toggles ?? {}) as Record<string, unknown>;
  const showCap = christmasCap !== undefined ? christmasCap : pt.christmas_cap !== false;

  return (
    <svg viewBox="0 0 92 92" className={cn("overflow-visible", className)} aria-hidden="true">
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
          <stop offset="0%" stopColor="#F87171" />
          <stop offset="35%" stopColor="#DC2626" />
          <stop offset="100%" stopColor="#7F1D1D" />
        </linearGradient>
      </defs>

      <g transform={showCap ? "translate(22, 22)" : "translate(14, 14)"}>
        <circle cx="32" cy="32" r="30" fill="url(#zx-coin)" />
        <circle cx="32" cy="32" r="30" fill="none" stroke="url(#zx-rim)" strokeWidth="2.4" />
        <circle cx="32" cy="32" r="25" fill="none" stroke="#00000028" strokeWidth="1" />
        <rect x="26" y="8" width="3.4" height="48" rx="1" fill="#1A120A" />
        <rect x="34.8" y="8" width="3.4" height="48" rx="1" fill="#1A120A" />
        <path d="M20 20 H44 L24 44 H44" fill="none" stroke="#1A120A" strokeWidth="6.2" strokeLinecap="square" strokeLinejoin="miter" />
      </g>

      {showCap && (
        <g>
          {/* Full, Bold Velvet Red Santa Cap */}
          <path
            d="M66 25 C54 1, 18 0, 7 28 C2 41, 3 52, 9 59 L25 52 C22 39, 34 24, 62 27 Z"
            fill="url(#zx-hat)"
            stroke="#7F1D1D"
            strokeWidth="1"
          />
          {/* Thick Fluffy White Fur Trim */}
          <path
            d="M14 51 C16 28, 36 14, 64 18 C69 19, 70 27, 64 28 C41 26, 26 38, 25 54 C24 60, 13.5 58, 14 51 Z"
            fill="#FFFFFF"
            stroke="#D1D5DB"
            strokeWidth="1.2"
          />
          {/* Large White Pom-Pom Hanging on Bottom-Left */}
          <circle cx="9" cy="61" r="9.5" fill="#FFFFFF" stroke="#D1D5DB" strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
}

export function Logo({ className, invert = false }: { className?: string; invert?: boolean }) {
  return (
    <Link to="/" className={cn("group inline-flex items-center gap-2", className)}>
      <ZealexCoin className="h-12 w-12 shrink-0 drop-shadow-md transition-transform group-hover:rotate-6" />
      <span className={cn("font-display text-lg font-extrabold tracking-tight", invert ? "text-ink-foreground" : "text-foreground")}>
        Zealex
      </span>
    </Link>
  );
}