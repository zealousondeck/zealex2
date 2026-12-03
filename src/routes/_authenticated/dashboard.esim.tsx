import { createFileRoute } from "@tanstack/react-router";
import { Check, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/dashboard/esim")({
  component: EsimsPage,
});

const features = [
  "Instant delivery by QR code",
  "No physical SIM",
  "Pay from your Naira wallet",
];

function EsimsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-3">
        <span className="inline-flex rounded-full bg-gold-soft px-3 py-1 text-xs font-bold text-gold-foreground">
          Coming soon
        </span>
        <h1 className="text-2xl font-bold sm:text-3xl">eSIMs</h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Buy data eSIMs for travel and stay connected in many countries.
        </p>
      </div>
      <section className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-8">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gold-soft text-gold-foreground">
          <Smartphone className="h-6 w-6" />
        </div>
        <h2 className="mt-5 text-lg font-bold">Stay connected wherever you go</h2>
        <ul className="mt-4 space-y-3">
          {features.map((feature) => (
            <li key={feature} className="flex items-center gap-3 text-sm">
              <Check className="h-4 w-4 shrink-0 text-gold" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
        <Button variant="gold" disabled className="mt-7 w-full sm:w-auto">
          Notify me
        </Button>
      </section>
    </div>
  );
}