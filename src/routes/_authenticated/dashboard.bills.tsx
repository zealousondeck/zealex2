import { createFileRoute } from "@tanstack/react-router";
import {
  BookOpen,
  Cable,
  CircleDollarSign,
  Lightbulb,
  Phone,
  Wifi,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard/bills")({
  component: BillsPaymentPage,
});

const billServices = [
  { label: "Airtime", icon: Phone },
  { label: "Data", icon: Wifi },
  { label: "Electricity", icon: Lightbulb },
  { label: "Cable TV", icon: Cable },
  { label: "Betting Funding", icon: CircleDollarSign },
  { label: "Education PINs", icon: BookOpen },
];

function BillsPaymentPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <span className="inline-flex rounded-full bg-gold-soft px-3 py-1 text-xs font-bold text-gold-foreground">
          Coming soon
        </span>
        <h1 className="text-2xl font-bold sm:text-3xl">Bills Payment</h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Everyday payments from one place. These services are coming soon.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {billServices.map(({ label, icon: Icon }) => (
          <div
            key={label}
            className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-soft sm:p-5"
          >
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold-soft text-gold-foreground">
              <Icon className="h-5 w-5" />
            </span>
            <h2 className="mt-4 break-words text-sm font-semibold">{label}</h2>
            <span className="mt-3 inline-flex rounded-full bg-gold-soft px-2.5 py-1 text-[10px] font-bold text-gold-foreground">
              Coming soon
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}