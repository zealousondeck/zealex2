import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, Moon, Sun, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "./Logo";
import { cn } from "@/lib/utils";

const links = [
  { label: "Rates", to: "/", hash: "rates" },
  { label: "How it works", to: "/", hash: "how" },
  { label: "Features", to: "/", hash: "features" },
  { label: "Blog", to: "/blog" },
  { label: "FAQ", to: "/", hash: "faq" },
  { label: "Contact", to: "/legal/$slug", slug: "contact" },
] as const;

type SiteLink = (typeof links)[number];

function NavItem({ link, className, onClick }: { link: SiteLink; className: string; onClick?: () => void }) {
  if ("slug" in link) {
    return (
      <Link to="/legal/$slug" params={{ slug: link.slug }} onClick={onClick} className={className}>
        {link.label}
      </Link>
    );
  }
  if (link.to === "/blog") {
    return (
      <Link to="/blog" onClick={onClick} className={className}>
        {link.label}
      </Link>
    );
  }
  return (
    <Link to="/" hash={link.hash} onClick={onClick} className={className}>
      {link.label}
    </Link>
  );
}

export function Navbar() {
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    if (typeof document !== "undefined") {
      const saved = window.localStorage.getItem("zealex_theme");
      const isDark = saved ? saved === "dark" : document.documentElement.classList.contains("dark");
      document.documentElement.classList.toggle("dark", isDark);
      setDark(isDark);
    }
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", next);
      window.localStorage.setItem("zealex_theme", next ? "dark" : "light");
    }
  }

  return (
    <header className="sticky top-2 z-50 mx-3 rounded-full bg-background/85 shadow-soft backdrop-blur-2xl">
      <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto_1fr] items-center px-4 sm:px-6 lg:flex lg:justify-between lg:px-8">
        <div className="flex items-center lg:order-1">
          <button
            className="grid h-10 w-10 place-items-center rounded-full text-foreground transition-colors hover:bg-secondary lg:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label="Toggle menu"
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Logo className="hidden lg:inline-flex" />
        </div>

        <div className="justify-self-center lg:hidden">
          <Logo />
        </div>

        <nav style={{ borderRadius: "9999px" }} className="hidden items-center gap-1 lg:order-2 lg:flex">
          {links.map((l) => (
            <NavItem
              key={l.label}
              link={l}
              className="rounded-full px-3.5 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            />
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:order-3 lg:flex">
          <Button type="button" variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme" className="h-10 w-10 rounded-full">
            {dark ? <Sun className="h-4 w-4 text-gold" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" className="rounded-full font-semibold" asChild>
            <Link to="/auth">Log in</Link>
          </Button>
          <Button variant="gold" className="rounded-full px-5 font-semibold" asChild>
            <Link to="/auth">Get started</Link>
          </Button>
        </div>

        <div className="flex items-center gap-1.5 justify-self-end lg:hidden">
          <button type="button" onClick={toggleTheme} aria-label="Toggle theme" className="grid h-9 w-9 place-items-center rounded-full border border-border bg-card text-foreground">
            {dark ? <Sun className="h-4 w-4 text-gold" /> : <Moon className="h-4 w-4" />}
          </button>
          <Link
            to="/auth"
            aria-label="Account"
            className="grid h-9 w-9 place-items-center rounded-full border border-border bg-card text-foreground shadow-sm"
          >
            <UserRound className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {open && (
        <div className="mx-3 mt-2 overflow-hidden rounded-3xl border border-white/25 bg-card/95 p-4 shadow-2xl backdrop-blur-2xl lg:hidden">
          <div className="flex flex-col gap-1">
            {links.map((l) => (
              <NavItem
                key={l.label}
                link={l}
                onClick={() => setOpen(false)}
                className="rounded-2xl px-4 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              />
            ))}
            <div className="mt-2 flex flex-col gap-2">
              <Button variant="outline" className="w-full rounded-full font-semibold" asChild>
                <Link to="/auth">Log in</Link>
              </Button>
              <Button variant="gold" className="w-full rounded-full font-semibold" asChild>
                <Link to="/auth">Get started</Link>
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}