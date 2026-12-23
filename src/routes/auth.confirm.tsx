import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/auth/confirm")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const tokenHash = (url.searchParams.get("token_hash") || "").trim();
        const typeParam = (url.searchParams.get("type") || "email").trim();
        const emailParam = (url.searchParams.get("email") || "").trim();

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

        const dest = new URL("/auth", url.origin);
        dest.searchParams.set("confirmed", "yes");
        if (emailParam) dest.searchParams.set("email", emailParam);

        return new Response(null, {
          status: 302,
          headers: {
            Location: dest.toString(),
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});