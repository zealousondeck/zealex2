
import {
  ArrowRight,
  CheckCircle2,
  type LucideIcon,
} from "lucide-react";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";

interface ServiceLandingPageProps {
  eyebrow: string;
  title: string;
  highlight: string;
  description: string;
  icon: LucideIcon;
  panelTitle: string;
  panelDescription: string;
  steps: string[];
  benefits: {
    icon: LucideIcon;
    title: string;
    description: string;
  }[];
  faqs: {
    question: string;
    answer: string;
  }[];
  availabilityNote: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}

export function ServiceLandingPage({
  eyebrow,
  title,
  highlight,
  description,
  icon: MainIcon,
  panelTitle,
  panelDescription,
  steps,
  benefits,
  faqs,
  availabilityNote,
  secondaryHref = "/",
  secondaryLabel = "Explore Zealex",
}: ServiceLandingPageProps) {
  return (
    <main className="min-h-screen bg-background">
      <Navbar />

      <section className="relative overflow-hidden border-b border-border/60">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-gold/15 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold-soft/50 px-4 py-2 text-xs font-semibold">
              <MainIcon className="h-4 w-4 text-gold" />
              {eyebrow}
            </span>

            <h1 className="mt-6 font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              {title}{" "}
              <span className="text-gradient-gold">{highlight}</span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-8 text-muted-foreground sm:text-lg">
              {description}
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href="/auth"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-gold px-7 py-3.5 font-bold text-gold-foreground shadow-gold transition-opacity hover:opacity-90"
              >
                Access Zealex
                <ArrowRight className="h-4 w-4" />
              </a>

              <a
                href={secondaryHref}
                className="inline-flex items-center justify-center rounded-xl border border-border px-7 py-3.5 font-semibold transition-colors hover:bg-secondary"
              >
                {secondaryLabel}
              </a>
            </div>

            <p className="mt-4 text-xs leading-6 text-muted-foreground">
              {availabilityNote}
            </p>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-card sm:p-9">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gold-soft text-gold">
              <MainIcon className="h-7 w-7" />
            </div>

            <h2 className="mt-6 font-display text-2xl font-bold">
              {panelTitle}
            </h2>

            <p className="mt-3 leading-7 text-muted-foreground">
              {panelDescription}
            </p>

            <div className="mt-7 space-y-4">
              {steps.map((step, index) => (
                <div key={step} className="flex items-start gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold-soft text-sm font-bold text-gold-foreground">
                    {index + 1}
                  </span>
                  <span className="pt-1 text-sm font-medium">{step}</span>
                </div>
              ))}
            </div>

            <a
              href="/auth"
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-secondary px-5 py-3 font-semibold transition-colors hover:bg-secondary/70"
            >
              Create your account
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-extrabold sm:text-4xl">
            A convenient experience with Zealex
          </h2>
          <p className="mt-4 leading-7 text-muted-foreground">
            Explore the service, review the information available to you
            and manage your eligible transactions through your Zealex account.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {benefits.map((benefit) => {
            const BenefitIcon = benefit.icon;

            return (
              <article
                key={benefit.title}
                className="rounded-2xl border border-border/60 bg-card p-6 shadow-soft"
              >
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-gold-soft text-gold">
                  <BenefitIcon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 font-display text-lg font-bold">
                  {benefit.title}
                </h3>
                <p className="mt-2 text-sm leading-7 text-muted-foreground">
                  {benefit.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="bg-secondary/40 py-16 lg:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl font-extrabold sm:text-4xl">
            Frequently asked questions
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
            Make more of your digital experience
          </h2>
          <p className="mx-auto mt-4 max-w-xl leading-7 text-gold-foreground/80">
            Access your Zealex account to explore supported services and
            manage your transactions.
          </p>
          <a
            href="/auth"
            className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-background px-7 py-3.5 font-bold text-foreground transition-opacity hover:opacity-90"
          >
            Get started
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </section>

      <Footer />
    </main>
  );
}
