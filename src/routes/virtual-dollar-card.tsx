
import { createFileRoute } from "@tanstack/react-router";
import {
  CreditCard,
  ShieldCheck,
  Wallet,
  Globe,
  Lock,
} from "lucide-react";
import { ServiceLandingPage } from "@/components/site/ServiceLandingPage";

export const Route = createFileRoute("/virtual-dollar-card")({
  head: () => ({
    meta: [
      { title: "Virtual Dollar Cards | Zealex Exchange" },
      {
        name: "description",
        content:
          "Explore virtual dollar card services with Zealex Exchange. Review card availability, eligibility, applicable fees and supported usage through your account.",
      },
      {
        property: "og:title",
        content: "Virtual Dollar Cards | Zealex",
      },
      {
        property: "og:description",
        content:
          "Explore Zealex virtual dollar card services and review available card information through your account.",
      },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://www.zealexexchange.com/virtual-dollar-card",
      },
    ],
  }),
  component: VirtualDollarCardPage,
});

function VirtualDollarCardPage() {
  return (
    <ServiceLandingPage
      eyebrow="Zealex Virtual Cards"
      title="Virtual Dollar Cards"
      highlight="For digital payments."
      description="Explore virtual dollar card services through Zealex. Review available card options, eligibility requirements, applicable fees and supported usage before proceeding."
      icon={CreditCard}
      panelTitle="Explore virtual card services"
      panelDescription="Review the card information available to your account so you understand the features, costs and usage requirements."
      steps={[
        "Sign in to your Zealex account",
        "Review available virtual card options",
        "Check applicable fees and requirements",
        "Follow the instructions for eligible services",
      ]}
      availabilityNote="Card issuance, funding, eligibility, supported merchants, limits and fees depend on the card options currently available in your account."
      secondaryHref="/auth"
      secondaryLabel="Sign in to Zealex"
      benefits={[
        {
          icon: CreditCard,
          title: "Virtual card options",
          description:
            "Explore the virtual card products and features currently offered through Zealex.",
        },
        {
          icon: Globe,
          title: "Digital spending",
          description:
            "Review the supported online payment uses and merchant restrictions for each card.",
        },
        {
          icon: ShieldCheck,
          title: "Usage information",
          description:
            "Understand card requirements, verification steps and applicable usage conditions.",
        },
        {
          icon: Lock,
          title: "Account controls",
          description:
            "Access available card and account information through your Zealex account.",
        },
      ]}
      faqs={[
        {
          question: "What is a virtual dollar card?",
          answer:
            "A virtual dollar card is a digital payment card denominated in US dollars. Its features, supported uses and restrictions depend on the card issuer and product.",
        },
        {
          question: "How can I access virtual dollar cards on Zealex?",
          answer:
            "Sign in to your Zealex account and review the virtual card options currently available to you, including their requirements and terms.",
        },
        {
          question: "Can I use a virtual card for international payments?",
          answer:
            "Supported merchants, countries and transaction types depend on the specific card product and its issuer. Check the applicable card terms before use.",
        },
        {
          question: "Are there card fees or limits?",
          answer:
            "Fees, funding requirements, spending limits and other conditions depend on the card option. Review the details presented before proceeding.",
        },
      ]}
    />
  );
}
