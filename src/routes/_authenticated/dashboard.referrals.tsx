import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Copy, Trophy, Users, Coins } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/lib/dashboard-data";
import { nairaFormatter } from "@/lib/market-data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard/referrals")({
  component: ReferralsPage,
});

type LeaderRow = {
  referrer_id: string;
  display_name: string;
  referrals_count: number;
  total_earnings: number;
};

type MyRef = {
  id: string;
  referred_user_id: string;
  earnings: number;
  status: string;
  created_at: string;
};

function ReferralsPage() {
  const { data: profile } = useProfile();

  const { data: leaderboard = [] } = useQuery({
    queryKey: ["referral-leaderboard"],
    queryFn: async () => {
      const { data } = await supabase.from("referral_leaderboard").select("*").limit(20);
      return (data ?? []) as LeaderRow[];
    },
  });

  const { data: myReferrals = [] } = useQuery({
    queryKey: ["my-referrals"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_my_referrals");
      if (!error && Array.isArray(data)) {
        return data as (MyRef & { referred_name?: string; referred_email?: string })[];
      }
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) return [] as (MyRef & { referred_name?: string; referred_email?: string })[];
      const { data: rows } = await supabase
        .from("referrals")
        .select("*")
        .eq("referrer_id", uid)
        .order("created_at", { ascending: false });
      return (rows ?? []) as (MyRef & { referred_name?: string; referred_email?: string })[];
    },
  });

  const myRank = profile ? leaderboard.findIndex((r) => r.referrer_id === profile.id) + 1 : 0;
  const myEarnings = myReferrals.reduce((s, r) => s + Number(r.earnings), 0);
  const code = profile?.referral_code ?? "—";
  const link = typeof window !== "undefined" ? `${window.location.origin}/auth?ref=${code}` : "";

  function copy() {
    navigator.clipboard.writeText(link);
    toast.success("Referral link copied");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl">Refer &amp; Earn</h1>
        <p className="text-sm text-muted-foreground">Invite friends to Zealex Exchange and earn instant cash bonuses when they trade.</p>
      </div>

      <div className="rounded-2xl border border-gold/40 bg-gold-soft/20 p-5">
        <p className="text-xs font-extrabold uppercase tracking-wider text-gold">How Refer &amp; Earn Works</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 text-sm">
          <div className="rounded-xl border border-border bg-card p-3.5">
            <span className="font-display text-xs font-extrabold text-gold">STEP 1</span>
            <p className="mt-1 font-bold">Share Your Link</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Copy your unique referral link below and send it to friends on WhatsApp, Instagram, or X.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <span className="font-display text-xs font-extrabold text-gold">STEP 2</span>
            <p className="mt-1 font-bold">Friend Registers &amp; Trades</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Your friend signs up with your link and completes a qualifying crypto or gift card trade.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <span className="font-display text-xs font-extrabold text-gold">STEP 3</span>
            <p className="mt-1 font-bold">Earn Instant Cash</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Your referral bonus is credited automatically to your Zealex wallet — withdraw anytime.</p>
          </div>
        </div>
      </div>

      <div className="rounded-3xl bg-gradient-ink p-6 text-ink-foreground shadow-card">
        <p className="text-sm font-medium text-ink-foreground/70">Your referral code</p>
        <div className="mt-2 flex items-center gap-3">
          <span className="text-3xl font-bold tracking-widest">{code}</span>
          <button onClick={copy} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold">
            <Copy className="mr-1 inline h-3 w-3" /> Copy link
          </button>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-3">
          <Stat icon={Trophy} label="Rank" value={myRank > 0 ? `#${myRank}` : "—"} />
          <Stat icon={Users} label="Referred" value={String(myReferrals.length)} />
          <Stat icon={Coins} label="Earnings" value={nairaFormatter.format(myEarnings)} />
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">
          Leaderboard
        </h2>
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          {leaderboard.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">Be the first to invite a friend!</p>
          ) : (
            <ul className="divide-y divide-border">
              {leaderboard.map((row, i) => {
                const isMe = profile?.id === row.referrer_id;
                return (
                  <li
                    key={row.referrer_id}
                    className={cn("flex items-center gap-3 px-4 py-3", isMe && "bg-gold-soft")}
                  >
                    <span
                      className={cn(
                        "grid h-8 w-8 place-items-center rounded-full text-sm font-bold",
                        i === 0
                          ? "bg-gold text-gold-foreground"
                          : i < 3
                            ? "bg-secondary text-foreground"
                            : "bg-muted text-muted-foreground",
                      )}
                    >
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">
                        {row.display_name} {isMe && <span className="text-gold">(you)</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {row.referrals_count} referred
                      </p>
                    </div>
                    <span className="font-bold text-gold">
                      {nairaFormatter.format(Number(row.total_earnings))}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">
          Your referred users
        </h2>
        <div className="rounded-2xl border border-border bg-card">
          {myReferrals.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No referrals yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {myReferrals.map((r) => (
                <li key={r.id} className="flex items-center justify-between px-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold">{r.referred_name || `User ${r.referred_user_id.slice(0, 8)}`} <span className="ml-1.5 rounded-full bg-secondary px-2 py-0.5 text-[10px] uppercase text-muted-foreground">{r.status}</span></p>
                    <p className="text-xs text-muted-foreground">
                      Joined {new Date(r.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="font-bold text-gold">
                    {nairaFormatter.format(Number(r.earnings))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl bg-white/10 p-3">
      <Icon className="mb-1 h-4 w-4 text-gold" />
      <p className="text-[10px] uppercase tracking-wide text-ink-foreground/60">{label}</p>
      <p className="text-lg font-bold">{value}</p>
    </div>
  );
}
