import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Logo } from "./Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function Footer() {
  const [email, setEmail] = useState("");
  return (
    <footer id="contact" className="border-t border-border bg-ink text-ink-foreground">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-6">
        <div className="space-y-4 lg:col-span-2">
          <div className="[&_span]:!text-white"><Logo /></div>
          <p className="max-w-sm text-sm leading-relaxed text-ink-foreground/70">
            Zealex Exchange is the premium way to trade gift cards and cryptocurrency at the best rates — with instant payouts and bank-grade security.
          </p>
          <form onSubmit={(e) => { e.preventDefault(); if (!email.trim()) return; setEmail(""); toast.success("Subscribed to live rate alerts!"); }} className="flex max-w-sm gap-2">
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email for rate alerts" className="rounded-full border-white/15 bg-white/5 text-ink-foreground placeholder:text-ink-foreground/45" />
            <Button type="submit" variant="gold" className="rounded-full px-5 font-bold">Subscribe</Button>
          </form>
        </div>

        <div className="space-y-2.5 text-sm">
          <p className="font-bold text-ink-foreground">Products</p>
          <ul className="space-y-2 text-ink-foreground/70">
            <li><Link to="/gift-card-exchange" className="hover:text-gold">Gift card exchange</Link></li>
            <li><Link to="/crypto-to-naira" className="hover:text-gold">Crypto exchange</Link></li>
            <li><Link to="/virtual-dollar-card" className="hover:text-gold">Virtual dollar card</Link></li>
            <li><Link to="/bill-payments" className="hover:text-gold">Bills &amp; eSIMs</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5 text-sm">
          <p className="font-bold text-ink-foreground">Company</p>
          <ul className="space-y-2 text-ink-foreground/70">
            <li><Link to="/legal/$slug" params={{ slug: "about" }} className="hover:text-gold">About us</Link></li>
            <li><Link to="/legal/$slug" params={{ slug: "about" }} className="hover:text-gold">Careers</Link></li>
            <li><Link to="/blog" className="hover:text-gold">Press</Link></li>
            <li><Link to="/legal/$slug" params={{ slug: "contact" }} className="hover:text-gold">Contact</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5 text-sm">
          <p className="font-bold text-ink-foreground">Support</p>
          <ul className="space-y-2 text-ink-foreground/70">
            <li><Link to="/legal/$slug" params={{ slug: "contact" }} className="hover:text-gold">Help center</Link></li>
            <li><Link to="/" hash="rates" className="hover:text-gold">Rate updates</Link></li>
            <li><Link to="/legal/$slug" params={{ slug: "aml" }} className="hover:text-gold">Security</Link></li>
            <li><Link to="/legal/$slug" params={{ slug: "about" }} className="hover:text-gold">Status</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5 text-sm">
          <p className="font-bold text-ink-foreground">Legal</p>
          <ul className="space-y-2 text-ink-foreground/70">
            <li><Link to="/legal/$slug" params={{ slug: "terms" }} className="hover:text-gold">Terms of service</Link></li>
            <li><Link to="/legal/$slug" params={{ slug: "privacy" }} className="hover:text-gold">Privacy policy</Link></li>
            <li><Link to="/legal/$slug" params={{ slug: "aml" }} className="hover:text-gold">AML policy</Link></li>
            <li><Link to="/legal/$slug" params={{ slug: "kyc-policy" }} className="hover:text-gold">KYC policy</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 px-4 py-6 text-center text-xs text-ink-foreground/65 sm:px-6">
        <p>Zealex Exchange is owned and operated by <strong className="text-ink-foreground">Jinfson Enterprises (RC 8786365)</strong>. All rights reserved.</p>
      </div>
    </footer>
  );
}