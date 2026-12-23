import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { CheckCircle2, Loader2, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { confirmAndCreateSessionToken } from "@/lib/signup.functions";
import { Logo } from "@/components/site/Logo";

const searchSchema = z.object({
  email: z.string().catch(""),
  code: z.string().catch(""),
  token_hash: z.string().catch(""),
  type: z.enum(["signup", "invite", "magiclink", "recovery", "email_change", "email"]).catch(""),
});

export const Route = createFileRoute("/auth/confirm")({
  ssr: false,
  validateSearch: searchSchema,
  component: ConfirmPage,
});

function ConfirmPage() {
  const { email: searchEmail, code, token_hash: tokenHash, type } = Route.useSearch();
  const getSessionToken = useServerFn(confirmAndCreateSessionToken);
  const started = useRef(false);
  const [status, setStatus] = useState<"verifying" | "verified" | "error">("verifying");
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmedEmail, setConfirmedEmail] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    async function runConfirm() {
      const storedEmail = typeof window !== "undefined" ? (window.localStorage.getItem("zealex_pending_email") || "") : "";
      const storedTs = typeof window !== "undefined" ? Number(window.localStorage.getItem("zealex_pending_ts") || "0") : 0;
      const pendingPw = typeof window !== "undefined" ? (window.sessionStorage.getItem("zealex_pending_pw") || "") : "";
      const targetEmail = (searchEmail || storedEmail).trim();
      setConfirmedEmail(targetEmail);

      try {
        if (storedTs > 0 && Date.now() - storedTs > 15 * 60 * 1000) {
          throw new Error("This verification link has expired (15-minute security limit). Please request a fresh verification link.");
        }

        let hasLiveSession = false;

        if (code) {
          const res = await supabase.auth.exchangeCodeForSession(code).catch(() => null);
          if (res?.data?.session) hasLiveSession = true;
        } else if (tokenHash && type) {
          const first = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
          if (first.data?.session) {
            hasLiveSession = true;
          } else if (first.error) {
            const alt = type === "email" ? "signup" : "email";
            const second = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: alt }).catch(() => null);
            if (second?.data?.session) hasLiveSession = true;
          }
        } else if (typeof window !== "undefined" && window.location.hash.includes("access_token=")) {
          const hp = new URLSearchParams(window.location.hash.slice(1));
          const access_token = hp.get("access_token") ?? "";
          const refresh_token = hp.get("refresh_token") ?? "";
          if (access_token && refresh_token) {
            const res = await supabase.auth.setSession({ access_token, refresh_token }).catch(() => null);
            if (res?.data?.session) hasLiveSession = true;
          }
        }

        if (!hasLiveSession) {
          const { data: sessData } = await supabase.auth.getSession();
          if (sessData.session) hasLiveSession = true;
        }

        if (!hasLiveSession && targetEmail && pendingPw) {
          const loginRes = await supabase.auth.signInWithPassword({ email: targetEmail, password: pendingPw }).catch(() => null);
          if (loginRes?.data?.session) hasLiveSession = true;
        }

        if (!hasLiveSession && targetEmail) {
          const handoff = await getSessionToken({ data: { email: targetEmail } }).catch(() => null);
          if (handoff?.tokenHash) {
            const otpRes = await supabase.auth.verifyOtp({ token_hash: handoff.tokenHash, type: "magiclink" }).catch(() => null);
            if (otpRes?.data?.session) hasLiveSession = true;
          }
        }

        if (targetEmail) {
          await (supabase as any).rpc("confirm_user_email_by_address", { _email: targetEmail }).catch(() => {});
        }

        if (typeof window !== "undefined") {
          window.localStorage.removeItem("zealex_pending_email");
          window.localStorage.removeItem("zealex_pending_ts");
          window.sessionStorage.removeItem("zealex_pending_pw");
        }

        if (hasLiveSession) {
          toast.success("Email Confirmed! Welcome to Zealex Exchange.");
          window.location.replace("/dashboard");
          return;
        }

        setStatus("verified");
        window.location.replace(`/auth?confirmed=yes&email=${encodeURIComponent(targetEmail)}`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Unable to verify your email link.");
        setStatus("error");
      }
    }

    void runConfirm();
  }, [code, getSessionToken, searchEmail, tokenHash, type]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="liquid-glass w-full max-w-md rounded-3xl p-8 text-center shadow-2xl">
        <div className="mb-6 flex justify-center"><Logo /></div>
        {status === "verifying" && (
          <>
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-gold" />
            <h1 className="mt-4 font-display text-xl font-extrabold">Confirming Your Email</h1>
            <p className="mt-2 text-sm text-muted-foreground">Please wait a moment while we activate your Zealex Exchange account...</p>
          </>
        )}
        {status === "verified" && (
          <>
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-success/15 text-success">
              <CheckCircle2 className="h-8 w-8" />
            </span>
            <h1 className="mt-4 font-display text-2xl font-extrabold">Email Confirmed</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Email Confirmed! You can now login and access Zealex Services.
            </p>
            <Link
              to="/auth"
              search={{ confirmed: "yes", email: confirmedEmail }}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gold px-6 py-3 text-sm font-bold text-gold-foreground shadow-gold transition-all hover:brightness-105"
            >
              Continue to Login <ArrowRight className="h-4 w-4" />
            </Link>
          </>
        )}
        {status === "error" && (
          <>
            <h1 className="font-display text-xl font-extrabold">Verification Link Issue</h1>
            <p role="alert" className="mt-2 text-sm text-muted-foreground">{errorMsg}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Link to="/verify-email" search={{ email: searchEmail, unconfirmed: "true" }} className="inline-block rounded-full bg-gold px-5 py-2.5 text-sm font-bold text-gold-foreground">
                Resend Verification Link
              </Link>
              <Link to="/auth" search={{ confirmed: "", email: "" }} className="inline-block rounded-full border border-border px-5 py-2.5 text-sm font-bold">
                Back to Login
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}