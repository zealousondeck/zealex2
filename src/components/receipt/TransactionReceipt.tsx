import { Check, Clock3, Copy, X } from "lucide-react";
import { useState } from "react";
import type { RefObject } from "react";
import type { ReceiptInput } from "@/lib/receipts";

const colors = {
  background: "#ffffff",
  foreground: "#292722",
  muted: "#817d74",
  gold: "#D9A441",
  goldSoft: "#F7F0E1",
  border: "#E8E4DC",
  success: "#23845F",
  successSoft: "#E8F4EE",
  pending: "#AD791F",
  pendingSoft: "#FBF3E2",
  failed: "#C4443D",
  failedSoft: "#FBEDEC",
};

function getStatus(status: string) {
  const normalized = status.trim().toLowerCase();
  if (["completed", "success", "paid", "approved"].includes(normalized)) {
    return { label: "Successful", title: "Transaction Successful", Icon: Check, color: colors.success, soft: colors.successSoft };
  }
  if (["failed", "cancelled", "canceled", "rejected", "declined"].includes(normalized)) {
    return { label: normalized === "cancelled" || normalized === "canceled" ? "Cancelled" : normalized === "rejected" ? "Rejected" : "Failed", title: `Transaction ${normalized === "cancelled" || normalized === "canceled" ? "Cancelled" : normalized === "rejected" ? "Rejected" : "Failed"}`, Icon: X, color: colors.failed, soft: colors.failedSoft };
  }
  return { label: "Pending", title: "Transaction Processing", Icon: Clock3, color: colors.pending, soft: colors.pendingSoft };
}

function formatNaira(value: number | undefined, currency = "NGN") {
  if (value === undefined || !Number.isFinite(Number(value))) return "—";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: currency === "NGN" ? "NGN" : "NGN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function formatDate(value: string | Date) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function maskedAccount(value?: string | null) {
  const digits = (value ?? "").replace(/\D/g, "");
  if (!digits) return "—";
  return digits.length > 4 ? `•••• ${digits.slice(-4)}` : "••••";
}

export function TransactionReceipt({
  receipt,
  captureRef,
}: {
  receipt: ReceiptInput;
  captureRef: RefObject<HTMLDivElement | null>;
}) {
  const [copied, setCopied] = useState(false);
  const status = getStatus(receipt.status);
  const StatusIcon = status.Icon;
  const transactionType = receipt.transactionType ?? receipt.title.replace(/\s*receipt$/i, "");
  const details = [
    { label: "Transaction type", value: transactionType },
    ...(receipt.asset ? [{ label: "Asset or service", value: receipt.asset }] : []),
    ...(receipt.quantity !== undefined && receipt.quantity !== null
      ? [{ label: receipt.quantityLabel ?? "Quantity", value: String(receipt.quantity) }]
      : []),
    ...(receipt.rate ? [{ label: "Rate used", value: receipt.rate }] : []),
    ...(receipt.currency ? [{ label: "Currency", value: receipt.currency }] : []),
    ...(receipt.bankName ? [{ label: "Bank", value: receipt.bankName }] : []),
    ...(receipt.accountNumber ? [{ label: "Account number", value: maskedAccount(receipt.accountNumber) }] : []),
    { label: "Status", value: status.label },
  ];

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(receipt.reference);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div
      ref={captureRef}
      style={{
        position: "relative",
        isolation: "isolate",
        overflow: "hidden",
        width: "100%",
        maxWidth: "380px",
        margin: "0 auto",
        borderRadius: "24px",
        background: colors.background,
        color: colors.foreground,
        boxShadow: "0 18px 48px rgba(34, 29, 19, 0.13), 0 3px 10px rgba(34, 29, 19, 0.06)",
        fontFamily: "Arial, Helvetica, sans-serif",
      }}
    >
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          zIndex: -1,
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gridAutoRows: "86px",
          alignItems: "center",
          justifyItems: "center",
          overflow: "hidden",
          opacity: 0.035,
          pointerEvents: "none",
        }}
      >
        {Array.from({ length: 18 }, (_, index) => (
          <span key={index} style={{ color: colors.gold, fontSize: "17px", fontWeight: 800, transform: "rotate(-28deg)" }}>
            Zealex
          </span>
        ))}
      </div>

      <header style={{ padding: "26px 28px 20px", textAlign: "center" }}>
        <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "9px" }}>
          <img
            src="/favicon.svg"
            crossOrigin="anonymous"
            alt=""
            width="34"
            height="34"
            style={{ display: "block", width: "34px", height: "34px", objectFit: "contain" }}
          />
          <span style={{ color: colors.foreground, fontSize: "22px", fontWeight: 800, letterSpacing: "-0.8px" }}>
            Zealex
          </span>
        </div>
        <div style={{ height: "2px", width: "100%", marginTop: "20px", background: colors.gold }} />
      </header>

      <section style={{ padding: "10px 24px 24px", textAlign: "center" }}>
        <span
          style={{
            display: "inline-flex",
            width: "58px",
            height: "58px",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "50%",
            background: status.soft,
            color: status.color,
          }}
        >
          <StatusIcon size={28} strokeWidth={2.5} />
        </span>
        <h2 style={{ margin: "14px 0 0", color: colors.foreground, fontSize: "18px", fontWeight: 700 }}>
          {status.title}
        </h2>
        <p style={{ margin: "16px 0 0", color: colors.foreground, fontSize: "32px", fontWeight: 800, letterSpacing: "-1px", overflowWrap: "anywhere" }}>
          {formatNaira(receipt.amount)}
        </p>
        <p style={{ margin: "8px 0 0", color: colors.muted, fontSize: "12px" }}>
          {formatDate(receipt.createdAt)}
        </p>
      </section>

      <div style={{ position: "relative", height: "24px", margin: "0 0 4px", display: "flex", alignItems: "center" }}>
        <span style={{ position: "absolute", left: "-12px", width: "24px", height: "24px", borderRadius: "50%", background: "#F6F4EF" }} />
        <div style={{ width: "100%", borderTop: `2px dotted ${colors.border}` }} />
        <span style={{ position: "absolute", right: "-12px", width: "24px", height: "24px", borderRadius: "50%", background: "#F6F4EF" }} />
      </div>

      <section style={{ padding: "10px 26px 20px" }}>
        {details.map((row) => (
          <div
            key={row.label}
            style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "14px", padding: "12px 0", borderBottom: `1px solid ${colors.border}` }}
          >
            <span style={{ flex: "0 0 auto", color: colors.muted, fontSize: "12px" }}>{row.label}</span>
            <span style={{ minWidth: 0, color: colors.foreground, fontSize: "12px", fontWeight: 700, textAlign: "right", overflowWrap: "anywhere" }}>
              {row.value}
            </span>
          </div>
        ))}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", padding: "12px 0 4px" }}>
          <span style={{ color: colors.muted, fontSize: "12px" }}>Reference</span>
          <span style={{ display: "inline-flex", minWidth: 0, alignItems: "center", gap: "7px" }}>
            <span style={{ color: colors.foreground, fontFamily: "monospace", fontSize: "11px", fontWeight: 700, overflowWrap: "anywhere", textAlign: "right" }}>
              {receipt.reference}
            </span>
            <button
              type="button"
              data-receipt-exclude="true"
              onClick={copyReference}
              aria-label="Copy reference"
              title={copied ? "Copied" : "Copy reference"}
              style={{ display: "inline-flex", flex: "0 0 auto", width: "26px", height: "26px", alignItems: "center", justifyContent: "center", border: `1px solid ${colors.border}`, borderRadius: "8px", background: colors.background, color: colors.muted, cursor: "pointer" }}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </span>
        </div>
      </section>

      <footer style={{ padding: "17px 24px 22px", borderTop: `1px solid ${colors.border}`, textAlign: "center" }}>
        <p style={{ margin: 0, color: colors.foreground, fontSize: "12px", fontWeight: 700 }}>
          Thank you for trading with Zealex
        </p>
        <a href="mailto:support@zealex.com" style={{ display: "inline-block", marginTop: "7px", color: colors.muted, fontSize: "11px", textDecoration: "none" }}>
          support@zealex.com
        </a>
        <p style={{ margin: "11px 0 0", color: colors.muted, fontSize: "9px" }}>
          Keep this receipt for your records.
        </p>
      </footer>
    </div>
  );
}
