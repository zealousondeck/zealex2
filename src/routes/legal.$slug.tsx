import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck, ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";

export const Route = createFileRoute("/legal/$slug")({ component: LegalDocPage });

const DOCS: Record<string, { title: string; updated: string; sections: Array<{ h: string; p: string }> }> = {
  terms: {
    title: "Terms of Service",
    updated: "December 2026",
    sections: [
      { h: "1. Acceptance of Terms", p: "By creating an account or executing any cryptocurrency, gift card, virtual dollar card, or prepaid bill transaction on Zealex Exchange (zealexexchange.com), you agree to be bound by these Terms of Service and all applicable financial regulations." },
      { h: "2. Eligibility & Verification", p: "You must be at least 18 years old. Users must provide accurate identity information and complete Tiered KYC verification before accessing higher deposit, trading, or virtual card limits." },
      { h: "3. Exchange Rates & Execution", p: "Quoted rates for digital assets, gift cards, and multi-currency conversions (NGN, GHS, KES, ZAR, XOF) reflect live market liquidity at submission. Once confirmed, transactions are final." },
      { h: "4. Prohibited Activities", p: "Zealex strictly prohibits fraud, chargeback abuse, stolen gift cards, money laundering, terrorist financing, and unauthorized third-party account usage." },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    updated: "December 2026",
    sections: [
      { h: "1. Information We Collect", p: "We collect account registration details (full name, email, phone, nationality), KYC verification records, bank settlement details, and encrypted transaction logs required to operate your Zealex wallet." },
      { h: "2. Data Protection & Encryption", p: "All personal and financial records are encrypted in transit (TLS 1.3) and at rest using Row-Level Security (RLS). We never sell or rent your personal data." },
      { h: "3. Contact & Privacy Rights", p: "You may request access to or correction of your personal profile data by contacting support@zealexexchange.com." },
    ],
  },
  aml: {
    title: "Anti-Money Laundering (AML) Policy",
    updated: "December 2026",
    sections: [
      { h: "1. Zero-Tolerance Compliance", p: "Zealex Exchange enforces strict AML and Counter-Terrorist Financing (CTF) controls aligned with FATF standards and local financial intelligence guidelines." },
      { h: "2. Transaction Monitoring", p: "Automated risk engines monitor unusual velocity, mismatched bank account names, and high-risk wallet addresses." },
    ],
  },
  "kyc-policy": {
    title: "Know Your Customer (KYC) Policy",
    updated: "December 2026",
    sections: [
      { h: "1. Identity Verification", p: "To protect users and prevent identity theft, Zealex verifies government-issued IDs (NIN, BVN, National ID, Driver's License, or Passport) alongside biometric liveness checks." },
    ],
  },
  about: {
    title: "About Zealex Exchange",
    updated: "December 2026",
    sections: [
      { h: "Corporate Ownership & Registration", p: "Zealex Exchange (zealexexchange.com) is owned and operated by JINFSON ENTERPRISE (RC Number: 8786365), a registered digital asset and financial technology enterprise in Nigeria. Zealex Exchange empowers individuals and businesses across Africa to convert crypto and gift cards, fund multi-currency wallets (NGN, GHS, KES, ZAR, XOF), issue virtual dollar cards, and pay bills in seconds." },
    ],
  },
  contact: {
    title: "Contact & 24/7 Support",
    updated: "December 2026",
    sections: [
      { h: "Customer Support Desk", p: "Email our 24/7 resolution team at support@zealexexchange.com, chat with us directly on WhatsApp at +2347072682435 (https://wa.me/message/ORF4H4VKDD3EI1), or use the Live Assistant inside your dashboard for real-time assistance." },
    ],
  },
};

function LegalDocPage() {
  const { slug } = Route.useParams();
  const doc = DOCS[slug] ?? DOCS.terms;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-gold hover:underline"><ArrowLeft className="h-3.5 w-3.5" /> Back to Home</Link>
        <div className="liquid-glass space-y-6 rounded-3xl p-6 sm:p-10">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold-soft text-gold"><ShieldCheck className="h-5 w-5" /></span>
            <div>
              <h1 className="font-display text-2xl font-extrabold sm:text-3xl">{doc.title}</h1>
              <p className="text-xs text-muted-foreground">Last updated: {doc.updated} · Zealex Exchange</p>
            </div>
          </div>
                    {slug === "contact" && (
            <div className="flex flex-wrap gap-3 pt-2">
              <a href="https://wa.me/message/ORF4H4VKDD3EI1" target="_blank" rel="noreferrer" className="inline-flex items-center justify-center rounded-full bg-gold px-5 py-2.5 text-xs font-bold text-gold-foreground shadow-gold hover:brightness-105">
                Message on WhatsApp (+234 707 268 2435)
              </a>
              <a href="mailto:support@zealexexchange.com" className="inline-flex items-center justify-center rounded-full border border-border bg-secondary/80 px-5 py-2.5 text-xs font-bold text-foreground hover:border-gold">
                Email support@zealexexchange.com
              </a>
            </div>
          )}
          <div className="space-y-5">
            {doc.sections.map((s) => (
              <section key={s.h} className="space-y-1.5">
                <h2 className="text-base font-bold text-foreground">{s.h}</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">{s.p}</p>
              </section>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}