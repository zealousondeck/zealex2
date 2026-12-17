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

    async function runConfirm() {
      try {
        if (code) {
          const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exErr) throw exErr;
        } else if (tokenHash && type) {
          const { error: otpErr } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
          if (otpErr) throw otpErr;
        } else {
          const { data } = await supabase.auth.getSession();
          if (!data.session) throw new Error("This confirmation link is invalid or has expired.");
        }
        toast.success(type === "recovery" ? "Continue to set a new password." : "Email verified — welcome to Zealex!");
        void navigate({ to: type === "recovery" ? "/reset-password" : "/dashboard", replace: true });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "This confirmation link is invalid or has expired.";
        setError(msg);
        toast.error(msg);
      }
    }
    void runConfirm();
  }, [code, navigate, tokenHash, type]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-white/25 bg-card/75 p-8 text-center shadow-2xl backdrop-blur-2xl">
        <div className="mb-6 flex justify-center"><Logo /></div>
        {error ? (
          <>
            <h1 className="text-xl font-bold">Confirmation failed</h1>
            <p role="alert" className="mt-2 text-sm text-muted-foreground">{error}</p>
            <Link to="/auth" className="mt-5 inline-block text-sm font-semibold text-gold hover:underline">Return to login</Link>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-gold" />
            <h1 className="mt-4 text-xl font-bold">Confirming your email</h1>
            <p className="mt-2 text-sm text-muted-foreground">Please wait while we verify your link.</p>
          </>
        )}
      </div>
    </div>
  );
}