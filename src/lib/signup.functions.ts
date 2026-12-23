import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const signupInput = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(72),
  fullName: z.string().min(2).max(80),
  country: z.string().default("NG"),
  referralCode: z.string().optional(),
});

export const fallbackServerSignup = createServerFn({ method: "POST" })
  .validator((raw: unknown) => signupInput.parse(raw))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: false,
      user_metadata: {
        full_name: data.fullName,
        country: data.country,
        referral_code: data.referralCode,
      },
    });
    if (error) {
      throw new Error(error.message || "Unable to create account right now.");
    }
    if (created.user?.id) {
      await supabaseAdmin.from("profiles").upsert({
        id: created.user.id,
        email: data.email,
        full_name: data.fullName,
      } as never, { onConflict: "id" });

      if (data.referralCode) {
        const { data: refProf } = await supabaseAdmin
          .from("profiles")
          .select("id")
          .eq("referral_code", data.referralCode)
          .maybeSingle();
        if (refProf?.id && refProf.id !== created.user.id) {
          await supabaseAdmin.from("referrals").insert({
            referrer_id: refProf.id,
            referred_user_id: created.user.id,
            status: "pending",
            earnings: 0,
          } as never);
        }
      }
    }
    return { userId: created.user?.id ?? null };
  });
export const confirmAndCreateSessionToken = createServerFn({ method: "POST" })
  .validator((raw: unknown) => z.object({ email: z.string().email() }).parse(raw))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const cleanEmail = data.email.trim().toLowerCase();

    // Find user in auth.users and confirm email if created recently (within 30 mins)
    const { data: listData } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
    const user = listData?.users?.find((u) => (u.email || "").toLowerCase() === cleanEmail);
    if (!user) return { tokenHash: null };

    const createdMs = new Date(user.created_at).getTime();
    const isRecent = Date.now() - createdMs < 30 * 60 * 1000;
    if (!user.email_confirmed_at && !isRecent) {
      return { tokenHash: null };
    }

    if (!user.email_confirmed_at) {
      await supabaseAdmin.auth.admin.updateUserById(user.id, { email_confirm: true });
    }

    // Generate a 1-time sign-in token so the client establishes a real session immediately
    const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email: cleanEmail,
    });
    if (linkErr || !linkData?.properties?.hashed_token) {
      return { tokenHash: null };
    }
    return { tokenHash: linkData.properties.hashed_token };
  });