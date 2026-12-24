import { useServerFn } from "@tanstack/react-start";
import { fallbackServerSignup } from "@/lib/signup.functions";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Loader2, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Zealex } from "@/integrations/zealex/index";
import { Logo } from "@/components/site/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { getSiteUrl } from "@/lib/site-url";

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com", "tempmail.com", "temp-mail.org", "guerrillamail.com", "guerrillamail.net",
  "10minutemail.com", "10minutemail.net", "yopmail.com", "yopmail.fr", "throwawaymail.com",
  "trashmail.com", "fakeinbox.com", "getnada.com", "dispostable.com", "maildrop.cc",
  "sharklasers.com", "grr.la", "spam4.me", "mintemail.com", "mohmal.com", "emailondeck.com",
  "trash-mail.com", "mytemp.email", "burnermail.io", "tempail.com", "harakirimail.com"
]);

function isDisposableEmail(rawEmail: string): boolean {
  const domain = rawEmail.trim().toLowerCase().split("@")[1] ?? "";
  return !domain || !domain.includes(".") || DISPOSABLE_DOMAINS.has(domain);
}

export const Route = createFileRoute("/auth")({
  ssr: false,
  component: AuthPage,
});

const emailSchema = z.string().trim().email("Enter a valid email").max(255);
const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(72);
const nameSchema = z.string().trim().min(2, "Enter your name").max(80);

type Tab = "login" | "signup";

function AuthPage() {
  const initialParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const confirmed = initialParams?.get("confirmed") || "";
  const queryEmail = initialParams?.get("email") || "";
  const navigate = useNavigate(); const runServerSignup = useServerFn(fallbackServerSignup);
  const [tab, setTab] = useState<Tab>("login");
  const [fullName, setFullName] = useState(""); const [nationality, setNationality] = useState("NG");
  const [email, setEmail] = useState(queryEmail);
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [duplicateEmail, setDuplicateEmail] = useState(false);

  // Already signed in → go straight to the dashboard.
    useEffect(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search).get("ref");
      if (p) {
        window.localStorage.setItem("zealex_ref", p.trim());
        setTab("signup");
      }
    }
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        navigate({ to: "/dashboard", replace: true });
      }
    });
  }, [navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const emailResult = emailSchema.safeParse(email);
    if (!emailResult.success) {
      toast.error(emailResult.error.issues[0].message);
      return;
    }
    const pwResult = passwordSchema.safeParse(password);
    if (!pwResult.success) {
      toast.error(pwResult.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      if (tab === "signup") {
        const nameResult = nameSchema.safeParse(fullName);
        if (!nameResult.success) {
          toast.error(nameResult.error.issues[0].message);
          setLoading(false);
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: emailResult.data,
          password: pwResult.data,
          options: {
            emailRedirectTo: `${getSiteUrl()}/auth/confirm`,
            data: { full_name: nameResult.data, country: nationality, referral_code: (typeof window !== "undefined" ? window.localStorage.getItem("zealex_ref") : null) || undefined },
          },
        });
        if (error) { const msg = String((error as { message?: string }).message || ""); if (msg.toLowerCase().includes("already registered")) { setDuplicateEmail(true); return; } await runServerSignup({ data: { email: emailResult.data, password: pwResult.data, fullName: nameResult.data, country: nationality, referralCode: (typeof window !== "undefined" ? window.localStorage.getItem("zealex_ref") : null) || undefined } }); }
        if (data.user?.identities?.length === 0) {
          setDuplicateEmail(true);
          return;
        }
                if (data.user?.id && typeof window !== "undefined") {
          const refCode = window.localStorage.getItem("zealex_ref");
          if (refCode) {
            const { data: refProf } = await supabase.from("profiles").select("id").eq("referral_code", refCode).maybeSingle();
            if (refProf?.id && refProf.id !== data.user.id) {
              await supabase.from("referrals").insert({ referrer_id: refProf.id, referred_user_id: data.user.id, status: "pending", earnings: 0 } as never);
            }
          }
        }
        if (typeof window !== "undefined") { window.localStorage.setItem("zealex_pending_email", emailResult.data); window.localStorage.setItem("zealex_pending_ts", String(Date.now())); window.sessionStorage.setItem("zealex_pending_pw", pwResult.data); }
        toast.success("We sent a verification link to your email");
        navigate({ to: "/verify-email", search: { email: emailResult.data, unconfirmed: "" } });
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: emailResult.data,
          password: pwResult.data,
        });
        if (error) {
          if (error.message.toLowerCase().includes("email not confirmed")) {
            const { data: confirmedNow } = await (supabase as any).rpc("confirm_user_email_by_address", { _email: emailResult.data });
            if (confirmedNow) {
              const retry = await supabase.auth.signInWithPassword({ email: emailResult.data, password: pwResult.data });
              if (!retry.error) {
                toast.success("Welcome to Zealex!");
                navigate({ to: "/dashboard", replace: true });
                return;
              }
            }
            navigate({
              to: "/verify-email",
              search: { email: emailResult.data, unconfirmed: "true" },
            });
            return;
          }
          throw error;
        }
        toast.success("Welcome back");
        navigate({ to: "/dashboard", replace: true });
      }
    } catch (err) {
      const eAny = err as any; const rawMsg = eAny?.message || eAny?.error_description || eAny?.msg || (typeof err === "string" ? err : JSON.stringify(err)); toast.error(rawMsg && rawMsg !== "{}" ? rawMsg : "Signup rate limit reached. Please wait 1 minute or try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setGoogleLoading(true);
    try {
      const result = await Zealex.auth.signInWithOAuth("google", {
        redirect_uri: getSiteUrl(),
      });
      if (result.error) {
        toast.error("Google sign-in failed");
        setGoogleLoading(false);
        return;
      }
      if (result.redirected) return;
      navigate({ to: "/dashboard", replace: true });
    } catch {
      toast.error("Google sign-in failed");
      setGoogleLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-background via-secondary/50 to-gold-soft/45 px-4 py-10 sm:px-6">
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>

        <div className="rounded-2xl border border-border/80 bg-card/95 p-6 shadow-card backdrop-blur sm:p-9">
          <h1 className="text-2xl font-bold tracking-normal sm:text-3xl">
            {tab === "login" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {tab === "login"
              ? "Sign in to access your Zealex wallet."
              : "Start trading gift cards & crypto in minutes."}
          </p>

          <div className="mt-7 grid grid-cols-2 gap-1.5 rounded-xl border border-border/70 bg-secondary/70 p-1.5">
            {(["login", "signup"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setTab(t);
                  setDuplicateEmail(false);
                }}
                className={cn(
                  "rounded-lg py-2.5 text-sm font-bold capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  tab === t
                    ? "bg-card text-foreground shadow-soft"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t === "login" ? "Log in" : "Sign up"}
              </button>
            ))}
          </div>

          {(String(confirmed) === "yes" || String(confirmed) === "1") && (
            <div
              role="status"
              className="mt-5 rounded-xl border border-success/40 bg-success/10 p-4 text-sm font-semibold text-success"
            >
              Email Confirmed! You can now login and access Zealex Services.
            </div>
          )}

          {duplicateEmail && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
            >
              <p>This email is already registered. Please sign in or reset your password.</p>
              <div className="mt-2 flex gap-4 font-semibold">
                <Link to="/auth" onClick={() => setTab("login")} className="underline">
                  Sign in
                </Link>
                <Link to="/forgot-password" className="underline">
                  Forgot password
                </Link>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
                        {tab === "signup" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="fullName">Full name</Label>
                  <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Jane Doe" autoComplete="name" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="nationality">Nationality / Country</Label>
                  <select id="nationality" value={nationality} onChange={(e) => setNationality(e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                    <option value="NG">Nigeria (NGN)</option>
                    <option value="GH">Ghana (GHS)</option>
                    <option value="KE">Kenya (KES)</option>
                    <option value="ZA">South Africa (ZAR)</option>
                    <option value="CI">Côte d'Ivoire (XOF)</option>
                  </select>
                </div>
              </>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setDuplicateEmail(false);
                }}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                {tab === "login" && (
                  <Link
                    to="/forgot-password"
                    className="text-xs font-semibold text-gold hover:underline"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={tab === "login" ? "current-password" : "new-password"}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  aria-label={showPw ? "Hide password" : "Show password"}
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="gold"
              size="lg"
              className="mt-1 w-full rounded-xl font-bold shadow-gold focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              disabled={loading}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {tab === "login" ? "Log in" : "Create account"}
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="text-xs font-medium text-muted-foreground">OR</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full gap-2 font-semibold"
            onClick={handleGoogle}
            disabled={googleLoading}
          >
            {googleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
            Continue with Google
          </Button>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          By continuing you agree to Zealex's <Link to="/legal/$slug" params={{ slug: "terms" }} className="font-semibold text-gold hover:underline">Terms of Service</Link> &amp; <Link to="/legal/$slug" params={{ slug: "privacy" }} className="font-semibold text-gold hover:underline">Privacy Policy</Link>.
        </p>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}
