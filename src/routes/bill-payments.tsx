
import { createFileRoute } from "@tanstack/react-router";
import {
  Receipt,
  Smartphone,
  Wifi,
  Tv,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { ServiceLandingPage } from "@/components/site/ServiceLandingPage";

export const Route = createFileRoute("/bill-payments")({
  head: () => ({
    meta: [
      { title: "Bill Payment Services | Zealex Exchange" },
      {
        name: "description",
        content:
          "Explore bill payment services on Zealex Exchange. Discover airtime, data and TV subscription payment categories, and check available services through your account.",
      },
      { name: "robots", content: "index, follow" },
      {
        property: "og:title",
        content: "Bill Payment Services | Zealex Exchange",
      },
      {
        property: "og:description",
        content:
          "Explore bill payment categories and check service availability through your Zealex Exchange account.",
      },
      {
        property: "og:url",
        content: "https://www.zealexexchange.com/bill-payments",
      },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://www.zealexexchange.com/bill-payments",
      },
    ],
  }),
  component: BillPaymentsPage,
});

function BillPaymentsPage() {
  return (
    <ServiceLandingPage
      eyebrow="Zealex Bill Payments"
      title="Bill Payments"
      highlight="Made convenient."
      description="Explore bill payment information through Zealex. Review the payment categories and service details available to your account before making a payment."
      icon={Receipt}
      panelTitle="Explore payment categories"
      panelDescription="Payment categories and providers depend on the services currently enabled on the platform."
      steps={[
        "Sign in to your Zealex account",
        "Review available payment categories",
        "Check provider and payment details",
        "Confirm service availability before proceeding",
      ]}
      availabilityNote="Bill payment purchases are not currently enabled for all users. Please check your account for availability. Do not make a payment unless the platform confirms the service is active."
      secondaryHref="/auth"
      secondaryLabel="Access your account"
      benefits={[
        {
          icon: Smartphone,
          title: "Airtime information",
          description:
            "Review airtime payment availability and provider information when enabled.",
        },
        {
          icon: Wifi,
          title: "Data services",
          description:
            "Check supported data payment options and their requirements when available.",
        },
        {
          icon: Tv,
          title: "TV subscriptions",
          description:
            "Review supported television subscription providers when this category is enabled.",
        },
        {
          icon: Wallet,
          title: "Wallet payments",
          description:
            "Payment processing depends on wallet functionality and the services enabled on Zealex.",
        },
      ]}
      faqs={[
        {
          question: "Can I pay bills through Zealex?",
          answer:
            "Bill payment purchases are subject to service activation. Check your Zealex account to confirm whether payment functionality is enabled.",
        },
        {
          question: "Which bill payment categories will be supported?",
          answer:
            "Categories such as airtime, data and television subscriptions may be offered when their respective services are enabled.",
        },
        {
          question: "Can I pay directly from my Zealex wallet?",
          answer:
            "Wallet payment availability depends on the completed wallet debit and payment integration. Confirm the functionality in your account before attempting a purchase.",
        },
        {
          question: "Where can I check payment availability?",
          answer:
            "Sign in to your Zealex account and review the bill payment section for the current service status.",
        },
      ]}
    />
  );
}
