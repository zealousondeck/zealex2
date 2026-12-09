import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/site/Logo";

const searchSchema = z.object({
  token_hash: z.string().catch(""),
  type: z.enum(["signup", "invite", "magiclink", "recovery", "email_change", "email"]).catch(""),
});

export const Route = createFileRoute("/auth/confirm")({
  ssr: false,
  validateSearch: searchSchema,
  component: ConfirmPage,
});

function ConfirmPage() {
  const { token_hash: tokenHash, type } = Route.useSearch();
  const navigate = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    if (!tokenHash || !type) {
      setError("This confirmation link is invalid or has expired.");
      return;
    }

    void supabase.auth
      .verifyOtp({ token_hash: tokenHash, type })
      .then(({ error: verifyError }) => {
        if (verifyError) throw verifyError;
        toast.success(type === "recovery" ? "Continue to set a new password." : "Email confirmed.");
        void navigate({
          to: type === "recovery" ? "/reset-password" : "/dashboard",
          replace: true,
        });
      })
      .catch((verifyError: unknown) => {
        const message =
          verifyError instanceof Error
            ? verifyError.message
            : "This confirmation link is invalid or has expired.";
        setError(message);
        toast.error(message);
      });
  }, [navigate, tokenHash, type]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-card">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        {error ? (
          <>
            <h1 className="text-xl font-bold">Confirmation failed</h1>
            <p role="alert" className="mt-2 text-sm text-muted-foreground">
              {error}
            </p>
            <Link
              to="/auth"
              className="mt-5 inline-block text-sm font-semibold text-gold hover:underline"
            >
              Return to login
            </Link>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-gold" />
            <h1 className="mt-4 text-xl font-bold">Confirming your email</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Please wait while we verify your link.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
