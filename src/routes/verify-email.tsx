import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Loader2, MailCheck, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/site/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getSiteUrl } from "@/lib/site-url";

const searchSchema = z.object({
  email: z.string().catch(""),
  unconfirmed: z.string().catch(""),
});

export const Route = createFileRoute("/verify-email")({
  ssr: false,
  validateSearch: searchSchema,
  component: VerifyPage,
});

function VerifyPage() {
  const { email: initialEmail, unconfirmed } = Route.useSearch();
  const navigate = useNavigate();
  const [email, setEmail] = useState(initialEmail);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((val) => Math.max(0, val - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function handleResend() {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      toast.error("Enter your email address first");
      return;
    }
    if (resending || cooldown > 0) return;
    setResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: cleanEmail,
        options: {
          emailRedirectTo: `${getSiteUrl()}/auth/confirm?email=${encodeURIComponent(cleanEmail)}&ts=${Date.now()}`,
        },
      });
      if (error) throw error;
      setCooldown(60);
      toast.success("Fresh verification link sent! Valid for 15 minutes.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not resend verification link.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <div className="liquid-glass rounded-3xl p-6 text-center sm:p-8">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gold-soft text-gold">
            <MailCheck className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-2xl font-bold">Check your email</h1>
          {unconfirmed === "true" && (
            <p role="alert" className="mt-3 rounded-2xl bg-gold-soft p-3 text-xs font-semibold text-foreground">
              Your email is not verified yet or your previous link expired. Request a new 15-minute verification link below.
            </p>
          )}
          <p className="mt-2 text-sm text-muted-foreground">
            We sent a verification link to <span className="font-semibold text-foreground">{email || "your inbox"}</span>. Click the link within <strong>15 minutes</strong> to activate your account.
          </p>

          <div className="mt-5 space-y-3 text-left">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your signup email"
            />
            <Button
              type="button"
              variant="gold"
              className="w-full rounded-full font-bold"
              onClick={handleResend}
              disabled={resending || cooldown > 0}
            >
              {resending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              {cooldown > 0 ? `Resend verification link in ${cooldown}s` : "Resend verification link"}
            </Button>
          </div>

          <Link to="/auth" className="mt-5 inline-block text-sm font-semibold text-muted-foreground hover:text-foreground">
            Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}