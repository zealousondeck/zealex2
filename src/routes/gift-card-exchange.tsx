
import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Gift, ShieldCheck, Wallet, Clock } from "lucide-react";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";

export const Route = createFileRoute("/gift-card-exchange")({
  head: () => ({
    meta: [
      {
        title: "Gift Card Exchange in Nigeria | Zealex Exchange",
      },
      {
        name: "description",
        content:
          "Explore gift card exchange options in Nigeria with Zealex Exchange. Check supported gift cards, view available rates and manage your transactions securely.",
      },
      {
        property: "og:title",
        content: "Gift Card Exchange in Nigeria | Zealex",
      },
      {
        property: "og:description",
        content:
          "Explore supported gift card exchange options, check rates and manage your transactions with Zealex Exchange.",
      },
      {
        name: "twitter:card",
        content: "summary_large_image",
      },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://www.zealexexchange.com/gift-card-exchange",
      },
    ],
  }),
  component: GiftCardExchangePage,
});

const benefits = [
  {
    icon: Gift,
    title: "Supported gift cards",
    description:
      "Explore the gift card brands and categories currently supported on the Zealex platform.",
  },
  {
    icon: Clock,
    title: "Transaction tracking",
    description:
      "Follow submitted transactions and view their progress from your Zealex account.",
  },
  {
    icon: ShieldCheck,
    title: "Account protection",
    description:
      "Use account verification and security features designed to protect your transactions.",
  },
  {
    icon: Wallet,
    title: "Naira payouts",
    description:
      "View your eligible transaction payout details and manage your wallet from one account.",
  },
];

const faqs = [
  {
    question: "How can I exchange a gift card for Naira on Zealex?",
    answer:
      "Create or sign in to your Zealex account, check the gift card options currently supported, review the displayed rate and follow the instructions for submitting your transaction.",
  },
  {
    question: "Which gift cards can I exchange?",
    answer:
      "Available brands and categories are displayed on the Zealex platform. Supported options may change, so check your account before submitting a transaction.",
  },
  {
    question: "How do I check gift card exchange rates?",
    answer:
      "Visit the Zealex exchange rates section to view the rates displayed for supported gift cards. Rates may change and should be confirmed before submitting a transaction.",
  },
  {
    question: "How do I receive my payout?",
    answer:
      "After a submitted transaction has completed the required review and approval process, its eligible payout is processed according to the platform's transaction procedures.",
  },
  {
    question: "Do I need a Zealex account?",
    answer:
      "Yes. You need to register or sign in to access your account and submit transactions through the platform.",
  },
];

function GiftCardExchangePage() {
  return (
    <main className="min-h-screen bg-background">
      <Navbar />

      <section className="relative overflow-hidden border-b border-border/60">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-gold/15 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold-soft/50 px-4 py-2 text-xs font-semibold">
              <Gift className="h-4 w-4 text-gold" />
              Zealex Gift Card Exchange
            </span>

            <h1 className="mt-6 font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Gift Card Exchange in Nigeria.
              <span className="text-gradient-gold">
                {" "}The Zealex way.
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-8 text-muted-foreground sm:text-lg">
              Explore supported gift card exchange options with Zealex.
              Check available rates, follow your transactions and manage
              eligible Naira payouts from one convenient account.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href="/auth"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-gold px-7 py-3.5 font-bold text-gold-foreground shadow-gold transition-opacity hover:opacity-90"
              >
                Create your account
                <ArrowRight className="h-4 w-4" />
              </a>

              <a
                href="/#rates"
                className="inline-flex items-center justify-center rounded-xl border border-border px-7 py-3.5 font-semibold transition-colors hover:bg-secondary"
              >
                View exchange rates
              </a>
            </div>

            <p className="mt-4 text-xs text-muted-foreground">
              Trading options and transaction processing are subject to
              availability and applicable verification.
            </p>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-card sm:p-9">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gold-soft text-gold">
              <Gift className="h-7 w-7" />
            </div>

            <h2 className="mt-6 font-display text-2xl font-bold">
              Exchange with clarity
            </h2>

            <p className="mt-3 leading-7 text-muted-foreground">
              Know which gift cards are supported, review the displayed
              exchange rate and follow the transaction process before
              completing your submission.
            </p>

            <div className="mt-7 space-y-4">
              {[
                "Check supported gift card options",
                "Review available exchange rates",
                "Submit your transaction details",
                "Track review and payout progress",
              ].map((item, index) => (
                <div key={item} className="flex items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold-soft text-sm font-bold text-gold-foreground">
                    {index + 1}
                  </span>
                  <span className="text-sm font-medium">{item}</span>
                </div>
              ))}
            </div>

            <a
              href="/auth"
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-secondary px-5 py-3 font-semibold transition-colors hover:bg-secondary/70"
            >
              Access Zealex
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-extrabold sm:text-4xl">
            Why use Zealex for gift card exchange?
          </h2>
          <p className="mt-4 leading-7 text-muted-foreground">
            Zealex brings supported digital exchange options and transaction
            management together in one platform, giving users a clear way to
            review and follow their transactions.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {benefits.map((benefit) => (
            <article
              key={benefit.title}
              className="rounded-2xl border border-border/60 bg-card p-6 shadow-soft"
            >
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-gold-soft text-gold">
                <benefit.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-5 font-display text-lg font-bold">
                {benefit.title}
              </h3>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">
                {benefit.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-secondary/40 py-16 lg:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl font-extrabold sm:text-4xl">
            Frequently asked questions about gift card exchange
          </h2>

          <div className="mt-8 divide-y divide-border rounded-2xl border border-border/60 bg-card px-6">
            {faqs.map((faq) => (
              <article key={faq.question} className="py-6">
                <h3 className="font-display text-base font-bold">
                  {faq.question}
                </h3>
                <p className="mt-2 text-sm leading-7 text-muted-foreground">
                  {faq.answer}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-gold/30 bg-gradient-gold px-6 py-12 text-center shadow-gold sm:px-12">
          <h2 className="font-display text-3xl font-extrabold text-gold-foreground sm:text-4xl">
            Start with Zealex Exchange
          </h2>
          <p className="mx-auto mt-4 max-w-xl leading-7 text-gold-foreground/80">
            Create your account to explore supported gift card exchange
            options and manage your transactions.
          </p>
          <a
            href="/auth"
            className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-background px-7 py-3.5 font-bold text-foreground transition-opacity hover:opacity-90"
          >
            Create free account
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </section>

      <Footer />
    </main>
  );
}
