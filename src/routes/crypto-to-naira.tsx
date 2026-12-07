
import { createFileRoute } from "@tanstack/react-router";
import {
  Coins,
  ShieldCheck,
  Wallet,
  TrendingUp,
  Clock,
} from "lucide-react";
import { ServiceLandingPage } from "@/components/site/ServiceLandingPage";

export const Route = createFileRoute("/crypto-to-naira")({
  head: () => ({
    meta: [
      { title: "Crypto to Naira Exchange in Nigeria | Zealex" },
      {
        name: "description",
        content:
          "Explore cryptocurrency to Naira exchange options with Zealex Exchange. Check supported crypto assets, available rates and transaction details.",
      },
      {
        property: "og:title",
        content: "Crypto to Naira Exchange | Zealex",
      },
      {
        property: "og:description",
        content:
          "Explore supported cryptocurrency exchange options and manage eligible transactions with Zealex.",
      },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://www.zealexexchange.com/crypto-to-naira",
      },
    ],
  }),
  component: CryptoToNairaPage,
});

function CryptoToNairaPage() {
  return (
    <ServiceLandingPage
      eyebrow="Zealex Cryptocurrency Exchange"
      title="Crypto to Naira"
      highlight="Exchange in Nigeria."
      description="Explore cryptocurrency exchange options with Zealex. Review supported digital assets, check displayed Naira rates and follow eligible transactions through your account."
      icon={Coins}
      panelTitle="Explore crypto exchange"
      panelDescription="Review the available cryptocurrency options and transaction information before submitting an exchange."
      steps={[
        "Explore supported cryptocurrencies",
        "Check the displayed exchange rates",
        "Review the transaction requirements",
        "Track your eligible transaction",
      ]}
      availabilityNote="Supported assets, networks, rates and transaction availability may change. Confirm the options displayed in your account before submitting a trade."
      secondaryHref="/#rates"
      secondaryLabel="View displayed rates"
      benefits={[
        {
          icon: Coins,
          title: "Supported crypto assets",
          description:
            "Explore the cryptocurrency assets and networks currently supported by Zealex.",
        },
        {
          icon: TrendingUp,
          title: "Rate visibility",
          description:
            "Review displayed exchange rates before deciding whether to submit a transaction.",
        },
        {
          icon: Wallet,
          title: "Naira wallet",
          description:
            "Manage your eligible balances and transaction information from your account.",
        },
        {
          icon: ShieldCheck,
          title: "Transaction review",
          description:
            "Submitted transactions follow the applicable verification and approval process.",
        },
      ]}
      faqs={[
        {
          question: "Can I exchange cryptocurrency for Naira on Zealex?",
          answer:
            "Zealex provides cryptocurrency exchange options for supported assets. Sign in to check which assets and networks are currently available for transactions.",
        },
        {
          question: "Which cryptocurrencies are supported?",
          answer:
            "Supported cryptocurrencies and networks are displayed on the Zealex platform. Availability may change, so confirm the options in your account.",
        },
        {
          question: "How do I check crypto to Naira rates?",
          answer:
            "Visit the exchange rates section on the Zealex homepage or sign in to review the rates displayed for supported assets.",
        },
        {
          question: "How do I receive my Naira payout?",
          answer:
            "Eligible payouts are processed according to the transaction review and approval procedures displayed by Zealex.",
        },
      ]}
    />
  );
}
