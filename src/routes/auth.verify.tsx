import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/site/Logo";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { getSiteUrl } from "@/lib/site-url";

const searchSchema = z.object({
  email: z.string().catch(""),
  unconfirmed: z.string().catch(""),
});

export const Route = createFileRoute("/auth/verify")({
  ssr: false,
  validateSearch: searchSchema,
  component: VerifyPage,
});

function VerifyPage() {
  const { email, unconfirmed } = Route.useSearch();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(
      () => setResendCooldown((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  async function handleVerify(value: string) {
    if (value.length !== 6 || !email) return;
    setLoading(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email,
        token: value,
        type: "signup",
      });
      if (error) throw error;
      toast.success("Email verified — welcome to Zealex!");
      navigate({ to: "/dashboard", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid or expired code");
      setCode("");
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (!email || resending || resendCooldown > 0) return;
    setResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: `${getSiteUrl()}/auth/confirm` },
      });
      if (error) throw error;
      setResendCooldown(60);
      toast.success("Verification email sent. Please check your inbox.");
    } catch (err) {
      const message = err instanceof Error ? err.message.toLowerCase() : "";
      toast.error(
        message.includes("rate") || message.includes("too many")
          ? "Please wait a moment before requesting another verification email."
          : "We couldn't resend the verification email. Please try again shortly.",
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>

        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-card sm:p-8">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gold-soft text-foreground">
            <MailCheck className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-2xl font-bold">Verify your email</h1>
          {unconfirmed === "true" && (
            <p
              role="alert"
              className="mt-3 rounded-xl bg-gold-soft p-3 text-sm font-medium text-foreground"
            >
              Your email isn't verified yet. Click the verification link in your inbox or request a new link below.
              email.
            </p>
          )}
          <p className="mt-1 text-sm text-muted-foreground">
            Click the verification link we sent to{" "}
            <span className="font-semibold text-foreground">{email || "your email"}</span>.
          </p>

          <div className="mt-6 flex justify-center">
            <InputOTP
              maxLength={6}
              value={code}
              onChange={(v) => {
                setCode(v);
                if (v.length === 6) handleVerify(v);
              }}
              disabled={loading}
            >
              <InputOTPGroup>
                {Array.from({ length: 6 }).map((_, i) => (
                  <InputOTPSlot key={i} index={i} />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>

          <Button
            variant="gold"
            className="mt-6 w-full font-bold"
            onClick={() => handleVerify(code)}
            disabled={loading || code.length !== 6}
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Verify
          </Button>

          <p className="mt-4 text-sm text-muted-foreground">
            Didn't get it?{" "}
            <button
              type="button"
              onClick={handleResend}
              disabled={resending || resendCooldown > 0}
              aria-live="polite"
              className="font-semibold text-gold hover:underline disabled:opacity-60"
            >
              {resending
                ? "Sending verification email..."
                : resendCooldown > 0
                  ? `Resend verification email in ${resendCooldown}s`
                  : "Resend verification email"}
            </button>
          </p>
          <Link
            to="/auth"
            className="mt-2 inline-block text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}
