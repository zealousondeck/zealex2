import { AssetBadge } from "@/components/AssetBadge";
import { useTransactionPin } from "@/components/dashboard/TransactionPinGuard";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import {
  ArrowRight,
  BadgeCheck,
  Clock3,
  CreditCard,
  Gift,
  Loader2,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { giftCards, nairaFormatter } from "@/lib/market-data";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge } from "./dashboard.deposit";
import { cn } from "@/lib/utils";
import { listGiftCardCatalog, listGiftCardRates, submitGiftCardSell } from "@/lib/sogo/gift-cards";
import { getBuyExchangeConfigServer, submitGiftCardBuyServer } from "@/lib/buy-exchange.server";
import { useKycGate } from "@/lib/giftcard-exchange";
import { isValidGiftCardEcode } from "@/lib/giftcard-validation";
import { CryptoExchangePage } from "./dashboard.crypto"; import { useActiveCurrency, fmtCurr } from "@/lib/geo-wallets"; import { useCryptoMarket } from "@/lib/crypto-exchange";

const searchSchema = z.object({
  tab: z.enum(["crypto", "giftcard"]).catch("giftcard"),
  mode: z.enum(["buy", "sell"]).catch("sell"),
});

export const Route = createFileRoute("/_authenticated/dashboard/exchange")({
  validateSearch: searchSchema,
  component: ExchangePage,
});

type TradeMode = "sell" | "buy";

type GiftCardOption = {
  brand: string;
  slug?: string;
  category: string;
  currency: string;
  ratePerUnit: number;
  change24h: number;
  countries?: string[];
  card_types?: string[];
  sub_types?: string[];
};

type RecentGiftCardTrade = {
  id: string;
  asset: string | null;
  amount: number;
  type: string;
  status: string;
  created_at: string;
};

const CARD_BADGES: Record<string, { bg: string; tag: string }> = {
  apple: { bg: "bg-zinc-900 text-white", tag: "" },
  amazon: { bg: "bg-amber-500 text-black", tag: "a" },
  steam: { bg: "bg-sky-900 text-sky-200", tag: "ST" },
  google: { bg: "bg-emerald-600 text-white", tag: "▶" },
  razer: { bg: "bg-lime-500 text-black", tag: "RZ" },
  sephora: { bg: "bg-neutral-900 text-white", tag: "S" },
  nordstrom: { bg: "bg-slate-800 text-white", tag: "N" },
  ebay: { bg: "bg-rose-600 text-white", tag: "eB" },
};
function getCardBadge(brand: string) {
  const key = Object.keys(CARD_BADGES).find((k) => brand.toLowerCase().includes(k));
  return key ? CARD_BADGES[key] : { bg: "bg-gold-soft text-gold", tag: brand.slice(0, 2).toUpperCase() };
}
const tradeModes: { id: TradeMode; label: string }[] = [{ id: "sell", label: "Sell Gift Card" }, { id: "buy", label: "Buy Gift Card" }];

function ExchangePage() {
  const { requirePin, PinModal } = useTransactionPin();
  const { tab, mode: selectedMode } = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();

  const fetchCatalog = useServerFn(listGiftCardCatalog);
  const fetchRates = useServerFn(listGiftCardRates);
  const submitSell = useServerFn(submitGiftCardSell);
  const { data: kyc, isLoading: isKycLoading } = useKycGate(); const [activeCurrency] = useActiveCurrency();  const liveMarket = useCryptoMarket(); const liveUsdNgn = liveMarket.data?.prices?.find((p) => p.symbol === "USDT")?.ngn ?? 0;

  const catalogQuery = useQuery({
    queryKey: ["sogo", "giftcards", "catalog"],
    queryFn: () => fetchCatalog({ data: undefined }),
  });
  const ratesQuery = useQuery({
    queryKey: ["sogo", "giftcards", "rates"],
    queryFn: () => fetchRates({ data: undefined }),
  });

  const catalogCards: GiftCardOption[] =
    Array.isArray(catalogQuery.data) && catalogQuery.data.length > 0
      ? catalogQuery.data.map((card) => ({
          brand: card.name,
          slug: card.slug,
          category: "Gift card",
          currency: card.currency,
          ratePerUnit: 0,
          change24h: 0,
          countries: card.countries,
          card_types: card.cardTypes,
          sub_types: card.subTypes,
        }))
      : giftCards;

  const mode: TradeMode = selectedMode;
  
  const [brand, setBrand] = useState<string>(catalogCards[0]?.brand ?? giftCards[0].brand);
  const [amount, setAmount] = useState("100");
  const [cardType, setCardType] = useState("Physical");
  const [cardCountry, setCardCountry] = useState("");
  const [specificCountry, setSpecificCountry] = useState("");
  const [subType, setSubType] = useState("");
  const [redemptionCode, setRedemptionCode] = useState("");
  const [additionalNotes, setAdditionalNotes] = useState("");
  const [cardPhotos, setCardPhotos] = useState<File[]>([]);
  const [submitState, setSubmitState] = useState<"idle" | "loading">("idle");

  useEffect(() => {
    if (catalogCards.length > 0 && !catalogCards.some((card) => card.brand === brand)) {
      setBrand(catalogCards[0].brand ?? giftCards[0].brand);
    }
  }, [brand, catalogCards]);

  const selectedCard = useMemo<GiftCardOption>(
    () => catalogCards.find((card) => card.brand === brand) ?? catalogCards[0] ?? giftCards[0],
    [brand, catalogCards],
  );

  const selectedRate = (
    ratesQuery.data as
      | Array<{
          brand?: string;
          name?: string;
          rate?: number;
          buy_rate?: number;
          sell_rate?: number;
        }>
      | undefined
  )?.find((rate) => rate.brand === selectedCard.brand || rate.name === selectedCard.brand);

  const numericAmount = Number(amount) || 0;
  const rate = Number(
    selectedRate?.rate ??
      selectedRate?.buy_rate ??
      selectedRate?.sell_rate ??
      selectedCard.ratePerUnit ??
      0,
  );
  const estimatedValue = numericAmount * rate;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (false && kyc?.status !== "approved") {
      toast.error("Approved identity verification is required before selling gift cards.");
      return;
    }
    if (numericAmount <= 0) {
      toast.error("Enter a valid gift card value");
      return;
    }
    if (!cardCountry) {
      toast.error("Select the gift card country");
      return;
    }
    if (cardType === "E-code" && !isValidGiftCardEcode(redemptionCode)) {
      toast.error(
        "Enter a valid e-code (10–64 letters or numbers, optionally grouped with hyphens).",
      );
      return;
    }
    if (cardType !== "E-code" && additionalNotes.trim().length < 10) {
      toast.error("Enter at least 10 characters of additional notes");
      return;
    }
    if (cardCountry === "EU" && !specificCountry.trim()) {
      toast.error("Enter the specific country for this EU card");
      return;
    }
    if (
      cardType !== "E-code" &&
      selectedCard.sub_types?.length &&
      !selectedCard.sub_types.includes(subType)
    ) {
      toast.error("Select a gift card variant");
      return;
    }
    if (cardType !== "E-code" && cardPhotos.length < 1) {
      toast.error("Upload between 1 and 5 photos of the physical gift card");
      return;
    }
    if (cardPhotos.length > 5) {
      toast.error("Upload no more than 5 gift card images");
      return;
    }
    for (const cardPhoto of cardPhotos) {
      if (cardPhoto.size > 2 * 1024 * 1024) {
        toast.error("Each gift card image must be 2 MB or smaller");
        return;
      }
      if (!["image/jpeg", "image/png"].includes(cardPhoto.type)) {
        toast.error("Upload only JPEG or PNG gift card images");
        return;
      }
    }

    await requirePin(async () => { setSubmitState("loading");
    try {
      let giftCardPhotoPaths: string[] = [];
      if (cardPhotos.length > 0) {
        const { data: userData } = await supabase.auth.getUser();
        const userId = userData.user?.id;
        if (!userId) throw new Error("You need to be signed in");

        giftCardPhotoPaths = await Promise.all(
          cardPhotos.map(async (cardPhoto, index) => {
            const ext = cardPhoto.type === "image/png" ? "png" : "jpg";
            const path = `${userId}/giftcard/${Date.now()}-${index}.${ext}`;
            const { error } = await supabase.storage
              .from("Trades")
              .upload(path, cardPhoto, { upsert: false, contentType: cardPhoto.type });
            if (error) throw new Error(`Unable to upload gift card image: ${error.message}`);
            return path;
          }),
        );
      }

      const additionalInfo =
        cardType === "E-code"
          ? redemptionCode.trim()
          : `Additional notes: ${additionalNotes.trim()}`;

      const providerResult = await submitSell({
        data: {
          slug: selectedCard.slug ?? selectedCard.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          cardCountry,
          cardType: cardType === "E-code" ? "ecode" : "physical",
          cardCurrency: selectedCard.currency,
          cardAmount: numericAmount,
          additionalInfo,
          redemptionCode: cardType === "E-code" ? redemptionCode.trim() : undefined,
          subType: subType || undefined,
          specificCountry: cardCountry === "EU" ? specificCountry.trim() || undefined : undefined,
          giftCardPhotoPaths: giftCardPhotoPaths.length > 0 ? giftCardPhotoPaths : undefined,
        },
      });

      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success(`Gift card trade submitted: ${providerResult.providerReference}`);
      setAmount("100");
      setCardPhotos([]);
      navigate({ to: "/dashboard/exchange-history", replace: false });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitState("idle");
    } });
  }

  const gcCfg = useQuery({ queryKey: ["buy", "cfg"], queryFn: () => getBuyExchangeConfigServer(), enabled: mode === "buy" });
  const submitGcBuy = useServerFn(submitGiftCardBuyServer);
  const [gcEmail, setGcEmail] = useState("");
  const [gcBusy, setGcBusy] = useState(false);
  const usdBuyVal = Number(amount) || 0;
  const ngnBuyCost = usdBuyVal * (rate > 0 ? rate : 1550);
  async function onBuyGcSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!gcEmail.trim()) { toast.error("Enter recipient email"); return; } await requirePin(async () => {
    setGcBusy(true);
    try {
      const r = await submitGcBuy({ data: { brand: selectedCard.brand, country: cardCountry || (selectedCard.countries?.[0] ?? "US"), usdAmount: usdBuyVal, ngnAmount: ngnBuyCost, recipientEmail: gcEmail.trim() } });
      toast.success(`Gift card order ${r.reference} submitted`);
      setGcEmail("");
    } catch (err) { toast.error(err instanceof Error ? err.message : "Purchase failed"); } finally { setGcBusy(false); } });
  }

  const stats = [
    { label: "Live rate", value: `${nairaFormatter.format(rate || 0)}/unit`, icon: TrendingUp },
    { label: "Secure trading", value: "Verified", icon: ShieldCheck },
    { label: "Fast settlements", value: "5–15 min", icon: Clock3 },
  ];

  if (tab === "crypto") return <CryptoExchangePage mode={selectedMode} />;
  return (
    <div className="space-y-6 pb-10">
      <header className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold-soft/60 px-3 py-1 text-xs font-semibold text-foreground">
              <Sparkles className="h-3.5 w-3.5 text-gold" />
              Secure trading
            </div>
            <div>
                            <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
                Gift Card Exchange
              </h1>
              
              <p className="mt-2 max-w-xl text-sm text-muted-foreground sm:text-base">
                Sell your gift cards securely and get paid fast.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {["Verified rates", "Fast settlements", "Trusted payouts"].map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-border bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 lg:w-[360px]">
            {stats.map(({ label, value, icon: Icon }) => (
              <div key={label} className="rounded-2xl border border-border bg-secondary/60 p-3">
                <Icon className="h-4 w-4 text-gold" />
                <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {label}
                </p>
                <p className="mt-1 text-sm font-bold text-foreground">{value}</p>
              </div>
            ))}
          </div>
        </div>
      </header>

      {isKycLoading ? (
        <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Checking identity verification…
        </p>
      ) : false && kyc?.status !== "approved" ? (
        <p className="rounded-xl border border-gold/40 bg-gold-soft/40 p-4 text-sm text-foreground">
          Approved identity verification is required before you can sell gift cards.{" "}
          <Link to="/dashboard/kyc" className="font-semibold underline">
            Complete KYC
          </Link>
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_340px]">
        <div className="space-y-6">
          <Card className="overflow-hidden border-border bg-card shadow-soft">
            <CardHeader className="border-b border-border bg-secondary/50 p-4 md:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-lg font-bold">Trade workspace</CardTitle>
                  <CardDescription className="text-xs sm:text-sm">
                    Choose a gift card action and review your rate before submitting.
                  </CardDescription>
                </div>
                <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                  <BadgeCheck className="h-3.5 w-3.5 text-success" />
                  Live rates
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-4 md:p-5">
              <Tabs value={mode} onValueChange={(v) => navigate({ search: { tab: "giftcard", mode: v as TradeMode } })} className="space-y-5">
                <TabsList className="grid h-auto w-full grid-cols-2 items-stretch gap-1 rounded-2xl bg-secondary p-1">
                  {tradeModes.map((tab) => (
                    <TabsTrigger
                      key={tab.id}
                      value={tab.id}
                      className="min-w-0 rounded-xl px-2 py-2.5 text-center text-xs font-semibold transition-colors data-[state=active]:bg-gold data-[state=active]:text-gold-foreground data-[state=active]:shadow-sm sm:text-sm"
                    >
                      {tab.label}
                    </TabsTrigger>
                  ))}
                </TabsList>

                <TabsContent value="sell" className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="sell-brand">Gift card brand</Label>
                    <Select
                      value={brand}
                      onValueChange={(value) => {
                        setBrand(value);
                        setSubType("");
                      }}
                    >
                      <SelectTrigger id="sell-brand" className="h-12 rounded-xl">
                        <SelectValue placeholder="Select a gift card" />
                      </SelectTrigger>
                      <SelectContent>
                        {catalogCards.map((card) => (
                          <SelectItem key={card.brand} value={card.brand}>
                            <span className="inline-flex items-center gap-2"><AssetBadge name={card.brand} className="h-5 w-5 text-[10px]" /><span>{card.brand} · {card.currency}</span></span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="sell-value">Card value</Label>
                      <Input
                        id="sell-value"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="100"
                        className="h-12 rounded-xl"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="sell-currency">Currency</Label>
                      <Select value={selectedCard.currency} defaultValue={selectedCard.currency}>
                        <SelectTrigger id="sell-currency" className="h-12 rounded-xl">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={selectedCard.currency}>
                            {selectedCard.currency}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="sell-card-type">Card format</Label>
                      <Select
                        value={cardType}
                        onValueChange={(value) => {
                          setCardType(value);
                          if (value === "E-code") {
                            setCardPhotos([]);
                            setSubType("");
                          }
                        }}
                      >
                        <SelectTrigger id="sell-card-type" className="h-12 rounded-xl">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Physical">Physical</SelectItem>
                          <SelectItem value="E-code">E-code</SelectItem>
                          <SelectItem value="Mobile wallet">Mobile wallet</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="sell-country">Card country</Label>
                      <Input
                        id="sell-country"
                        value={cardCountry}
                        onChange={(e) => setCardCountry(e.target.value.toUpperCase())}
                        placeholder="Enter two-letter country code"
                        maxLength={2}
                        className="h-12 rounded-xl"
                      />
                    </div>
                  </div>

                  {cardCountry === "EU" && (
                    <div className="space-y-2">
                      <Label htmlFor="sell-specific-country">Specific country</Label>
                      <Input
                        id="sell-specific-country"
                        value={specificCountry}
                        onChange={(e) => setSpecificCountry(e.target.value)}
                        placeholder="Enter country name"
                        className="h-12 rounded-xl"
                      />
                    </div>
                  )}

                  {cardType !== "E-code" && Boolean(selectedCard.sub_types?.length) && (
                    <div className="space-y-2">
                      <Label htmlFor="sell-sub-type">Card variant</Label>
                      <Select value={subType} onValueChange={setSubType}>
                        <SelectTrigger id="sell-sub-type" className="h-12 rounded-xl">
                          <SelectValue placeholder="Select a variant" />
                        </SelectTrigger>
                        <SelectContent>
                          {selectedCard.sub_types?.map((variant) => (
                            <SelectItem key={variant} value={variant}>
                              {variant.replaceAll("_", " ")}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {cardType === "E-code" ? (
                    <div className="space-y-2">
                      <Label htmlFor="sell-redemption-code">Redemption code</Label>
                      <Input
                        id="sell-redemption-code"
                        value={redemptionCode}
                        onChange={(e) => setRedemptionCode(e.target.value)}
                        placeholder="10–64 letters or numbers; hyphens optional"
                        maxLength={70}
                        required
                        className="h-12 rounded-xl"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Label htmlFor="sell-additional-notes">Additional notes</Label>
                      <textarea
                        id="sell-additional-notes"
                        value={additionalNotes}
                        onChange={(e) => setAdditionalNotes(e.target.value)}
                        placeholder="Describe the card"
                        required
                        className="min-h-24 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>
                  )}

                  {cardType !== "E-code" && (
                    <div className="space-y-2">
                      <Label htmlFor="sell-photo">Gift card photos</Label>
                      <Input
                        id="sell-photo"
                        type="file"
                        accept="image/jpeg,image/png"
                        multiple
                        required
                        onChange={(e) => {
                          const files = Array.from(e.currentTarget.files ?? []);
                          if (files.length < 1 || files.length > 5) {
                            toast.error("Upload between 1 and 5 gift card images");
                            setCardPhotos([]);
                            e.currentTarget.value = "";
                            return;
                          }
                          setCardPhotos(files);
                        }}
                        className="h-12 rounded-xl pt-2.5"
                      />
                      <p className="text-xs text-muted-foreground">
                        JPEG or PNG, up to 2 MB each (1–5 images). {cardPhotos.length} selected.
                      </p>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="buy" className="space-y-4">
                  <form onSubmit={onBuyGcSubmit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="buy-gc-brand">Gift card brand</Label>
                        <Select value={brand} onValueChange={setBrand}>
                          <SelectTrigger id="buy-gc-brand" className="h-12 rounded-xl"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {catalogCards.map((card) => (
                              <SelectItem key={card.brand} value={card.brand}><span className="inline-flex items-center gap-2"><AssetBadge name={card.brand} className="h-5 w-5 text-[10px]" /><span>{card.brand} ({card.currency})</span></span></SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="buy-gc-country">Country / Region</Label>
                        <Select value={cardCountry || (selectedCard.countries?.[0] ?? "US")} onValueChange={setCardCountry}>
                          <SelectTrigger id="buy-gc-country" className="h-12 rounded-xl"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {(selectedCard.countries?.length ? selectedCard.countries : ["US", "UK", "EU", "Canada"]).map((ct) => (
                              <SelectItem key={ct} value={ct}>{ct}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="buy-gc-usd">Card value (USD)</Label>
                        <Input id="buy-gc-usd" type="number" min="5" max="5000" className="h-12 rounded-xl" value={amount} onChange={(e) => setAmount(e.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="buy-gc-email">Recipient email</Label>
                        <Input id="buy-gc-email" type="email" placeholder="you@example.com" className="h-12 rounded-xl" value={gcEmail} onChange={(e) => setGcEmail(e.target.value)} />
                      </div>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/50 p-4">
                      <span className="text-sm font-semibold">Total Cost ({activeCurrency})</span>
                      <span className="font-display text-xl font-extrabold text-gold">{fmtCurr(ngnBuyCost)}</span>
                    </div>
                    <Button type="submit" variant="gold" className="h-12 w-full rounded-xl font-bold" disabled={gcBusy || !(usdBuyVal > 0)}>
                      {gcBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Buy {selectedCard.brand} Gift Card
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>

              {mode === "sell" && (<><div className="mt-5 rounded-2xl border border-border bg-secondary/40 p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-foreground">Rate summary</span>
                  <span className="text-xs font-medium text-muted-foreground">Payout preview</span>
                </div>

                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">Gift card value</span>
                    <span className="font-semibold text-foreground">
                      {numericAmount > 0
                        ? `${nairaFormatter.format(Math.round(numericAmount))}`
                        : "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">Rate</span>
                    <span className="font-semibold text-foreground">
                      {fmtCurr(rate)} / unit
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
                    <span className="text-muted-foreground">Estimated payout</span>
                    <span className="text-lg font-extrabold text-gold">
                      {numericAmount > 0 ? fmtCurr(estimatedValue) : "—"}
                    </span>
                  </div>
                </div>
              </div>

              <Button
                type="button"
                variant="gold"
                size="lg"
                className="mt-5 w-full justify-center font-semibold"
                onClick={handleSubmit}
                disabled={
                  submitState === "loading" ||
                  numericAmount <= 0 ||
                  isKycLoading ||
                  kyc?.status !== "approved"
                }
              >
                {submitState === "loading" ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting trade...
                  </>
                ) : (
                  <>
                    Sell Gift Card
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button></>)}
            </CardContent>
          </Card>

          <PopularGiftCards catalogCards={catalogCards} />
        </div>

        <aside className="space-y-6">
          <Card className="border-border bg-card shadow-soft">
            <CardHeader className="p-4 md:p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gold-soft text-foreground">
                  <CreditCard className="h-5 w-5" />
                </span>
                <div>
                  <CardTitle className="text-lg font-bold">Quick estimate</CardTitle>
                  <CardDescription className="text-xs">Live gift card rate</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-4 pt-0 md:p-5 md:pt-0">
              <div className="rounded-2xl border border-border bg-secondary/40 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Selected card
                </p>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-foreground">{selectedCard.brand}</p>
                    <p className="text-xs text-muted-foreground">{selectedCard.category}</p>
                  </div>
                  <span className="rounded-full bg-gold-soft px-2.5 py-1 text-xs font-bold text-foreground">
                    {selectedCard.currency}
                  </span>
                </div>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Card value</span>
                  <span className="font-semibold text-foreground">
                    {numericAmount > 0
                      ? `${nairaFormatter.format(Math.round(numericAmount))}`
                      : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Current rate</span>
                  <span className="font-semibold text-foreground">
                    {fmtCurr(rate)} / unit
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-border pt-2">
                  <span className="text-muted-foreground">Payout</span>
                  <span className="text-base font-extrabold text-gold">
                    {numericAmount > 0 ? fmtCurr(estimatedValue) : "—"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card shadow-soft">
            <CardHeader className="p-4 md:p-5">
              <CardTitle className="text-lg font-bold">How it works</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-4 pt-0 md:p-5 md:pt-0">
              {(mode === "buy"
                ? [
                    "Choose your gift card brand",
                    "Select country & USD value",
                    "Enter recipient email",
                    "Pay from your wallet",
                    "Receive digital code via email",
                  ]
                : [
                    "Choose your gift card",
                    "Enter the card details",
                    "Review your rate",
                    "Submit your trade",
                    "Receive your payout",
                  ]
              ).map((step, index) => (
                <div
                  key={step}
                  className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/40 p-3"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-gold-soft text-xs font-bold text-foreground">
                    {index + 1}
                  </span>
                  <p className="text-sm text-foreground">{step}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </aside>
      </div>

      <PopularGiftCards catalogCards={catalogCards} />

      {PinModal}{PinModal}<RecentGiftCardActivity />
    </div>
  );
}

function PopularGiftCards({ catalogCards }: { catalogCards: GiftCardOption[] }) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.12em] text-muted-foreground">
            Popular gift cards
          </p>
          <h2 className="mt-1 text-2xl font-bold">Trending brands</h2>
        </div>
        <span className="hidden rounded-full border border-border bg-secondary px-3 py-1 text-xs font-semibold text-muted-foreground sm:inline-flex">
          {giftCards.length}+ brands
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {(catalogCards.slice(0, 4) as GiftCardOption[]).map((card) => (
          <Card
            key={card.brand}
            className="border-border bg-card shadow-soft transition-colors hover:border-gold/40"
          >
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold-soft text-gold-foreground">
                    <Gift className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-bold text-foreground">{card.brand}</p>
                    <p className="text-[11px] text-muted-foreground">{card.category}</p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-success">
                  {card.change24h >= 0 ? "+" : ""}
                  {card.change24h}%
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{card.currency}</span>
                <span>Live</span>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-3">
                <p className="text-sm text-foreground">
                  <span className="font-bold">{nairaFormatter.format(card.ratePerUnit)}</span>
                  <span className="text-muted-foreground"> / unit</span>
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-lg px-3 text-xs font-semibold"
                >
                  Trade
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}

function RecentGiftCardActivity() {
  const {
    data: rows = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["transactions", "giftcard-activity"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select("id, asset, amount, type, status, created_at")
        .eq("category", "giftcard")
        .order("created_at", { ascending: false })
        .limit(5);

      if (error) throw error;
      return (data ?? []) as RecentGiftCardTrade[];
    },
  });

  return (
    <section className="space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-[0.12em] text-muted-foreground">
          Recent gift card activity
        </p>
        <h2 className="mt-1 text-2xl font-bold">Your recent trades</h2>
      </div>

      {isLoading ? (
        <Card className="border-border bg-card p-6 text-sm text-muted-foreground shadow-soft">
          Loading recent trades...
        </Card>
      ) : isError ? (
        <Card className="border-border bg-card p-6 text-sm text-destructive shadow-soft">
          Unable to load recent activity right now.
        </Card>
      ) : rows.length === 0 ? (
        <Card className="border-border bg-card p-6 text-sm text-muted-foreground shadow-soft">
          No gift card trades yet. Your completed trades will appear here.
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <Card key={row.id} className="border-border bg-card shadow-soft">
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-bold text-foreground">{row.asset ?? "Gift card"}</p>
                  <p className="text-xs text-muted-foreground">
                    {row.type === "sell" ? "Sell" : "Buy"} ·{" "}
                    {new Date(row.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-gold">
                    {nairaFormatter.format(Number(row.amount))}
                  </span>
                  <StatusBadge status={row.status} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

