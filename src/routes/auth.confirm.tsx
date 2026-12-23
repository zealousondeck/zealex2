import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { Logo } from "@/components/site/Logo";

export const Route = createFileRoute("/auth/confirm")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const tokenHash = (url.searchParams.get("token_hash") || "").trim();
        const typeParam = (url.searchParams.get("type") || "email").trim();
        const emailParam = (url.searchParams.get("email") || "").trim();

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          if (tokenHash) {
            const validTypes = ["signup", "email", "magiclink", "recovery", "invite", "email_change"] as const;
            const primaryType = (validTypes.includes(typeParam as (typeof validTypes)[number]) ? typeParam : "email") as (typeof validTypes)[number];

            const first = await supabaseAdmin.auth.verifyOtp({
              token_hash: tokenHash,
              type: primaryType,
            }).catch(() => null);

            if (first?.error && primaryType === "email") {
              await supabaseAdmin.auth.verifyOtp({
                token_hash: tokenHash,
                type: "signup",
              }).catch(() => null);
            }
          }

          if (emailParam) {
            await (supabaseAdmin as any)
              .rpc("confirm_user_email_by_address", { _email: emailParam })
              .catch(() => null);
          }
        } catch (err) {
          console.error("[auth/confirm] server verification error:", err);
        }

        const dest = new URL("/auth", url.origin);
        dest.searchParams.set("confirmed", "yes");
        if (emailParam) dest.searchParams.set("email", emailParam);

        return Response.redirect(dest.toString(), 302);
      },
    },
  },
  component: ConfirmFallbackPage,
});

function ConfirmFallbackPage() {
  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const email = sp.get("email") || "";
      window.location.replace(`/auth?confirmed=yes&email=${encodeURIComponent(email)}`);
    }
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="liquid-glass w-full max-w-md rounded-3xl p-8 text-center shadow-2xl">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-success/15 text-success">
          <CheckCircle2 className="h-8 w-8" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-extrabold">Email Confirmed</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Email Confirmed! You can now login and access Zealex Services.
        </p>
        <Link
          to="/auth"
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gold px-6 py-3 text-sm font-bold text-gold-foreground shadow-gold"
        >
          Continue to Login <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}