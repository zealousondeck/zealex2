
import { createFileRoute } from "@tanstack/react-router";
import {
  Smartphone,
  Globe,
  Wifi,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { ServiceLandingPage } from "@/components/site/ServiceLandingPage";

export const Route = createFileRoute("/esim")({
  head: () => ({
    meta: [
      { title: "eSIM Services | Digital eSIM Options | Zealex" },
      {
        name: "description",
        content:
          "Explore eSIM services through Zealex. Review supported destinations, compatible devices, available plans and activation requirements.",
      },
      {
        property: "og:title",
        content: "eSIM Services | Zealex Exchange",
      },
      {
        property: "og:description",
        content:
          "Explore digital eSIM options and review device compatibility and service availability through Zealex.",
      },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://www.zealexexchange.com/esim",
      },
    ],
  }),
  component: EsimPage,
});

function EsimPage() {
  return (
    <ServiceLandingPage
      eyebrow="Zealex eSIM Services"
      title="Stay connected"
      highlight="wherever you go."
      description="Explore digital eSIM services through Zealex. Review supported destinations, compatible devices, available data plans and activation requirements before selecting an option."
      icon={Smartphone}
      panelTitle="Explore eSIM options"
      panelDescription="Check device compatibility and review the destination and plan information before purchasing or activating an eSIM."
      steps={[
        "Check whether your device supports eSIM",
        "Explore available destinations",
        "Review data plans and validity",
        "Follow the activation instructions",
      ]}
      availabilityNote="eSIM availability, destinations, data allowances, validity periods and activation requirements depend on the options currently offered."
      secondaryHref="/auth"
      secondaryLabel="Access Zealex"
      benefits={[
        {
          icon: Smartphone,
          title: "Device compatibility",
          description:
            "Check that your phone or other device supports eSIM before choosing a plan.",
        },
        {
          icon: Globe,
          title: "Destination options",
          description:
            "Explore supported countries and regions where eSIM plans are available.",
        },
        {
          icon: Wifi,
          title: "Digital connectivity",
          description:
            "Review data allowances, validity periods and network information for available plans.",
        },
        {
          icon: ShieldCheck,
          title: "Activation guidance",
          description:
            "Follow the applicable installation and activation instructions for your selected eSIM.",
        },
      ]}
      faqs={[
        {
          question: "What is an eSIM?",
          answer:
            "An eSIM is a digital SIM built into a compatible device. It allows a supported mobile plan to be installed without inserting a physical SIM card.",
        },
        {
          question: "Does my phone support eSIM?",
          answer:
            "Compatibility depends on your device model, regional variant and carrier restrictions. Check your manufacturer's specifications before purchasing.",
        },
        {
          question: "Can I use an eSIM when travelling?",
          answer:
            "Travel eSIM availability depends on supported destinations and the coverage of the selected plan. Review the destination details before purchase.",
        },
        {
          question: "How do I activate an eSIM?",
          answer:
            "Follow the installation and activation instructions supplied for your specific eSIM. Your device must support eSIM and meet the provider's requirements.",
        },
      ]}
    />
  );
}
