import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "zealex_terms_cookie_accepted_at";
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = Number(window.localStorage.getItem(STORAGE_KEY) || "0");
    if (!saved || Date.now() - saved > THIRTY_DAYS_MS) {
      setVisible(true);
    }
  }, []);

  function accept() {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
    }
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-3xl rounded-3xl border border-white/40 bg-card/90 p-4 shadow-2xl backdrop-blur-2xl sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold-soft text-gold">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            We use essential cookies to keep your Zealex session secure and improve your experience. By continuing, you accept Zealex&apos;s{" "}
            <Link to="/legal/$slug" params={{ slug: "terms" }} className="font-semibold text-gold hover:underline">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link to="/legal/$slug" params={{ slug: "privacy" }} className="font-semibold text-gold hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
        <Button type="button" variant="gold" onClick={accept} className="shrink-0 rounded-full px-5 font-bold">
          Accept &amp; Continue
        </Button>
      </div>
    </div>
  );
}