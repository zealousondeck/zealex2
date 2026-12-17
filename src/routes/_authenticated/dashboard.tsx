import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Wallet,
  ArrowLeftRight,
  Bell,
  User,
  LogOut,
  ShieldCheck,
  ArrowDownLeft,
  ArrowUpRight,
  Users,
  Megaphone,
  LayoutDashboard,
  Bitcoin,
  Gift,
  LifeBuoy,
  History,
  ChevronDown,
  Menu,
  X,
  CreditCard,
  Smartphone,
  ReceiptText,
  Moon,
  Sun,
  ChevronRight,
} from "lucide-react";
import { Logo } from "@/components/site/Logo";
import { BottomNav } from "@/components/dashboard/BottomNav";
import { ThemeProvider, useTheme } from "@/lib/theme";
import { useNotifications, useRealtimeSync } from "@/lib/dashboard-data";
import { useIsAdmin } from "@/lib/roles";
import { useAppSettings } from "@/lib/settings";
import { useGeoCountry, type PaystackCountryCode } from "@/lib/geo-wallets"; import { useAppLang, LANGUAGES, type AppLang } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { clearDepositAttempts } from "@/lib/deposit-attempts";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardLayout,
});

const walletItem = { to: "/dashboard", label: "Home", icon: LayoutDashboard, exact: true } as const;

const navItems = [
  { to: "/dashboard/deposit", label: "Deposit", icon: ArrowDownLeft, exact: false },
  { to: "/dashboard/withdraw", label: "Withdraw", icon: ArrowUpRight, exact: false },
  { to: "/dashboard/kyc", label: "Verification", icon: ShieldCheck, exact: false },
  { to: "/dashboard/referrals", label: "Referrals", icon: Users, exact: false },
  { to: "/dashboard/announcements", label: "Announcements", icon: Megaphone, exact: false },
  { to: "/dashboard/notifications", label: "Notifications", icon: Bell, exact: false },
  { to: "/dashboard/profile", label: "Profile", icon: User, exact: false },
] as const;

const exchangeGroup = {
  label: "Services",
  icon: ArrowLeftRight,
  items: [
    { to: "/dashboard/exchange", label: "Crypto Exchange", icon: Bitcoin, search: { tab: "crypto" as const, mode: "sell" as const } },
    { to: "/dashboard/exchange", label: "Gift Card Exchange", icon: Gift, search: { tab: "giftcard" as const, mode: "sell" as const } },
    { to: "/dashboard/transactions", label: "Transactions", icon: History, search: undefined },
  ],
} as const;

const servicesGroup = {
  label: "Services",
  items: [
    { to: "/dashboard/cards", label: "Virtual Dollar Card", icon: CreditCard },
    { to: "/dashboard/esim", label: "eSIMs", icon: Smartphone },
    { to: "/dashboard/bills", label: "Bills Payment", icon: ReceiptText },
  ],
} as const;

function DashboardLayout() {
  return (
    <ThemeProvider>
      <DashboardInner />
    </ThemeProvider>
  );
}

function DashboardInner() {
  const { theme, toggleTheme } = useTheme();

  useRealtimeSync();

  const navigate = useNavigate();
  const locationHref = useRouterState({ select: (state) => state.location.href });
  const queryClient = useQueryClient();

  const { data: notifications } = useNotifications();
  const { data: isAdmin } = useIsAdmin(); const { data: appSettings } = useAppSettings(); const { data: geo } = useGeoCountry(); const [lang, setLang] = useAppLang(); const COUNTRY_FLAGS: Record<PaystackCountryCode, string> = { NG: "🇳🇬", GH: "🇬🇭", KE: "🇰🇪", ZA: "🇿🇦", CI: "🇨🇮" }; const countryBadge = geo ? <span title={geo.name} className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/80 px-2 py-0.5 text-xs font-bold text-foreground">{COUNTRY_FLAGS[geo.country]} {geo.country}</span> : null; const isMaintenance = Boolean(appSettings?.maintenance_mode);
  const unread = (notifications ?? []).filter((n) => !n.read).length;

  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [cryptoOpen, setCryptoOpen] = useState(false);
  const [giftCardsOpen, setGiftCardsOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");

    const update = () => {
      setIsDesktop(media.matches);
      if (media.matches) setMobileNavOpen(false);
    };

    update();
    media.addEventListener("change", update);

    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileNavOpen(false);
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [locationHref]);

  // rest of DashboardInner...

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    const { data } = await supabase.auth.getUser();
    if (data.user?.id) clearDepositAttempts(data.user.id);
    await supabase.auth.signOut();
    toast.success("Signed out");
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">{isMaintenance && (<div role="status" className="border-b border-gold/40 bg-gold-soft px-4 py-2.5 text-center text-xs font-bold text-foreground sm:text-sm">Scheduled Maintenance Active: Some trading or payout services may be temporarily paused.</div>)}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 shadow-soft backdrop-blur-xl">
        <div className="relative mx-auto grid h-16 max-w-[1500px] grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center justify-start lg:shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-10 w-10 rounded-xl lg:hidden"
              onClick={() => setMobileNavOpen((open) => !open)}
              aria-label={mobileNavOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileNavOpen}
              aria-controls="dashboard-mobile-nav"
            >
              <Menu className="h-5 w-5" />
            </Button><div className="hidden lg:flex lg:items-center lg:gap-2"><Logo />{countryBadge}<select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as AppLang)} className="rounded-full border border-border bg-secondary/80 px-2 py-0.5 text-xs font-bold text-foreground">{(Object.keys(LANGUAGES) as AppLang[]).map((k) => (<option key={k} value={k}>{LANGUAGES[k].short}</option>))}</select></div>
          </div>

          <div className="flex items-center gap-1.5 justify-self-center lg:hidden"><Logo />{countryBadge}<select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as AppLang)} className="rounded-full border border-border bg-secondary/80 px-2 py-0.5 text-xs font-bold text-foreground">{(Object.keys(LANGUAGES) as AppLang[]).map((k) => (<option key={k} value={k}>{LANGUAGES[k].short}</option>))}</select></div>

          <nav aria-label="Main navigation" className="hidden min-w-0 flex-1 items-center justify-center gap-1 lg:flex">
            <Link
              to={walletItem.to}
              activeOptions={{ exact: walletItem.exact }}
              className="rounded-full border-b-2 border-transparent px-3 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              activeProps={{ className: "!border-gold bg-gold-soft/60 text-foreground" }}
            >Dashboard</Link><Link to="/dashboard/wallet" className="whitespace-nowrap rounded-full border-b-2 border-transparent px-3 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground" activeProps={{ className: "!border-gold bg-gold-soft/60 text-foreground" }}>Wallet</Link>
            {exchangeGroup.items.map((item) => (
              <Link
                key={item.label}
                to={item.to}
                search={item.search as never}
                className="whitespace-nowrap rounded-full border-b-2 border-transparent px-3 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                activeProps={{ className: "!border-gold bg-gold-soft/60 text-foreground" }}
              >
                {item.label === "Gift Card Exchange" ? "Gift Cards" : item.label === "Crypto Exchange" ? "Crypto" : "History"}
              </Link>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-1 rounded-full px-3 text-sm font-semibold text-muted-foreground">
                  Services <ChevronDown className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center" className="w-56 rounded-xl p-1.5">
                <DropdownMenuLabel className="px-3 py-2 text-xs text-muted-foreground">
                  Services
                </DropdownMenuLabel>
                {servicesGroup.items.map((item) => (
                  <DropdownMenuItem key={item.to} asChild className="rounded-lg px-3 py-2.5">
                    <Link to={item.to}>
                      <item.icon className="h-4 w-4" />
                      <span className="flex-1">{item.label}</span>
                      <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-bold text-gold-foreground">
                        Soon
                      </span>
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-1 rounded-full px-3 text-sm font-semibold text-muted-foreground">
                  More <ChevronDown className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center" className="w-52 rounded-xl p-1.5">
                <DropdownMenuLabel className="px-3 py-2 text-xs text-muted-foreground">Your workspace</DropdownMenuLabel>
                {navItems.filter((item) => item.label === "Referrals" || item.label === "Announcements").map((item) => (
                  <DropdownMenuItem key={item.to} asChild className="rounded-lg px-3 py-2.5">
                    <Link to={item.to}><item.icon className="h-4 w-4" />{item.label}</Link>
                  </DropdownMenuItem>
                ))}
                {isAdmin && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild className="rounded-lg px-3 py-2.5">
                      <Link to="/admin"><LayoutDashboard className="h-4 w-4" />Admin console</Link>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>

          <div className="flex min-w-0 items-center justify-end gap-1 lg:ml-auto">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-10 w-10 rounded-full"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}
            >
              {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>
            <Link
              to="/dashboard/notifications"
              className="relative hidden h-10 w-10 place-items-center rounded-full md:grid text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute right-0 top-0 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-gold-foreground">
                  {unread}
                </span>
              )}
            </Link>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-10 w-10 rounded-full border-border bg-card shadow-sm hover:border-gold/60 hover:bg-gold-soft focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Open profile menu"
                >
                  <User className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={10} className="w-56 rounded-xl p-1.5">
                <DropdownMenuLabel className="px-3 py-2 text-xs text-muted-foreground">Account</DropdownMenuLabel>
                <DropdownMenuItem asChild className="rounded-lg px-3 py-2.5">
                  <Link to="/dashboard/profile"><User className="h-4 w-4" />Profile</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg px-3 py-2.5">
                  <Link to="/dashboard/kyc"><ShieldCheck className="h-4 w-4" />Verification</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void handleSignOut()} className="rounded-lg px-3 py-2.5 text-destructive focus:bg-destructive/10 focus:text-destructive">
                  <LogOut className="h-4 w-4" />Sign out
                </DropdownMenuItem>
                
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <div
        className={cn("fixed inset-0 z-50", mobileNavOpen ? "visible" : "invisible pointer-events-none")}
        aria-hidden={!mobileNavOpen}
      >
        <button
          type="button"
          tabIndex={mobileNavOpen ? 0 : -1}
          aria-label="Close navigation menu"
          className={cn("absolute inset-0 bg-foreground/25 backdrop-blur-[2px] transition-opacity duration-300", mobileNavOpen ? "opacity-100" : "opacity-0")}
          onClick={() => setMobileNavOpen(false)}
        />
        <nav
          id="dashboard-mobile-nav"
          aria-label="Mobile navigation"
          className={cn("absolute inset-y-0 left-0 flex h-full w-[85%] max-w-sm flex-col border-r border-border bg-card shadow-card transition-transform duration-300", mobileNavOpen ? "translate-x-0" : "-translate-x-full")}
        >
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
            <Logo />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-10 w-10 rounded-xl lg:hidden"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-4">
            <div className="mx-auto flex max-w-3xl flex-col gap-1 pb-2">
              
              <Link
                to="/dashboard" onClick={() => setMobileNavOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"><LayoutDashboard className="h-5 w-5" />Dashboard</Link><Link to="/dashboard/wallet"
                onClick={() => setMobileNavOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <Wallet className="h-5 w-5" />Wallet
              </Link>
              <button
                type="button"
                onClick={() => setExchangeOpen((open) => !open)}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-left text-xs font-bold uppercase text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-expanded={exchangeOpen}
                aria-label={exchangeOpen ? "Collapse exchange menu" : "Expand exchange menu"}
              >
                <exchangeGroup.icon className="h-4 w-4" />
                <span className="flex-1">SERVICES</span>
                <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", exchangeOpen && "rotate-180")} />
              </button>
              {exchangeOpen && (
                <div className="ml-5 flex flex-col gap-1 border-l border-border pl-2">
                  <button
                    type="button"
                    onClick={() => setCryptoOpen((open) => !open)}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-muted-foreground hover:bg-secondary"
                    aria-expanded={cryptoOpen}
                  >
                    <Bitcoin className="h-4 w-4" /><span className="flex-1">Crypto</span>
                    <ChevronDown className={cn("h-4 w-4 transition-transform", cryptoOpen && "rotate-180")} />
                  </button>
                  {cryptoOpen && (
                    <div className="ml-5 flex flex-col gap-1 border-l border-border pl-2">
                      {(["buy", "sell"] as const).map((mode) => (
                        <Link
                          key={mode}
                          to="/dashboard/exchange"
                          search={{ tab: "crypto", mode }}
                          onClick={() => setMobileNavOpen(false)}
                          className="rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
                        >
                          {mode === "buy" ? "Buy Crypto" : "Sell Crypto"}
                        </Link>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setGiftCardsOpen((open) => !open)}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-muted-foreground hover:bg-secondary"
                    aria-expanded={giftCardsOpen}
                  >
                    <Gift className="h-4 w-4" /><span className="flex-1">Gift Cards</span>
                    <ChevronDown className={cn("h-4 w-4 transition-transform", giftCardsOpen && "rotate-180")} />
                  </button>
                  {giftCardsOpen && (
                    <div className="ml-5 flex flex-col gap-1 border-l border-border pl-2">
                      {(["buy", "sell"] as const).map((mode) => (
                        <Link
                          key={mode}
                          to="/dashboard/exchange"
                          search={{ tab: "giftcard", mode }}
                          onClick={() => setMobileNavOpen(false)}
                          className="rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
                        >
                          {mode === "buy" ? "Buy Gift Card" : "Sell Gift Card"}
                        </Link>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground">
                    <ArrowLeftRight className="h-4 w-4" /><span className="flex-1">Buy RMB</span>
                    <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-bold text-gold-foreground">Coming Soon</span>
                  </div>
                  <Link
                    to="/dashboard/bills"
                    onClick={() => setMobileNavOpen(false)}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <ReceiptText className="h-4 w-4" />Pay Bills
                  </Link><Link to="/dashboard/cards" onClick={() => setMobileNavOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground"><CreditCard className="h-4 w-4" />Virtual Dollar Card</Link><Link to="/dashboard/esim" onClick={() => setMobileNavOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground"><Smartphone className="h-4 w-4" />eSIMs</Link>
                </div>
              )}
              
              {[
                { to: "/dashboard/transactions", label: "Transactions", icon: History },
                { to: "/dashboard/referrals", label: "Rewards / Refer & Earn", icon: Users },
                { to: "/dashboard/kyc", label: "Verify KYC", icon: ShieldCheck },
                { to: "/dashboard/notifications", label: "Alerts", icon: Bell },
              ].map((item) => (
                <Link key={item.to} to={item.to} onClick={() => setMobileNavOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground">
                  <item.icon className="h-5 w-5" />{item.label}
                </Link>
              ))}
              {isAdmin && (
                <Link
                  to="/admin"
                  onClick={() => setMobileNavOpen(false)}
                  className="mt-2 flex items-center gap-3 rounded-xl border border-gold/40 bg-gold-soft px-3 py-3 text-sm font-bold text-foreground transition-colors hover:bg-gold hover:text-gold-foreground"
                >
                  <LayoutDashboard className="h-5 w-5" /><span className="flex-1">Admin console</span>
                </Link>
              )}
              <button
                type="button"
                onClick={() => setSupportOpen((open) => !open)}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-expanded={supportOpen}
                aria-controls="dashboard-mobile-support"
              >
                <LifeBuoy className="h-5 w-5" />
                <span className="flex-1">Support</span>
                <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", supportOpen && "rotate-180")} />
              </button>
              {supportOpen && (
                <div id="dashboard-mobile-support" className="ml-5 flex flex-col gap-3 border-l border-border py-2 pl-5">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      window.dispatchEvent(new Event("zealex:open-assistant"));
                    }}
                    className="text-left text-sm text-muted-foreground hover:text-foreground"
                  >
                    Live Assistant
                  </button>
                  <a
                    href="mailto:zealousreturn@gmail.com"
                    onClick={() => setMobileNavOpen(false)}
                    className="text-sm text-muted-foreground hover:text-foreground"
                  >
                    Contact Support · support@zealexexchange.com
                  </a>
                </div>
              )}
            </div>
          </div>
          <div className="shrink-0 border-t border-border px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <Link
              to="/dashboard/profile"
              onClick={() => setMobileNavOpen(false)}
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <User className="h-5 w-5" />Profile
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10"
            >
              <LogOut className="h-5 w-5" />Log out
            </button>
          </div>
        </nav>
      </div>

      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-7 sm:px-6 sm:pt-8 lg:pb-10 lg:px-8">
        <Outlet />
      </main>

      <BottomNav />
    </div>
  );
}


