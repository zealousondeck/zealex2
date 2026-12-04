import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { submitManualGiftCardTradeServer } from "./giftcard-exchange.server";

/**
 * Gift card exchange — reads the admin-managed `giftcard_rates` table and
 * records trades as real `transactions` rows (category "giftcard"). No
 * third-party provider: the Zealex desk reviews each trade and credits the
 * wallet when it approves the order.
 */

export type GiftCardRate = {
  id: string;
  brand: string;
  category: string;
  currency: string;
  card_type: string;
  buy_rate: number;
  sell_rate: number;
  min_amount: number;
  is_active: boolean;
};

/** Active, admin-managed rates (public read policy). */
export function useGiftCardRates() {
  return useQuery({
    queryKey: ["giftcard-rates"],
    queryFn: async (): Promise<GiftCardRate[]> => {
      const { data, error } = await supabase
        .from("giftcard_rates")
        .select("*")
        .eq("is_active", true)
        .order("brand", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as GiftCardRate[];
    },
  });
}

export type KycState = {
  status: "none" | "pending" | "approved" | "rejected";
  notes: string | null;
};

/** Latest KYC submission status for the signed-in user. */
export function useKycGate() {
  return useQuery<KycState>({
    queryKey: ["kyc", "gate"],
    queryFn: async (): Promise<KycState> => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) return { status: "none", notes: null };
      const { data, error } = await supabase
        .from("kyc_submissions")
        .select("id, status, review_notes")
        .eq("user_id", uid)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!data) return { status: "none", notes: null };
      return {
        status: data.status as KycState["status"],
        notes: (data.review_notes as string | null) ?? null,
      };
    },
  });
}

export type GiftCardTrade = {
  id: string;
  asset: string | null;
  amount: number;
  quantity: number | null;
  status: string;
  stage: string;
  reference: string;
  proof_path: string | null;
  reviewer_notes: string | null;
  created_at: string;
};

/** The signed-in user's gift card trades. */
export function useMyGiftCardTrades() {
  return useQuery({
    queryKey: ["transactions", "giftcard", "mine"],
    queryFn: async (): Promise<GiftCardTrade[]> => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) return [];
      const { data, error } = await supabase
        .from("transactions")
        .select(
          "id, asset, amount, quantity, status, stage, reference, proof_path, reviewer_notes, created_at",
        )
        .eq("user_id", uid)
        .eq("category", "giftcard")
        .order("created_at", { ascending: false })
        .limit(25);
      if (error) throw error;
      return (data ?? []) as unknown as GiftCardTrade[];
    },
  });
}

export type GiftCardTradeInput = {
  brand: string;
  currency: string;
  cardType: "Physical" | "E-code";
  country: string;
  amount: number;
  rate: number;
  minAmount: number;
  code: string;
  notes: string;
  file: File | null;
};

const MAX_FILE_BYTES = 2 * 1024 * 1024;

/** Creates a pending gift card trade: proof upload + real transaction record. */
export function useSubmitGiftCardTrade() {
  const qc = useQueryClient();
  const submitTrade = useServerFn(submitManualGiftCardTradeServer);
  return useMutation({
    mutationFn: async (input: GiftCardTradeInput) => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) throw new Error("You need to be signed in");

      if (!(input.amount > 0)) throw new Error("Enter a valid card value");
      if (input.minAmount > 0 && input.amount < input.minAmount)
        throw new Error(`Minimum accepted value is ${input.minAmount}`);
      if (!input.country.trim()) throw new Error("Enter the card country");
      if (input.cardType === "E-code")
        throw new Error("Manual E-code gift card review is not enabled yet. Do not submit redemption codes here.");
      if (input.cardType === "Physical" && input.notes.trim().length < 10)
        throw new Error("Describe the card in at least 10 characters");
      if (input.cardType === "Physical" && !input.file)
        throw new Error("Upload a clear photo of the gift card");
      if (
        input.file &&
        input.file.size > MAX_FILE_BYTES
      )
        throw new Error("Image must be 5 MB or smaller");

      // KYC must be approved before trading.
      const { data: kyc, error: kycError } = await supabase
        .from("kyc_submissions")
        .select("status")
        .eq("user_id", uid)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (kycError) throw new Error("Could not confirm your verification status");
      if (!kyc) throw new Error("Complete identity verification before trading — visit the KYC page");
      if (kyc.status !== "approved")
        throw new Error(
          kyc.status === "pending"
            ? "Your identity verification is still under review"
            : "Your identity verification was not approved — visit the KYC page",
        );

      const payout = computeNairaPayout(input.amount, input.rate);
      if (!(payout > 0)) throw new Error("Rate unavailable — please try again shortly");

      let proofPath: string | null = null;
      if (input.file) {
        if (!["image/jpeg", "image/png"].includes(input.file.type))
          throw new Error("Image must be JPEG or PNG");
        if (input.file.size > MAX_FILE_BYTES) throw new Error("Image must be 2 MB or smaller");
        const ext =
          input.file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const path = `${uid}/giftcard/${Date.now()}.${ext}`;
        const { error } = await supabase.storage.from("Trades").upload(path, input.file, { upsert: false });
        if (error) throw new Error("Unable to upload card proof; please retry");
        proofPath = path;
      }
      const result = await submitTrade({
        data: {
          brand: input.brand,
          currency: input.currency,
          cardType: input.cardType,
          country: input.country,
          amount: input.amount,
          notes: input.notes,
          proofPath: proofPath ?? undefined,
        },
      });
      return result;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["transactions"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}
