import { supabase } from "@/integrations/supabase/client";

export const Zealex = {
  auth: {
    signInWithOAuth: async (_provider: "google", opts?: { redirect_uri?: string }) => {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: opts?.redirect_uri || (typeof window !== "undefined" ? `${window.location.origin}/dashboard` : undefined) },
      });
      return { error };
    },
  },
};