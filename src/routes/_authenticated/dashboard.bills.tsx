import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Cable,
  CircleDollarSign,
  Lightbulb,
  Loader2,
  Phone,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  listBillsCatalog,
  listBillPlans,
  verifyBillCustomer,
  purchaseBill,
} from "@/lib/sogo/bills";
import { nairaFormatter } from "@/lib/market-data";

export const Route = createFileRoute("/_authenticated/dashboard/bills")({
  component: BillsPaymentPage,
});

type BillKind =
  | "airtime"
  | "data"
  | "electricity"
  | "cable"
  | "epin"
  | "bet"
  | "education";

const billServices: {
  kind: BillKind;
  label: string;
  icon: typeof Phone;
}[] = [
  { kind: "airtime", label: "Airtime", icon: Phone },
  { kind: "data", label: "Data", icon: Wifi },
  { kind: "electricity", label: "Electricity", icon: Lightbulb },
  { kind: "cable", label: "Cable TV", icon: Cable },
  { kind: "bet", label: "Betting Funding", icon: CircleDollarSign },
  { kind: "epin", label: "Education PINs", icon: BookOpen },
];

function BillsPaymentPage() {
  const queryClient = useQueryClient();
  const fetchCatalog = useServerFn(listBillsCatalog);
  const fetchPlans = useServerFn(listBillPlans);
  const verifyCustomer = useServerFn(verifyBillCustomer);
  const submitPurchase = useServerFn(purchaseBill);

  const [kind, setKind] = useState<BillKind>("airtime");
  const [provider, setProvider] = useState("");
  const [network, setNetwork] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [variationCode, setVariationCode] = useState("");
  const [meterNumber, setMeterNumber] = useState("");
  const [meterType, setMeterType] = useState<"prepaid" | "postpaid">("prepaid");
  const [smartcardNumber, setSmartcardNumber] = useState("");
  const [subscriptionType, setSubscriptionType] = useState<"renew" | "change">(
    "change",
  );
  const [quantity, setQuantity] = useState("1");
  const [denomination, setDenomination] = useState("100");
  const [businessName, setBusinessName] = useState("");
  const [accountId, setAccountId] = useState("");
  const [profileId, setProfileId] = useState("");
  const [serviceType, setServiceType] = useState("result_checker");
  const [verified, setVerified] = useState<Record<string, unknown> | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const catalogQuery = useQuery({
    queryKey: ["sogo", "bills", "catalog"],
    queryFn: () => fetchCatalog({ data: undefined }),
  });

  const catalog = catalogQuery.data ?? [];
  const selectedCatalog = catalog.find((item) => {
    if (kind === "cable") return item.type === "cable_tv";
    if (kind === "epin") return item.type === "epin";
    if (kind === "bet") return item.type === "bet_funding";
    return item.type === kind;
  });

  const planKind =
    kind === "data"
      ? "data"
      : kind === "cable"
      ? "cable"
      : kind === "education"
      ? "education"
      : null;
  const planNetwork = network || selectedCatalog?.providers?.[0]?.slug || "";
  const plansQuery = useQuery({
    queryKey: [
      "sogo",
      "bills",
      "plans",
      planKind,
      kind === "data" ? planNetwork : provider,
      serviceType,
    ],
    queryFn: () =>
      fetchPlans({
        data:
          planKind === "data"
            ? { kind: "data", network: planNetwork }
            : planKind === "cable"
            ? { kind: "cable", provider }
            : { kind: "education", provider, serviceType },
      }),
    enabled: Boolean(planKind && (planKind === "data" ? planNetwork : provider)),
  });

  useEffect(() => {
    setProvider("");
    setNetwork("");
    setVariationCode("");
    setVerified(null);
  }, [kind]);

  useEffect(() => {
    setVariationCode("");
  }, [provider, network, serviceType]);

  const providers = selectedCatalog?.providers ?? [];
  const plans = plansQuery.data ?? [];
  const selectedPlan = useMemo(
    () => plans.find((plan) => plan.variationCode === variationCode),
    [plans, variationCode],
  );

  function resetSensitiveFields() {
    setVerified(null);
  }

  async function verifyCustomerDetails() {
    try {
      const result = await verifyCustomer({
        data:
          kind === "electricity"
            ? { kind: "electricity", provider, meterNumber, meterType }
            : kind === "cable"
            ? { kind: "cable", provider, smartcardNumber }
            : kind === "bet"
            ? { kind: "bet", provider, accountId }
            : { kind: "education", profileId, variationCode },
      });
      setVerified(result as Record<string, unknown>);
      toast.success("Customer details verified");
    } catch (error) {
      setVerified(null);
      toast.error(
        error instanceof Error ? error.message : "Verification failed",
      );
    }
  }

  async function handlePurchase() {
    setSubmitting(true);
    try {
      const numericAmount = Number(
        amount ||
          selectedPlan?.amount ||
          (kind === "epin" ? Number(denomination) * Number(quantity) : 0),
      );
      const result = await submitPurchase({
        data: {
          kind,
          phone: phone || undefined,
          network: network || provider || undefined,
          amount: numericAmount > 0 ? numericAmount : undefined,
          variationCode: variationCode || undefined,
          provider: provider || undefined,
          meterNumber: meterNumber || undefined,
          meterType,
          smartcardNumber: smartcardNumber || undefined,
          subscriptionType,
          quantity: Number(quantity),
          denomination: kind === "epin" ? Number(denomination) : undefined,
          businessName: businessName || undefined,
          accountId: accountId || undefined,
          serviceType: kind === "education" ? serviceType : undefined,
          profileId: kind === "education" ? profileId : undefined,
        },
      });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success(result.message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Bill payment failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 pb-10">
      <div className="space-y-3">
        <h1 className="text-2xl font-bold sm:text-3xl">Bills Payment</h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Pay everyday bills and fund your accounts from your Naira wallet.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {billServices.map(({ kind: serviceKind, label, icon: Icon }) => {
          const active = kind === serviceKind;
          return (
            <button
              key={serviceKind}
              type="button"
              onClick={() => setKind(serviceKind)}
              className={`min-w-0 rounded-2xl border p-4 text-left shadow-soft transition-all sm:p-5 ${
                active
                  ? "border-gold/70 bg-gold-soft/70 ring-1 ring-gold/30"
                  : "border-border bg-card hover:-translate-y-0.5 hover:border-gold/40"
              }`}
            >
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold-soft text-gold-foreground">
                <Icon className="h-5 w-5" />
              </span>
              <span className="mt-4 block text-sm font-semibold">{label}</span>
              {active && (
                <span className="mt-3 inline-flex rounded-full bg-gold px-2.5 py-1 text-[10px] font-bold text-gold-foreground">
                  Selected
                </span>
              )}
            </button>
          );
        })}
      </div>

      <section className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-gold">
              {selectedCatalog?.name ??
                billServices.find((item) => item.kind === kind)?.label}
            </p>
            <h2 className="mt-1 text-lg font-bold">
              Complete payment details
            </h2>
          </div>
          {catalogQuery.isLoading && (
            <Loader2 className="h-5 w-5 animate-spin text-gold" />
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {(kind === "data" || kind === "airtime") && (
            <>
              <div className="space-y-2">
                <Label>Network</Label>
                <Select
                  value={network}
                  onValueChange={(value) => {
                    setNetwork(value);
                    resetSensitiveFields();
                  }}
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue placeholder="Select network" />
                  </SelectTrigger>
                  <SelectContent>
                    {(selectedCatalog?.providers ?? []).map((item) => (
                      <SelectItem key={item.slug} value={item.slug}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bills-phone">Phone number</Label>
                <Input
                  id="bills-phone"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="08012345678"
                  className="h-12 rounded-xl"
                />
              </div>
            </>
          )}

          {kind === "data" && (
            <div className="space-y-2 sm:col-span-2">
              <Label>Data plan</Label>
              <Select
                value={variationCode}
                onValueChange={setVariationCode}
                disabled={plansQuery.isLoading}
              >
                <SelectTrigger className="h-12 rounded-xl">
                  <SelectValue placeholder="Select a plan" />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((plan) => (
                    <SelectItem key={plan.variationCode} value={plan.variationCode}>
                      {plan.name} ·{" "}
                      {nairaFormatter.format(plan.amount)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {kind === "airtime" && (
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="bills-airtime-amount">Amount</Label>
              <Input
                id="bills-airtime-amount"
                type="number"
                min="100"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="1000"
                className="h-12 rounded-xl"
              />
            </div>
          )}

          {kind === "electricity" && (
            <>
              <div className="space-y-2">
                <Label>Distribution company</Label>
                <Select
                  value={provider}
                  onValueChange={(value) => {
                    setProvider(value);
                    resetSensitiveFields();
                  }}
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue placeholder="Select disco" />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((item) => (
                      <SelectItem key={item.slug} value={item.slug}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Meter type</Label>
                <Select
                  value={meterType}
                  onValueChange={(value) =>
                    setMeterType(value as "prepaid" | "postpaid")
                  }
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="prepaid">Prepaid</SelectItem>
                    <SelectItem value="postpaid">Postpaid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bills-meter">Meter number</Label>
                <Input
                  id="bills-meter"
                  value={meterNumber}
                  onChange={(event) => {
                    setMeterNumber(event.target.value);
                    resetSensitiveFields();
                  }}
                  placeholder="Meter number"
                  className="h-12 rounded-xl"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bills-electricity-amount">Amount</Label>
                <Input
                  id="bills-electricity-amount"
                  type="number"
                  min="500"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="5000"
                  className="h-12 rounded-xl"
                />
              </div>
              <Button
                type="button"
                variant="goldOutline"
                onClick={verifyCustomerDetails}
                disabled={!provider || !meterNumber}
                className="sm:col-span-2"
              >
                Verify meter
              </Button>
            </>
          )}

          {kind === "cable" && (
            <>
              <div className="space-y-2">
                <Label>Cable provider</Label>
                <Select
                  value={provider}
                  onValueChange={(value) => {
                    setProvider(value);
                    resetSensitiveFields();
                  }}
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue placeholder="Select provider" />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((item) => (
                      <SelectItem key={item.slug} value={item.slug}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bills-smartcard">Smartcard / IUC number</Label>
                <Input
                  id="bills-smartcard"
                  value={smartcardNumber}
                  onChange={(event) => {
                    setSmartcardNumber(event.target.value);
                    resetSensitiveFields();
                  }}
                  placeholder="Smartcard number"
                  className="h-12 rounded-xl"
                />
              </div>
              <div className="space-y-2">
                <Label>Subscription action</Label>
                <Select
                  value={subscriptionType}
                  onValueChange={(value) =>
                    setSubscriptionType(value as "renew" | "change")
                  }
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="renew">Renew</SelectItem>
                    <SelectItem value="change">Change package</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Package</Label>
                <Select
                  value={variationCode}
                  onValueChange={setVariationCode}
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue placeholder="Select package" />
                  </SelectTrigger>
                  <SelectContent>
                    {plans.map((plan) => (
                      <SelectItem key={plan.variationCode} value={plan.variationCode}>
                        {plan.name} ·{" "}
                        {nairaFormatter.format(plan.amount)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Quantity</Label>
                <Select
                  value={quantity}
                  onValueChange={setQuantity}
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 month</SelectItem>
                    <SelectItem value="2">2 months</SelectItem>
                    <SelectItem value="3">3 months</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="goldOutline"
                onClick={verifyCustomerDetails}
                disabled={!provider || !smartcardNumber}
              >
                Verify smartcard
              </Button>
            </>
          )}

          {kind === "bet" && (
            <>
              <div className="space-y-2">
                <Label>Betting provider</Label>
                <Select
                  value={provider}
                  onValueChange={(value) => {
                    setProvider(value);
                    resetSensitiveFields();
                  }}
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue placeholder="Select provider" />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((item) => (
                      <SelectItem key={item.slug} value={item.slug}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bills-account">Account ID</Label>
                <Input
                  id="bills-account"
                  value={accountId}
                  onChange={(event) => {
                    setAccountId(event.target.value);
                    resetSensitiveFields();
                  }}
                  placeholder="Betting account ID"
                  className="h-12 rounded-xl"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bills-bet-amount">Amount</Label>
                <Input
                  id="bills-bet-amount"
                  type="number"
                  min="100"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="2000"
                  className="h-12 rounded-xl"
                />
              </div>
              <Button
                type="button"
                variant="goldOutline"
                onClick={verifyCustomerDetails}
                disabled={!provider || !accountId}
              >
                Verify account
              </Button>
            </>
          )}

          {kind === "epin" && (
            <>
              <div className="space-y-2">
                <Label>Network</Label>
                <Select
                  value={network}
                  onValueChange={setNetwork}
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue placeholder="Select network" />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((item) => (
                      <SelectItem key={item.slug} value={item.slug}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Denomination</Label>
                <Select
                  value={denomination}
                  onValueChange={setDenomination}
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(selectedCatalog?.denominations?.length
                      ? selectedCatalog.denominations
                      : [100, 200, 500]
                    ).map((value) => (
                      <SelectItem key={value} value={String(value)}>
                        ₦{value}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Quantity</Label>
                <Select
                  value={quantity}
                  onValueChange={setQuantity}
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5].map((value) => (
                      <SelectItem key={value} value={String(value)}>
                        {value}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bills-business">Business name (optional)</Label>
                <Input
                  id="bills-business"
                  value={businessName}
                  onChange={(event) => setBusinessName(event.target.value)}
                  maxLength={15}
                  placeholder="Your business"
                  className="h-12 rounded-xl"
                />
              </div>
            </>
          )}

          {kind === "education" && (
            <>
              <div className="space-y-2">
                <Label>Education provider</Label>
                <Select
                  value={provider}
                  onValueChange={(value) => {
                    setProvider(value);
                    resetSensitiveFields();
                  }}
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue placeholder="Select provider" />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((item) => (
                      <SelectItem key={item.slug} value={item.slug}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Service type</Label>
                <Select
                  value={serviceType}
                  onValueChange={setServiceType}
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="result_checker">Result checker</SelectItem>
                    <SelectItem value="registration">Registration</SelectItem>
                    <SelectItem value="jamb">JAMB</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {provider === "jamb" && (
                <div className="space-y-2">
                  <Label htmlFor="bills-profile">JAMB profile ID</Label>
                  <Input
                    id="bills-profile"
                    value={profileId}
                    onChange={(event) => {
                      setProfileId(event.target.value);
                      resetSensitiveFields();
                    }}
                    placeholder="JAMB profile ID"
                    className="h-12 rounded-xl"
                  />
                </div>
              )}
              <div className="space-y-2 sm:col-span-2">
                <Label>Education plan</Label>
                <Select
                  value={variationCode}
                  onValueChange={setVariationCode}
                >
                  <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue placeholder="Select plan" />
                  </SelectTrigger>
                  <SelectContent>
                    {plans.map((plan) => (
                      <SelectItem key={plan.variationCode} value={plan.variationCode}>
                        {plan.name} ·{" "}
                        {nairaFormatter.format(plan.amount)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {provider === "jamb" && (
                <Button
                  type="button"
                  variant="goldOutline"
                  onClick={verifyCustomerDetails}
                  disabled={!profileId || !variationCode}
                >
                  Verify JAMB profile
                </Button>
              )}
            </>
          )}
        </div>

        {verified && (
          <div className="mt-4 rounded-2xl border border-gold/30 bg-gold-soft/50 p-4 text-sm">
            <p className="font-semibold text-foreground">Verified customer</p>
            <p className="mt-1 text-muted-foreground">
              {String(
                (verified.customer_name as string) ??
                  (verified.name as string) ??
                  (verified.account_name as string) ??
                  (verified.customerName as string) ??
                  "Details confirmed",
              )}
            </p>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-border bg-secondary/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Payment amount
            </p>
            <p className="mt-1 text-xl font-bold text-gold">
              {nairaFormatter.format(
                kind === "epin"
                  ? Number(denomination) * Number(quantity)
                  : selectedPlan?.amount ?? Number(amount || 0),
              )}
            </p>
          </div>
          <Button
            type="button"
            variant="gold"
            size="lg"
            className="w-full sm:w-auto"
            onClick={handlePurchase}
            disabled={submitting || catalogQuery.isLoading}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Processing payment
              </>
            ) : (
              "Pay now"
            )}
          </Button>
        </div>
      </section>
    </div>
  );
}