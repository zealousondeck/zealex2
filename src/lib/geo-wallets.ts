import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAppSettings } from "./settings";

export type PaystackCountryCode = "NG" | "GH" | "KE" | "ZA" | "CI";
export type PaystackCurrency = "NGN" | "GHS" | "KES" | "ZAR" | "XOF";

export const PAYSTACK_COUNTRIES: Record<PaystackCountryCode, { name: string; currency: PaystackCurrency; symbol: string }> = {
  NG: { name: "Nigeria", currency: "NGN", symbol: "₦" },
  GH: { name: "Ghana", currency: "GHS", symbol: "₵" },
  KE: { name: "Kenya", currency: "KES", symbol: "KSh" },
  ZA: { name: "South Africa", currency: "ZAR", symbol: "R" },
  CI: { name: "Côte d'Ivoire", currency: "XOF", symbol: "CFA" },
};

export type CountryServiceFlags = {
  enabled: boolean;
  crypto: boolean;
  giftcard: boolean;
  bills: boolean;
  cards: boolean;
};

export const DEFAULT_COUNTRY_SERVICES: Record<PaystackCountryCode, CountryServiceFlags> = {
  NG: { enabled: true, crypto: true, giftcard: true, bills: true, cards: true },
  GH: { enabled: true, crypto: true, giftcard: true, bills: false, cards: true },
  KE: { enabled: true, crypto: true, giftcard: true, bills: false, cards: true },
  ZA: { enabled: true, crypto: true, giftcard: true, bills: false, cards: false },
  CI: { enabled: true, crypto: true, giftcard: false, bills: false, cards: false },
};

export function formatCurrencyAmount(amount: number, currency: string = "NGN") {
  const code = (currency || "NGN").toUpperCase();
  const sym = Object.values(PAYSTACK_COUNTRIES).find((c) => c.currency === code)?.symbol ?? "₦";
  return `${sym}${Number(amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const detectUserCountryServer = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const headers = getRequestHeaders();
    const vercelCountry = (headers.get("x-vercel-ip-country") ?? headers.get("cf-ipcountry") ?? "").trim().toUpperCase();
    if (vercelCountry && vercelCountry in PAYSTACK_COUNTRIES) {
      const code = vercelCountry as PaystackCountryCode;
      return { country: code, ...PAYSTACK_COUNTRIES[code] };
    }
    const forwarded = (headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim();
    if (forwarded && forwarded !== "127.0.0.1" && forwarded !== "::1") {
      const res = await fetch(`https://ipapi.co{encodeURIComponent(forwarded)}/country/`);
      const text = (await res.text()).trim().toUpperCase();
      if (text in PAYSTACK_COUNTRIES) {
        const code = text as PaystackCountryCode;
        return { country: code, ...PAYSTACK_COUNTRIES[code] };
      }
    }
  } catch {
    // Fallback to Nigeria
  }
  return { country: "NG" as PaystackCountryCode, ...PAYSTACK_COUNTRIES.NG };
});

export function useGeoCountry() {
  return useQuery({
    queryKey: ["geo", "country"],
    queryFn: () => detectUserCountryServer(),
    staleTime: 1000 * 60 * 30,
  });
}

export function useCountryServices() {
  const { data: geo } = useGeoCountry();
  const { data: settings } = useAppSettings();
  const country = geo?.country ?? "NG";
  const all = (settings?.country_services ?? {}) as Record<string, Partial<CountryServiceFlags>>;
  const merged: CountryServiceFlags = {
    ...DEFAULT_COUNTRY_SERVICES[country],
    ...(all[country] ?? {}),
  };
  return { country, geo, services: merged };
}

export function useMultiWallets() {
  return useQuery({
    queryKey: ["wallets", "multi"],
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) return [];
      const { data, error } = await supabase.rpc("ensure_user_multi_wallets", { _user_id: uid });
      if (error) {
        const { data: fallback } = await supabase.from("wallets").select("*").eq("user_id", uid);
        return (fallback ?? []) as Array<{ id: string; currency: string; balance: number }>;
      }
      return (data ?? []) as Array<{ id: string; currency: string; balance: number }>;
    },
  });
}

// Approximate live FX rates relative to 1 USD (updated dynamically when market feed loads)
export const USD_FX_RATES: Record<PaystackCurrency, number> = {
  NGN: 1550,
  GHS: 15.2,
  KES: 129,
  ZAR: 18.2,
  XOF: 605,
};

export function convertCurrency(amount: number, from: PaystackCurrency, to: PaystackCurrency): number {
  if (from === to) return amount;
  const inUsd = amount / (USD_FX_RATES[from] || 1550);
  return inUsd * (USD_FX_RATES[to] || 1550);
}

import { useState, useEffect } from "react";

const CURRENCY_EVENT = "zealex:currency-change";

export function setGlobalActiveCurrency(curr: PaystackCurrency) {
  if (typeof window !== "undefined") {
    window.sessionStorage.setItem("zealex_active_currency", curr);
    window.dispatchEvent(new CustomEvent(CURRENCY_EVENT, { detail: curr }));
  }
}

export function useActiveCurrency(): [PaystackCurrency, (c: PaystackCurrency) => void] {
  const { data: geo } = useGeoCountry();
  const [stored, setStored] = useState<PaystackCurrency | null>(() => {
    if (typeof window === "undefined") return null;
    const v = window.sessionStorage.getItem("zealex_active_currency") as PaystackCurrency | null;
    return v && v in USD_FX_RATES ? v : null;
  });

  useEffect(() => {
    const handler = (e: Event) => setStored((e as CustomEvent<PaystackCurrency>).detail);
    window.addEventListener(CURRENCY_EVENT, handler);
    return () => window.removeEventListener(CURRENCY_EVENT, handler);
  }, []);

  const active = stored ?? geo?.currency ?? "NGN";
  return [active, setGlobalActiveCurrency];
}

export function getStoredActiveCurrency(): PaystackCurrency {
  if (typeof window === "undefined") return "NGN";
  const v = window.sessionStorage.getItem("zealex_active_currency") as PaystackCurrency | null;
  return v && v in USD_FX_RATES ? v : "NGN";
}

export function fmtCurr(ngnAmount: number, currency?: PaystackCurrency): string {
  const target = currency ?? getStoredActiveCurrency();
  return formatCurrencyAmount(convertCurrency(Number(ngnAmount || 0), "NGN", target), target);
}