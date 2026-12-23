import { cn } from "@/lib/utils";

const ASSET_STYLES: Record<string, { bg: string; fg: string; label: string }> = {
  BTC: { bg: "bg-[#F7931A]", fg: "text-white", label: "₿" },
  BITCOIN: { bg: "bg-[#F7931A]", fg: "text-white", label: "₿" },
  ETH: { bg: "bg-[#627EEA]", fg: "text-white", label: "Ξ" },
  ETHEREUM: { bg: "bg-[#627EEA]", fg: "text-white", label: "Ξ" },
  USDT: { bg: "bg-[#26A17B]", fg: "text-white", label: "₮" },
  TETHER: { bg: "bg-[#26A17B]", fg: "text-white", label: "₮" },
  USDC: { bg: "bg-[#2775CA]", fg: "text-white", label: "$" },
  BNB: { bg: "bg-[#F3BA2F]", fg: "text-black", label: "B" },
  SOL: { bg: "bg-[#14F195]", fg: "text-black", label: "S" },
  SOLANA: { bg: "bg-[#14F195]", fg: "text-black", label: "S" },
  LTC: { bg: "bg-[#345D9D]", fg: "text-white", label: "Ł" },
  DOGE: { bg: "bg-[#C2A633]", fg: "text-white", label: "Ð" },
  TRX: { bg: "bg-[#FF0013]", fg: "text-white", label: "T" },
  AMAZON: { bg: "bg-[#FF9900]", fg: "text-black", label: "a" },
  APPLE: { bg: "bg-[#111111]", fg: "text-white", label: "A" },
  ITUNES: { bg: "bg-[#FA243C]", fg: "text-white", label: "♪" },
  STEAM: { bg: "bg-[#1B2838]", fg: "text-white", label: "ST" },
  "GOOGLE PLAY": { bg: "bg-[#01875F]", fg: "text-white", label: "▶" },
  GOOGLE: { bg: "bg-[#4285F4]", fg: "text-white", label: "G" },
  SEPHORA: { bg: "bg-[#000000]", fg: "text-white", label: "SE" },
  "RAZER GOLD": { bg: "bg-[#44D62C]", fg: "text-black", label: "RZ" },
  RAZER: { bg: "bg-[#44D62C]", fg: "text-black", label: "RZ" },
  VISA: { bg: "bg-[#1A1F71]", fg: "text-white", label: "V" },
  MASTERCARD: { bg: "bg-[#EB001B]", fg: "text-white", label: "MC" },
  AMEX: { bg: "bg-[#006FCF]", fg: "text-white", label: "AX" },
  VANILLA: { bg: "bg-[#1E3A8A]", fg: "text-white", label: "VN" },
  WALMART: { bg: "bg-[#0071CE]", fg: "text-white", label: "W" },
  EBAY: { bg: "bg-[#E53238]", fg: "text-white", label: "eB" },
  XBOX: { bg: "bg-[#107C10]", fg: "text-white", label: "XB" },
  PLAYSTATION: { bg: "bg-[#003791]", fg: "text-white", label: "PS" },
  NINTENDO: { bg: "bg-[#E60012]", fg: "text-white", label: "NT" },
  ROBLOX: { bg: "bg-[#DE2A1B]", fg: "text-white", label: "RB" },
  NETFLIX: { bg: "bg-[#E50914]", fg: "text-white", label: "N" },
  SPOTIFY: { bg: "bg-[#1DB954]", fg: "text-black", label: "SP" },
  UBER: { bg: "bg-[#000000]", fg: "text-white", label: "U" },
  TARGET: { bg: "bg-[#CC0000]", fg: "text-white", label: "◎" },
  NIKE: { bg: "bg-[#111111]", fg: "text-white", label: "NK" },
  ADIDAS: { bg: "bg-[#000000]", fg: "text-white", label: "AD" },
  "FOOT LOCKER": { bg: "bg-[#111111]", fg: "text-white", label: "FL" },
  MACY: { bg: "bg-[#E21A2C]", fg: "text-white", label: "M" },
  NORDSTROM: { bg: "bg-[#1E293B]", fg: "text-white", label: "ND" },
  "BEST BUY": { bg: "bg-[#0046BE]", fg: "text-yellow-300", label: "BB" },
  STARBUCKS: { bg: "bg-[#00704A]", fg: "text-white", label: "SB" },
  AIRBNB: { bg: "bg-[#FF5A5F]", fg: "text-white", label: "AB" },
  DOORDASH: { bg: "bg-[#FF3008]", fg: "text-white", label: "DD" },
  "HOME DEPOT": { bg: "bg-[#F96302]", fg: "text-white", label: "HD" },
};

const FALLBACK_COLORS = [
  "bg-amber-500 text-black",
  "bg-emerald-600 text-white",
  "bg-sky-600 text-white",
  "bg-rose-600 text-white",
  "bg-violet-600 text-white",
  "bg-indigo-600 text-white",
];

export function AssetBadge({ name, className }: { name: string; className?: string }) {
  const key = (name || "").trim().toUpperCase();
  const matched =
    ASSET_STYLES[key] ??
    Object.entries(ASSET_STYLES).find(([k]) => key.includes(k))?.[1];

  const hash = key.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const fallbackStyle = FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
  const words = key.split(/[\s\-_/]+/).filter(Boolean);
  const initials =
    words.length >= 2 ? `${words[0][0]}${words[1][0]}` : key.slice(0, 2) || "ZX";

  return (
    <span
      className={cn(
        "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold tracking-tight shadow-xs",
        matched ? `${matched.bg} ${matched.fg}` : fallbackStyle,
        className,
      )}
      aria-hidden="true"
    >
      {matched ? matched.label : initials}
    </span>
  );
}