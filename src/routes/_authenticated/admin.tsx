import { createFileRoute, Link, Outlet, redirect, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, Users, ShieldCheck, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Wallet, Megaphone, Settings as SettingsIcon, History, LogOut, Home, DollarSign, Bitcoin, Gift, Bell, Users2, KeyRound, Menu, X, MoreHorizontal } from "lucide-react";
import { Logo } from "@/components/site/Logo";
import { ThemeProvider } from "@/lib/theme";
import { ThemeToggle } from "@/components/dashboard/ThemeToggle";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useMyPermissions, type Permission } from "@/lib/permissions";
import { clearDepositAttempts } from "@/lib/deposit-attempts";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async () => {
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id;
    if (!uid) throw redirect({ to: "/auth" });
    const { data: roles, error } = await supabase.from("user_roles").select("role").eq("user_id", uid);
    if (error) throw redirect({ to: "/dashboard" });
    const STAFF = ["admin", "super_admin", "staff_admin", "finance", "support", "kyc_officer", "moderator"];
    if (!(roles ?? []).some((r) => STAFF.includes(String(r.role)))) throw redirect({ to: "/dashboard" });
  },
  component: () => <ThemeProvider><Inner /></ThemeProvider>,
});

type NavItem = { to: string; label: string; icon: LucideIcon; exact?: boolean; perm: Permission };
const NAV: NavItem[] = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true, perm: "view_admin" },
  { to: "/admin/users", label: "Users", icon: Users, perm: "manage_users" },
  { to: "/admin/roles", label: "Roles", icon: KeyRound, perm: "manage_roles" },
  { to: "/admin/kyc", label: "KYC Review", icon: ShieldCheck, perm: "review_kyc" },
  { to: "/admin/rates", label: "Rates", icon: DollarSign, perm: "manage_rates" },
  { to: "/admin/exchange", label: "Crypto Orders", icon: Bitcoin, perm: "manage_transactions" },
  { to: "/admin/giftcards", label: "Gift Cards", icon: Gift, perm: "manage_transactions" },
  { to: "/admin/deposits", label: "Deposits", icon: ArrowDownLeft, perm: "manage_deposits" },
  { to: "/admin/withdrawals", label: "Withdrawals", icon: ArrowUpRight, perm: "manage_withdrawals" },
  { to: "/admin/transactions", label: "Transactions", icon: ArrowLeftRight, perm: "manage_transactions" },
  { to: "/admin/wallets", label: "Wallets", icon: Wallet, perm: "manage_wallets" },
  { to: "/admin/referrals", label: "Referrals", icon: Users2, perm: "manage_referrals" },
  { to: "/admin/notifications", label: "Notifications", icon: Bell, perm: "send_notifications" },
  { to: "/admin/announcements", label: "Announcements", icon: Megaphone, perm: "manage_announcements" },
  { to: "/admin/settings", label: "Settings", icon: SettingsIcon, perm: "manage_settings" },
  { to: "/admin/audit", label: "Audit Logs", icon: History, perm: "view_audit" },
];
function Inner() {
  const navigate = useNavigate();
  const locationHref = useRouterState({ select: (s) => s.location.href });
  const qc = useQueryClient();
  const { permissions } = useMyPermissions();
  const visible = NAV.filter((n) => permissions.has(n.perm));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => { setMobileNavOpen(false); }, [locationHref]);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    const { data } = await supabase.auth.getUser();
    if (data.user?.id) clearDepositAttempts(data.user.id);
    await supabase.auth.signOut();
    toast.success("Signed out");
    navigate({ to: "/auth", replace: true });
  }

  const bottomTabs = [
    visible.find((i) => i.to === "/admin"),
    visible.find((i) => i.to === "/admin/deposits"),
    visible.find((i) => i.to === "/admin/withdrawals"),
    visible.find((i) => i.to === "/admin/kyc"),
  ].filter((x): x is NavItem => Boolean(x));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border bg-card px-4 py-6 md:flex">
        <div className="flex items-center justify-between px-2">
          <Logo />
          <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-gold-foreground">Admin</span>
        </div>
        <nav className="mt-8 flex flex-1 flex-col gap-1 overflow-y-auto">
          {visible.map((item) => (
            <Link key={item.to} to={item.to} activeOptions={{ exact: item.exact }} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground" activeProps={{ className: "bg-gold-soft text-foreground" }}>
              <item.icon className="h-5 w-5" /><span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="mt-4 flex flex-col gap-1">
          <Link to="/dashboard" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground">
            <Home className="h-4 w-4" /> User dashboard
          </Link>
          <Button variant="ghost" className="justify-start gap-3 font-semibold text-muted-foreground" onClick={signOut}>
            <LogOut className="h-5 w-5" /> Sign out
          </Button>
        </div>
      </aside>
      <div className="md:pl-64">
        <header className="sticky top-2 z-30 mx-3 rounded-3xl border border-border/80 bg-background/90 shadow-soft backdrop-blur-xl md:top-0 md:mx-0 md:rounded-none md:border-x-0 md:border-t-0 md:shadow-none">
          <div className="grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:px-6 md:flex md:justify-between">
            <div className="flex items-center justify-start md:hidden">
              <Button type="button" variant="ghost" size="icon" onClick={() => setMobileNavOpen((o) => !o)} aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </div>
            <div className="flex items-center gap-2 justify-self-center md:hidden">
              <Logo />
              <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-black uppercase text-gold-foreground">Admin</span>
            </div>
            <div className="hidden text-sm font-semibold text-muted-foreground md:block">Zealex Admin Console</div>
            <div className="flex items-center justify-end gap-2"><ThemeToggle /></div>
          </div>
        </header>

        <div className={cn("fixed inset-0 z-50 md:hidden", mobileNavOpen ? "visible" : "invisible pointer-events-none")}>
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-foreground/25 backdrop-blur-[2px]" onClick={() => setMobileNavOpen(false)} />
          <nav className={cn("absolute inset-y-2 left-2 flex h-[calc(100%-1rem)] w-[85%] max-w-sm flex-col overflow-hidden rounded-3xl border border-white/30 bg-card shadow-2xl transition-transform duration-300", mobileNavOpen ? "translate-x-0" : "-translate-x-[110%]")}>
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
              <div className="flex items-center gap-2"><Logo /><span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-black uppercase text-gold-foreground">Admin</span></div>
              <Button type="button" variant="ghost" size="icon" onClick={() => setMobileNavOpen(false)}><X className="h-5 w-5" /></Button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-4">
              <div className="flex flex-col gap-1">
                {visible.map((item) => (
                  <Link key={item.to} to={item.to} activeOptions={{ exact: item.exact }} onClick={() => setMobileNavOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground" activeProps={{ className: "bg-gold-soft text-foreground" }}>
                    <item.icon className="h-5 w-5" /><span>{item.label}</span>
                  </Link>
                ))}
              </div>
            </div>
            <div className="shrink-0 border-t border-border px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <Link to="/dashboard" onClick={() => setMobileNavOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground"><Home className="h-5 w-5" /> User Dashboard</Link>
              <button type="button" onClick={() => void signOut()} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-destructive hover:bg-destructive/10"><LogOut className="h-5 w-5" /> Sign out</button>
            </div>
          </nav>
        </div>

        <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 md:pb-16"><Outlet /></main>

        <nav aria-label="Admin mobile bottom navigation" className="fixed inset-x-2 bottom-2 z-30 rounded-3xl border border-border/80 bg-background/90 px-2 py-1.5 shadow-card backdrop-blur-xl md:hidden">
          <div className="grid grid-cols-5 items-center gap-1">
            {bottomTabs.map((item) => (
              <Link key={item.to} to={item.to} activeOptions={{ exact: item.exact }} className="flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[10px] font-semibold text-muted-foreground hover:text-foreground" activeProps={{ className: "bg-gold-soft text-foreground font-bold" }}>
                <item.icon className="h-4 w-4" /><span className="truncate max-w-[60px]">{item.label.replace(" Review", "")}</span>
              </Link>
            ))}
            <button type="button" onClick={() => setMobileNavOpen(true)} className="flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[10px] font-semibold text-muted-foreground hover:text-foreground">
              <MoreHorizontal className="h-4 w-4" /><span>More</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}