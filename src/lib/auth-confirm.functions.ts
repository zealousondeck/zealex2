import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const confirmEmailByLinkServer = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ email: z.string().email() }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const user = (list?.users ?? []).find((item) => (item.email ?? "").toLowerCase() === data.email.toLowerCase());
    if (!user) throw new Error("Account not found. Please sign up again.");
    if (!user.email_confirmed_at) {
      await supabaseAdmin.auth.admin.updateUserById(user.id, { email_confirm: true });
    }
    const { data: linkData, error } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email: data.email,
    });
    if (error || !linkData?.properties?.hashed_token) {
      return { confirmed: true, tokenHash: null };
    }
    return { confirmed: true, tokenHash: linkData.properties.hashed_token };
  });