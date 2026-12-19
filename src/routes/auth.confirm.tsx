import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/site/Logo";

const searchSchema = z.object({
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
  const { code, token_hash: tokenHash, type } = Route.useSearch();
  const navigate = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "INITIAL_SESSION")) {
        toast.success(type === "recovery" ? "Continue to set a new password." : "Email verified — welcome to Zealex!");
        void navigate({ to: type === "recovery" ? "/reset-password" : "/dashboard", replace: true });
      }
    });

    async function verifyLink() {
      try {
        if (code) {
          const { error: e1 } = await supabase.auth.exchangeCodeForSession(code);
          if (e1) throw e1;
        } else if (tokenHash && type) {
          const { error: e2 } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
          if (e2) throw e2;
        } else if (typeof window !== "undefined" && window.location.hash.includes("access_token=")) {
          const hashParams = new URLSearchParams(window.location.hash.slice(1));
          const access_token = hashParams.get("access_token") ?? "";
          const refresh_token = hashParams.get("refresh_token") ?? "";
          if (access_token && refresh_token) {
            const { error: e3 } = await supabase.auth.setSession({ access_token, refresh_token });
            if (e3) throw e3;
          }
        }
        const { data } = await supabase.auth.getSession();
        if (data.session) {
          toast.success(type === "recovery" ? "Continue to set a new password." : "Email verified — welcome to Zealex!");
          void navigate({ to: type === "recovery" ? "/reset-password" : "/dashboard", replace: true });
          return;
        }
        throw new Error("Verification link expired or already used. Please sign in or request a new link.");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Confirmation failed";
        setError(msg);
      }
    }

    void verifyLink();
    return () => sub.subscription.unsubscribe();
  }, [code, navigate, tokenHash, type]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="liquid-glass w-full max-w-md rounded-3xl p-8 text-center">
        <div className="mb-6 flex justify-center"><Logo /></div>
        {error ? (
          <>
            <h1 className="text-xl font-bold">Email verification</h1>
            <p role="alert" className="mt-2 text-sm text-muted-foreground">{error}</p>
            <Link to="/auth" className="mt-5 inline-block rounded-full bg-gold px-5 py-2 text-sm font-bold text-gold-foreground">Go to Login</Link>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-gold" />
            <h1 className="mt-4 text-xl font-bold">Confirming your email</h1>
            <p className="mt-2 text-sm text-muted-foreground">Signing you into your Zealex dashboard...</p>
          </>
        )}
      </div>
    </div>
  );
}