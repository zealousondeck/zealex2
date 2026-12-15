import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ShieldCheck,
  Upload,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  BadgeCheck,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useHasPermission } from "@/lib/permissions";
import { reviewKycServer } from "@/lib/admin-data";
import { startDojahKycServer, submitKycServer } from "@/lib/kyc.functions"; import { startDiditKycServer } from "@/lib/didit/kyc"; import { useAppSettings } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { fetchPrivateFileUrl } from "@/lib/private-file-client";

type DojahWidgetOptions = {
  app_id: string;
  p_key: string;
  type: "custom";
  embed: boolean;
  config: { widget_id: string };
  reference_id: string;
  onSuccess: () => void;
  onError: (error: unknown) => void;
  onClose: () => void;
};

declare global {
  interface Window {
    Connect?: new (options: DojahWidgetOptions) => {
      setup: () => void;
      open: () => void;
    };
  }
}

const DOJAH_WIDGET_URL = "https://widget.dojah.io/widget.js";

function loadDojahWidget(): Promise<void> {
  if (window.Connect) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${DOJAH_WIDGET_URL}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = DOJAH_WIDGET_URL;
      script.async = false;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("Dojah widget failed to load")), {
      once: true,
    });
  });
}

export const Route = createFileRoute("/_authenticated/dashboard/kyc")({
  component: KycPage,
});

type Kyc = {
  id: string;
  user_id: string;
  full_name: string | null;
  date_of_birth: string | null;
  address: string | null;
  id_type: string | null;
  id_number: string | null;
  id_document_path: string | null;
  selfie_path: string | null;
  proof_of_address_path: string | null;
  status: string;
  review_notes: string | null;
  created_at: string;
  provider: string | null;
  provider_reference: string | null;
  provider_status: string | null;
  provider_verified_at: string | null;
  attempt_count: number;
  provider_result: {
    steps?: Record<string, boolean | null>;
    id_type?: string | null;
    id_last4?: string | null;
  } | null;
};

function useMyKyc() {
  return useQuery({
    queryKey: ["kyc", "me"],
    queryFn: async (): Promise<Kyc | null> => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) return null;
      const { data } = await supabase
        .from("kyc_submissions")
        .select("*")
        .eq("user_id", uid)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return (data as Kyc) ?? null;
    },
  });
}

function KycPage() {
  const { allowed: canReviewKyc } = useHasPermission("review_kyc");
  const { data: kyc, isLoading } = useMyKyc(); const { data: appSettings } = useAppSettings(); const pt = (appSettings?.provider_toggles ?? {}) as Record<string, unknown>; const showDidit = pt.didit !== false; const showDojah = Boolean(pt.dojah);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold-soft text-foreground">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold">Identity Verification</h1>
          <p className="text-sm text-muted-foreground">
            Verify your identity to unlock higher limits.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading…
        </div>
      ) : kyc ? (
        <StatusCard kyc={kyc} />
      ) : (
        <>
          {showDidit && <DiditVerificationCard />}{showDojah && <DojahVerificationButton />}{!showDidit && !showDojah && (<div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">Identity verification is currently paused by administrator.</div>)}
          
        </>
      )}

      {kyc && kyc.status !== "approved" && kyc.status === "rejected" && (<>{showDidit && <DiditVerificationCard />}{showDojah && <DojahVerificationButton />}</>)}

      {canReviewKyc && <AdminKycQueue />}
    </div>
  );
}

function DojahVerificationButton() {
  const queryClient = useQueryClient();
  const startDojah = useServerFn(startDojahKycServer);
  const [starting, setStarting] = useState(false);

  async function start() {
    setStarting(true);
    try {
      const config = await startDojah({ data: undefined });
      await loadDojahWidget();
      if (!window.Connect) throw new Error("Dojah widget did not initialize");
      const refreshStatus = () => {
        void queryClient.invalidateQueries({ queryKey: ["kyc", "me"] });
      };
      const connect = new window.Connect({
        app_id: config.appId,
        p_key: config.publicKey,
        type: "custom",
        embed: false,
        config: { widget_id: config.widgetId },
        reference_id: config.providerReference,
        onSuccess: refreshStatus,
        onClose: refreshStatus,
        onError: (error) => {
          const value =
            error && typeof error === "object"
              ? (error as { status?: unknown }).status
              : undefined;
          if (value === 402 || value === 424) {
            console.warn("[Dojah] verification unavailable", value);
          }
          toast.error("Verification temporarily unavailable, try the manual form");
        },
      });
      connect.setup();
      connect.open();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start Dojah verification");
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-gold/30 bg-gold-soft/30 p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-bold">Fast identity check</p>
          <p className="text-sm text-muted-foreground">
            Verify securely with Dojah, or use the manual form below.
          </p>
        </div>
        <Button type="button" variant="gold" onClick={start} disabled={starting}>
          {starting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Verify with Dojah
        </Button>
      </div>
    </div>
  );
}

function StatusCard({ kyc }: { kyc: Kyc }) {
  const map = {
    pending: {
      icon: Clock,
      color: "bg-gold-soft text-foreground",
      label: "Under review",
      msg: "We're reviewing your documents. This usually takes 1–24 hours.",
    },
    approved: {
      icon: CheckCircle2,
      color: "bg-success/10 text-success",
      label: "Verified",
      msg: "You're fully verified. All exchange limits are unlocked.",
    },
    rejected: {
      icon: XCircle,
      color: "bg-destructive/10 text-destructive",
      label: "Needs attention",
      msg: kyc.review_notes ?? "Your submission was rejected. Please resubmit.",
    },
  } as const;
  const s = map[(kyc.status as keyof typeof map) ?? "pending"] ?? map.pending;
  const Icon = s.icon;
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start gap-3">
        <span className={cn("grid h-10 w-10 place-items-center rounded-xl", s.color)}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="flex-1">
          <p className="font-bold">{s.label}</p>
          <p className="text-sm text-muted-foreground">{s.msg}</p>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <Field label="Full name" value={kyc.full_name ?? "Provided in Dojah"} />
            <Field
              label="ID type"
              value={kyc.provider_result?.id_type ?? kyc.id_type ?? "Pending"}
            />
            <Field label="Date of birth" value={kyc.date_of_birth ?? "Provided in Dojah"} />
            <Field label="ID number" value={maskedId(kyc)} />
          </div>
          {kyc.provider === "dojah" && (
            <p className="mt-3 text-xs text-muted-foreground">
              Dojah status: {kyc.provider_status ?? "Pending"} · {kyc.attempt_count} attempt
              {kyc.attempt_count === 1 ? "" : "s"}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function maskedId(kyc: Kyc): string {
  const last4 = kyc.provider_result?.id_last4 ?? kyc.id_number?.slice(-4);
  return last4 ? `••••${last4}` : "Not provided";
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="font-semibold">{value}</p>
    </div>
  );
}

function KycForm({ resubmit = false }: { resubmit?: boolean }) {
  const queryClient = useQueryClient();
  const submitKyc = useServerFn(submitKycServer);
  const [fullName, setFullName] = useState("");
  const [dob, setDob] = useState("");
  const [address, setAddress] = useState("");
  const [idType, setIdType] = useState("nin");
  const [idNumber, setIdNumber] = useState("");
  const [idDoc, setIdDoc] = useState<File | null>(null);
  const [selfie, setSelfie] = useState<File | null>(null);
  const [proof, setProof] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function uploadOne(file: File, uid: string, kind: string): Promise<string> {
    const path = `${uid}/${kind}-${Date.now()}-${file.name.replace(/[^a-z0-9.\-_]/gi, "_")}`;
    const { error } = await supabase.storage.from("kyc-documents").upload(path, file, {
      upsert: true,
      cacheControl: "3600",
    });
    if (error) throw error;
    return path;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName || !dob || !address || !idNumber || !idDoc || !selfie) {
      toast.error("Please fill all fields and upload ID + selfie");
      return;
    }
    setSubmitting(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) throw new Error("Not signed in");

      const [idPath, selfiePath, proofPath] = await Promise.all([
        uploadOne(idDoc, uid, "id"),
        uploadOne(selfie, uid, "selfie"),
        proof ? uploadOne(proof, uid, "address") : Promise.resolve(null),
      ]);

      await submitKyc({
        data: {
          fullName,
          dateOfBirth: dob,
          address,
          idType: idType as "nin" | "passport" | "drivers_license" | "voters_card",
          idNumber,
          idDocumentPath: idPath,
          selfiePath,
          proofOfAddressPath: proofPath ?? undefined,
        },
      });
      queryClient.invalidateQueries({ queryKey: ["kyc", "me"] });
      toast.success("KYC submitted for review");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not submit");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-2xl border border-border bg-card p-5"
    >
      {resubmit && (
        <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          Please resubmit your documents.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="fn">Full legal name</Label>
          <Input
            id="fn"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            maxLength={80}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="dob">Date of birth</Label>
          <Input id="dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="addr">Residential address</Label>
          <Textarea
            id="addr"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            maxLength={300}
            rows={2}
          />
        </div>
        <div className="space-y-2">
          <Label>ID type</Label>
          <Select value={idType} onValueChange={setIdType}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="nin">National ID (NIN)</SelectItem>
              <SelectItem value="passport">Passport</SelectItem>
              <SelectItem value="drivers_license">Driver's License</SelectItem>
              <SelectItem value="voters_card">Voter's Card</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="idn">ID number</Label>
          <Input
            id="idn"
            value={idNumber}
            onChange={(e) => setIdNumber(e.target.value)}
            maxLength={40}
          />
        </div>
      </div>

      <FileField label="Upload ID document" file={idDoc} onChange={setIdDoc} />
      <FileField label="Selfie holding your ID" file={selfie} onChange={setSelfie} />
      <FileField label="Proof of address (optional)" file={proof} onChange={setProof} optional />

      <Button type="submit" variant="gold" className="w-full font-bold" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting…
          </>
        ) : (
          "Submit for verification"
        )}
      </Button>
    </form>
  );
}

function FileField({
  label,
  file,
  onChange,
  optional,
}: {
  label: string;
  file: File | null;
  onChange: (f: File | null) => void;
  optional?: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label>
        {label}
        {optional && <span className="text-muted-foreground"> (optional)</span>}
      </Label>
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-background p-4 hover:border-gold">
        <div className="flex items-center gap-3">
          <Upload className="h-5 w-5 text-muted-foreground" />
          <span className="text-sm">
            {file ? file.name : "Click to upload (PNG, JPG, PDF · max 5MB)"}
          </span>
        </div>
        <input
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f && f.size > 5 * 1024 * 1024) {
              toast.error("File too large (max 5MB)");
              return;
            }
            onChange(f ?? null);
          }}
        />
      </label>
    </div>
  );
}

function AdminKycQueue() {
  const queryClient = useQueryClient();
  const [active, setActive] = useState<Kyc | null>(null);
  const [filter, setFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const { data } = useQuery({
    queryKey: ["kyc", "queue"],
    queryFn: async () => {
      const { data } = await supabase
        .from("kyc_submissions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      return (data ?? []) as Kyc[];
    },
  });
  const filtered = (data ?? []).filter((kyc) => filter === "all" || kyc.status === filter);

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
          Admin · KYC queue
        </h2>
        <select
          aria-label="Filter KYC submissions"
          value={filter}
          onChange={(event) => setFilter(event.target.value as typeof filter)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="all">All</option>
          <option value="pending">Pending review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>
      <ul className="divide-y divide-border">
        {filtered.map((k) => (
          <li key={k.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-semibold">{k.full_name ?? "Name collected by Dojah"}</p>
                {k.provider === "dojah" && k.status === "approved" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-1 text-[11px] font-semibold text-success">
                    <BadgeCheck className="h-3.5 w-3.5" /> Verified via Dojah
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {(k.provider_result?.id_type ?? k.id_type ?? "ID").toUpperCase()} ·{" "}
                {maskedId(k)} · <span className="uppercase">{k.status}</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Provider: {k.provider ?? "Manual"} · Result: {k.provider_status ?? "—"} · Attempts:{" "}
                {k.attempt_count} · Verified:{" "}
                {k.provider_verified_at
                  ? new Date(k.provider_verified_at).toLocaleString()
                  : "—"}
              </p>
              {k.provider_result?.steps && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Steps:{" "}
                  {Object.entries(k.provider_result.steps)
                    .map(
                      ([step, passed]) =>
                        `${step}: ${passed === true ? "passed" : passed === false ? "failed" : "pending"}`,
                    )
                    .join(" · ")}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setActive(k)}>
                Review
              </Button>
            </div>
          </li>
        ))}
        {filtered.length === 0 && (
          <p className="py-4 text-sm text-muted-foreground">No pending submissions.</p>
        )}
      </ul>
      {active && (
        <AdminReviewDialog
          submission={active}
          onClose={() => setActive(null)}
          onDone={() => {
            setActive(null);
            queryClient.invalidateQueries({ queryKey: ["kyc"] });
          }}
        />
      )}
    </div>
  );
}

function AdminReviewDialog({
  submission,
  onClose,
  onDone,
}: {
  submission: Kyc;
  onClose: () => void;
  onDone: () => void;
}) {
  const [notes, setNotes] = useState(submission.review_notes ?? "");
  const [busy, setBusy] = useState(false);
  const [urls, setUrls] = useState<{
    id?: { url: string; isPdf: boolean };
    selfie?: { url: string; isPdf: boolean };
    proof?: { url: string; isPdf: boolean };
  }>({});
  const reviewKyc = useServerFn(reviewKycServer);

  useEffect(() => {
    let cancelled = false;
    const objectUrls: string[] = [];
    async function sign(path: string | null) {
      if (!path) return undefined;
      const file = await fetchPrivateFileUrl("kyc-documents", path);
      if (cancelled) {
        URL.revokeObjectURL(file.url);
        return undefined;
      }
      objectUrls.push(file.url);
      return { url: file.url, isPdf: file.type === "application/pdf" };
    }
    (async () => {
      try {
        const [id, selfie, proof] = await Promise.all([
          sign(submission.id_document_path),
          sign(submission.selfie_path),
          sign(submission.proof_of_address_path),
        ]);
        if (!cancelled) setUrls({ id, selfie, proof });
      } catch (error) {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "Unable to load KYC documents.");
        }
      }
    })();
    return () => {
      cancelled = true;
      objectUrls.forEach(URL.revokeObjectURL);
    };
  }, [submission]);

  async function decide(status: "approved" | "rejected") {
    if (status === "rejected" && !notes.trim()) {
      toast.error("Add reviewer notes explaining the rejection");
      return;
    }
    setBusy(true);
    try {
      await reviewKyc({
        data: {
          id: submission.id,
          status,
          note: notes.trim() || undefined,
        },
      });
      toast.success(`Marked ${status}`);
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border p-4">
          <div>
            <h3 className="font-bold">
              Review KYC · {submission.full_name ?? "Dojah applicant"}
            </h3>
            <p className="text-xs text-muted-foreground">
              Submitted {new Date(submission.created_at).toLocaleString()} · Status{" "}
              <span className="uppercase">{submission.status}</span>
            </p>
          </div>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>

        <div className="grid gap-5 p-5 md:grid-cols-2">
          <div className="space-y-3 text-sm">
            <Field label="Full name" value={submission.full_name} />
            <Field
              label="Date of birth"
              value={submission.date_of_birth ?? "Provided in Dojah"}
            />
            <Field label="Address" value={submission.address ?? "Provided in Dojah"} />
            <Field
              label="ID type"
              value={submission.provider_result?.id_type ?? submission.id_type ?? "Pending"}
            />
            <Field label="ID number" value={maskedId(submission)} />
          </div>
          <div className="space-y-3">
            <DocumentPreview label="ID document" url={urls.id?.url} isPdf={urls.id?.isPdf} />
            <DocumentPreview label="Selfie" url={urls.selfie?.url} isPdf={urls.selfie?.isPdf} />
            <DocumentPreview
              label="Proof of address"
              url={urls.proof?.url}
              isPdf={urls.proof?.isPdf}
            />
          </div>
        </div>

        <div className="space-y-3 border-t border-border p-5">
          <Label htmlFor="rn">Reviewer notes</Label>
          <Textarea
            id="rn"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Required when rejecting — shared with the user."
            maxLength={400}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => decide("rejected")} disabled={busy}>
              Reject
            </Button>
            <Button variant="gold" onClick={() => decide("approved")} disabled={busy}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Approve
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function DocumentPreview({
  label,
  url,
  isPdf = false,
}: {
  label: string;
  url?: string;
  isPdf?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold text-gold hover:underline"
          >
            Open
          </a>
        )}
      </div>
      {!url ? (
        <p className="text-xs text-muted-foreground">Not provided</p>
      ) : isPdf ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="block rounded-lg bg-secondary p-4 text-center text-sm font-semibold"
        >
          View PDF
        </a>
      ) : (
        <a href={url} target="_blank" rel="noreferrer">
          <img src={url} alt={label} className="max-h-56 w-full rounded-lg object-contain" />
        </a>
      )}
    </div>
  );
}



function DiditVerificationCard() {
  const startDidit = useServerFn(startDiditKycServer);
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-3 rounded-2xl border border-gold/40 bg-card p-6 shadow-soft">
      <div className="inline-flex items-center gap-2 rounded-full bg-gold-soft px-3 py-1 text-xs font-bold">
        <BadgeCheck className="h-3.5 w-3.5 text-gold" /> Automated Verification
      </div>
      <h2 className="font-display text-lg font-bold">Verify Identity with Didit</h2>
      <p className="text-sm text-muted-foreground">Complete a fast biometric and ID check to unlock full trading limits.</p>
      <Button
        variant="gold"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await startDidit();
            if (r?.url) window.location.href = r.url;
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Could not start verification");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
        Verify with Didit
      </Button>
    </div>
  );
}