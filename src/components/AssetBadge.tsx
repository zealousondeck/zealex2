import { cn } from "@/lib/utils";

const ASSET_STYLES: Record<string, { bg: string; fg: string; label: string }> = {
  BTC: { bg: "bg-[#F7931A]", fg: "text-white", label: "₿" },
  BITCOIN: { bg: "bg-[#F7931A]", fg: "text-white", label: "₿" },
  ETH: { bg: "bg-[#627EEA]", fg: "text-white", label: "Ξ" },
  ETHEREUM: { bg: "bg-[#627EEA]", fg: "text-white", label: "Ξ" },
  USDT: { bg: "bg-[#26A17B]", fg: "text-white", label: "₮" },
  TETHER: { bg: "bg-[#26A17B]", fg: "text-white", label: "₮" },
  BNB: { bg: "bg-[#F3BA2F]", fg: "text-black", label: "B" },
  SOL: { bg: "bg-[#14F195]", fg: "text-black", label: "S" },
  SOLANA: { bg: "bg-[#14F195]", fg: "text-black", label: "S" },
  LTC: { bg: "bg-[#345D9D]", fg: "text-white", label: "Ł" },
  DOGE: { bg: "bg-[#C2A633]", fg: "text-white", label: "Ð" },
  AMAZON: { bg: "bg-[#FF9900]", fg: "text-black", label: "a" },
  APPLE: { bg: "bg-[#111111]", fg: "text-white", label: "" },
  ITUNES: { bg: "bg-[#FA243C]", fg: "text-white", label: "♪" },
  STEAM: { bg: "bg-[#1B2838]", fg: "text-white", label: "S" },
  "GOOGLE PLAY": { bg: "bg-[#01875F]", fg: "text-white", label: "▶" },
  SEPHORA: { bg: "bg-[#000000]", fg: "text-white", label: "S" },
  "RAZER GOLD": { bg: "bg-[#44D62C]", fg: "text-black", label: "R" },
  VISA: { bg: "bg-[#1A1F71]", fg: "text-white", label: "V" },
  WALMART: { bg: "bg-[#0071CE]", fg: "text-white", label: "W" },
  EBAY: { bg: "bg-[#E53238]", fg: "text-white", label: "e" },
  XBOX: { bg: "bg-[#107C10]", fg: "text-white", label: "X" },
  PLAYSTATION: { bg: "bg-[#003791]", fg: "text-white", label: "P" },
};

export function AssetBadge({ name, className }: { name: string; className?: string }) {
  const key = (name || "").trim().toUpperCase();
  const match =
    ASSET_STYLES[key] ??
    Object.entries(ASSET_STYLES).find(([k]) => key.includes(k))?.[1] ?? {
      bg: "bg-gold",
      fg: "text-gold-foreground",
      label: key.slice(0, 2) || "Z",
    };

  return (
    <span
      className={cn(
        "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold shadow-xs",
        match.bg,
        match.fg,
        className,
      )}
      aria-hidden="true"
    >
      {match.label}
    </span>
  );
}