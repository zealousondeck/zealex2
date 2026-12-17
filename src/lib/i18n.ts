import { useEffect, useState } from "react";

export type AppLang = "en" | "fr" | "sw" | "tw";

export const LANGUAGES: Record<AppLang, { label: string; short: string }> = {
  en: { label: "English", short: "EN" },
  fr: { label: "Français", short: "FR" },
  sw: { label: "Kiswahili", short: "SW" },
  tw: { label: "Twi", short: "TWI" },
};

const LANG_EVENT = "zealex:lang-change";

export function setGlobalLang(lang: AppLang) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem("zealex_lang", lang);
    document.documentElement.lang = lang;
    window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: lang }));
  }
}

export function useAppLang(): [AppLang, (l: AppLang) => void] {
  const [lang, setLang] = useState<AppLang>(() => {
    if (typeof window === "undefined") return "en";
    const v = window.localStorage.getItem("zealex_lang") as AppLang | null;
    return v && v in LANGUAGES ? v : "en";
  });

  useEffect(() => {
    const h = (e: Event) => setLang((e as CustomEvent<AppLang>).detail);
    window.addEventListener(LANG_EVENT, h);
    return () => window.removeEventListener(LANG_EVENT, h);
  }, []);

  return [lang, setGlobalLang];
}
