import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Wallet = {
  id: string;
  user_id: string;
  currency: string;
  balance: number;
  updated_at: string;
};

export type Transaction = {
  id: string;
  user_id: string;
  type: string;
  category: string;
  asset: string;
  amount: number;
  quantity: number | null;
  status: string;
  stage: string;
  reference: string;
  created_at: string;
  reviewer_notes?: string | null;
};

export type AppNotification = {
  id: string;
  user_id: string;
  title: string;
  body: string | null;
  category: string;
  read: boolean;
  created_at: string;
};

export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  phone: string | null;
  referral_code: string | null;
  referred_by: string | null;
  created_at: string;
};

export function useProfile() {
  return useQuery({
    queryKey: ["profile"],
    queryFn: async (): Promise<Profile | null> => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", uid)
        .maybeSingle();
      if (error) throw error;
      return data as Profile | null;
    },
  });
}

export function useWallet() {
  return useQuery({
    queryKey: ["wallet"],
    queryFn: async (): Promise<Wallet | null> => {
      const { data, error } = await supabase
        .from("wallets")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as Wallet | null;
    },
  });
}

export function useTransactions(limit?: number) {
  return useQuery({
    queryKey: ["transactions", limit ?? "all"],
    queryFn: async (): Promise<Transaction[]> => {
      const [tradeResult, depositResult, withdrawalResult] = await Promise.all([
        supabase
        .from("transactions")
        .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("deposit_requests")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("withdrawal_requests")
          .select("*")
          .order("created_at", { ascending: false }),
      ]);
      if (tradeResult.error) throw tradeResult.error;
      if (depositResult.error) throw depositResult.error;
      if (withdrawalResult.error) throw withdrawalResult.error;

      const depRefs = new Set((depositResult.data ?? []).map((r) => r.reference).filter(Boolean));
      const witRefs = new Set((withdrawalResult.data ?? []).map((r) => r.reference).filter(Boolean));
      const trades = ((tradeResult.data ?? []) as Transaction[])
        .filter((tx) => {
          if (tx.category === "deposit" && depRefs.has(tx.reference)) return false;
          if (tx.category === "withdrawal" && witRefs.has(tx.reference)) return false;
          return true;
        })
        .map((tx) => ({
          ...tx,
          stage: ["approved", "completed", "paid", "successful"].includes(tx.status.toLowerCase()) ? "paid" : tx.stage,
        }));
      const deposits = (depositResult.data ?? []).map((row) => ({
        id: `deposit:${row.id}`,
        user_id: row.user_id,
        type: "deposit",
        category: "deposit",
        asset: row.currency || "NGN",
        amount: Number(row.amount),
        quantity: null,
        status: row.status,
        stage: ["approved", "completed", "paid", "successful"].includes(String(row.status).toLowerCase()) ? "paid" : row.stage,
        reference: row.reference,
        created_at: row.created_at,
        reviewer_notes: row.note,
      }));
      const withdrawals = (withdrawalResult.data ?? []).map((row) => ({
        id: `withdrawal:${row.id}`,
        user_id: row.user_id,
        type: "withdraw",
        category: "withdrawal",
        asset: "NGN",
        amount: Number(row.amount),
        quantity: null,
        status: row.status,
        stage: ["approved", "completed", "paid", "successful"].includes(String(row.status).toLowerCase()) ? "paid" : row.stage,
        reference: row.reference,
        created_at: row.created_at,
        reviewer_notes: row.note,
      }));
      const all = [...trades, ...deposits, ...withdrawals].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
      return limit ? all.slice(0, limit) : all;
    },
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: ["notifications"],
    queryFn: async (): Promise<AppNotification[]> => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as AppNotification[];
    },
  });
}

/** Subscribes to realtime changes for the signed-in user's transactions & notifications. */
export function useRealtimeSync() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel("dashboard-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "transactions" }, () => {
        queryClient.invalidateQueries({ queryKey: ["transactions"] });
        queryClient.invalidateQueries({ queryKey: ["wallet"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () =>
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("notifications").update({ read: true }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("notifications")
        .update({ read: true })
        .eq("read", false);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
}
