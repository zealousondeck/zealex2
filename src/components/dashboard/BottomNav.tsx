import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeftRight, Bell, Bitcoin, Gift, User, Wallet } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const exchangeOptions = [
  { tab: "crypto", mode: "buy", label: "Buy Crypto", icon: Bitcoin },
  { tab: "crypto", mode: "sell", label: "Sell Crypto", icon: Bitcoin },
  { tab: "giftcard", mode: "buy", label: "Buy Gift Card", icon: Gift },
  { tab: "giftcard", mode: "sell", label: "Sell Gift Card", icon: Gift },
] as const;

export function BottomNav() {
  const [exchangeOpen, setExchangeOpen] = useState(false);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur md:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-4 items-center px-1">
        <Link
          to="/dashboard/wallet"
          className="flex flex-col items-center gap-1 py-2.5 text-muted-foreground"
          activeProps={{ className: "text-gold" }}
        >
          <Wallet className="h-5 w-5" />
          <span className="text-[10px] font-semibold">Wallet</span>
        </Link>
        <Dialog open={exchangeOpen} onOpenChange={setExchangeOpen}>
          <DialogTrigger asChild>
            <button type="button" className="flex flex-col items-center gap-1 py-2.5 text-muted-foreground">
              <ArrowLeftRight className="h-5 w-5" />
              <span className="text-[10px] font-semibold">Exchange</span>
            </button>
          </DialogTrigger>
          <DialogContent className="max-w-sm rounded-2xl border-border bg-card">
            <DialogTitle>Choose a trade</DialogTitle>
            <div className="grid grid-cols-2 gap-3 pt-2">
              {exchangeOptions.map(({ tab, mode, label, icon: Icon }) => (
                <Link
                  key={`${tab}-${mode}`}
                  to="/dashboard/exchange"
                  search={{ tab, mode }}
                  onClick={() => setExchangeOpen(false)}
                  className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-background p-3 text-center text-sm font-semibold transition-colors hover:border-gold hover:bg-gold-soft/40"
                >
                  <Icon className="h-5 w-5 text-gold" />
                  {label}
                </Link>
              ))}
            </div>
          </DialogContent>
        </Dialog>
        <Link
          to="/dashboard/notifications"
          className="flex flex-col items-center gap-1 py-2.5 text-muted-foreground"
          activeProps={{ className: "text-gold" }}
        >
          <Bell className="h-5 w-5" />
          <span className="text-[10px] font-semibold">Alerts</span>
        </Link>
        <Link
          to="/dashboard/profile"
          className="flex flex-col items-center gap-1 py-2.5 text-muted-foreground"
          activeProps={{ className: "text-gold" }}
        >
          <User className="h-5 w-5" />
          <span className="text-[10px] font-semibold">Profile</span>
        </Link>
      </div>
      <div className="h-[env(safe-area-inset-bottom)]" />
    </nav>
  );
}
