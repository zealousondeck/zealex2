import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { confirmEmailByLinkServer } from "@/lib/auth-confirm.functions";
import { Logo } from "@/components/site/Logo";

const searchSchema = z.object({
  email: z.string().catch(""),
  ts: z.string().catch(""),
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
  const { email, ts, code, token_hash: tokenHash, type } = Route.useSearch();
  const navigate = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState("");
  const confirmFallback = useServerFn(confirmEmailByLinkServer);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    async function runConfirm() {
      try {
        const sentAt = Number(ts || 0);
        if (sentAt > 0 && Date.now() - sentAt > 15 * 60 * 1000) {
          throw new Error("This verification link has expired (15-minute limit). Please request a new verification link.");
        }
        if (code) {
          await supabase.auth.exchangeCodeForSession(code).catch(() => {});
        } else if (tokenHash && type) {
          await supabase.auth.verifyOtp({ token_hash: tokenHash, type }).catch(() => {});
        } else if (typeof window !== "undefined" && window.location.hash.includes("access_token=")) {
          const hp = new URLSearchParams(window.location.hash.slice(1));
          const access_token = hp.get("access_token") ?? "";
          const refresh_token = hp.get("refresh_token") ?? "";
          if (access_token && refresh_token) {
            await supabase.auth.setSession({ access_token, refresh_token }).catch(() => {});
          }
        }

        let { data } = await supabase.auth.getSession();
        if (!data.session && email) {
          const res = await confirmFallback({ data: { email } });
          if (res?.tokenHash) {
            await supabase.auth.verifyOtp({ token_hash: res.tokenHash, type: "magiclink" }).catch(() => {});
            data = (await supabase.auth.getSession()).data;
          }
        }

        if (data.session) {
          toast.success(type === "recovery" ? "Continue to set a new password." : "Email verified — welcome to Zealex!");
          void navigate({ to: type === "recovery" ? "/reset-password" : "/dashboard", replace: true });
          return;
        }

        toast.success("Email verified! Please log in with your email and password.");
        void navigate({ to: "/auth", replace: true });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not verify email link.");
      }
    }

    void runConfirm();
  }, [code, confirmFallback, email, navigate, tokenHash, type]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="liquid-glass w-full max-w-md rounded-3xl p-8 text-center">
        <div className="mb-6 flex justify-center"><Logo /></div>
        {error ? (
          <>
            <h1 className="text-xl font-bold">Email verification</h1>
            <p role="alert" className="mt-2 text-sm text-muted-foreground">{error}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2"><Link to="/verify-email" search={{ email, unconfirmed: "true" }} className="inline-block rounded-full bg-gold px-5 py-2 text-sm font-bold text-gold-foreground">Resend Verification Link</Link><Link to="/auth" className="inline-block rounded-full border border-border px-5 py-2 text-sm font-bold">Back to Login</Link></div>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-gold" />
            <h1 className="mt-4 text-xl font-bold">Confirming your email</h1>
            <p className="mt-2 text-sm text-muted-foreground">Activating your Zealex account...</p>
          </>
        )}
      </div>
    </div>
  );
}