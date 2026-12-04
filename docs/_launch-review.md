# Zealex launch review

Read-only review of the requested purchase, payout, receipt flows, and requested receipt redesign. No application code was changed.

## A. Airtime and data purchases

### Where the money comes from

The bills page presents the service as being paid "from your Naira wallet" ([dashboard.bills.tsx](../src/routes/_authenticated/dashboard.bills.tsx)). But the purchase handler in [bills.ts](../src/lib/sogo/bills.ts) builds a Sogo airtime/data request and sends it directly to the Sogo provider. It does not read a wallet, debit a wallet, or call a database wallet-debit function. The funding source is therefore the server-configured Sogo account/balance (or provider billing arrangement), not a demonstrated per-user wallet debit. The UI's wallet statement is inconsistent with the purchase implementation.

### Checks and idempotency

- **Atomic wallet balance check/debit:** No. No user wallet balance is read or debited in this flow, atomically or otherwise.
- **Idempotency-Key:** Yes, on the outbound Sogo POST. `reserveTradeIntent()` creates a deterministic per-user/type/payload key, and `sogoRequest()` places it in the `Idempotency-Key` header. The same payload can reuse the same reservation/key on retry. An existing intent with a provider reference is treated as duplicate; an intent still marked `reserved` is rejected as already processing. Failed reservations may be reopened for retry.
- **Exactly-once wallet refund on failure/refund:** No wallet debit/refund is implemented in this purchase handler. Failed provider calls create a failed transaction record; no wallet refund can be confirmed. A Sogo webhook may update a linked transaction, but the inspected reconciliation function does not implement a wallet refund for bills.
- **Webhook support:** [sogo-webhook.ts](../src/routes/sogo-webhook.ts) accepts signed Sogo transaction events and calls `reconcile_sogo_transaction`. That function ([20260902123000_sogo_webhook_reconciliation.sql](../supabase/migrations/20260902123000_sogo_webhook_reconciliation.sql)) matches a provider record/transaction and handles status changes, but settlement is restricted to `transaction_row.type = 'sell'` for NGN crediting. Bill purchases are inserted as `type: 'buy'`, and no bill-specific wallet refund logic exists. It does not provide failed/refunded bill wallet reimbursements as written. Also, the webhook returns early for blocked statuses (`failed`, `cancelled`, `refunded`, etc.), so those events are not reconciled by the RPC at all.
- **Server-side amount validation:** Partial. Zod requires `amount` to be positive if supplied, and the handler requires it for airtime. The plan/catalog price is not re-derived or compared server-side in the purchase handler: airtime accepts caller-provided amount; data sends caller-provided `variationCode` without validating it against a server-fetched plan/price. Thus basic positive amount validation exists, but authoritative amount/price validation is not established.
- **Authentication:** Yes. `purchaseBill` has `requireSupabaseAuth`; `context.userId` is used when reserving and recording the transaction. Catalog/plan/verification endpoints are also protected by this middleware.

### A conclusions

Airtime/data currently do not debit the signed-in user's Naira wallet; the purchase path lacks an atomic balance check and debit, and no exactly-once wallet refund is present. The Sogo idempotency header is used for retries, but it does not solve wallet settlement/refund. The server requires authentication and basic positive amounts, though data-plan price integrity is not independently validated server-side in the purchase handler.

## B. Withdrawal approval

### Paystack key and mode

[paystack-transfers.server.ts](../src/lib/paystack-transfers.server.ts) calls `paystackSecret()` from [banking.server.ts](../src/lib/banking.server.ts), which reads `PAYSTACK_SECRET_KEY` and checks only that it begins with `sk_`. It does not distinguish `sk_test_` from `sk_live_`; the environment's configured key determines test/live behavior. The code alone cannot establish whether the deployment is using test or live credentials.

### Authorization, race behavior, and idempotency

- The server function requires Supabase authentication and explicitly checks `user_roles`. It permits `admin`, `super_admin`, or `finance` roles (so it is not restricted strictly to only the two admin role names).
- It short-circuits if the request has a transfer code or is in `transfer_initiating` / `transfer_pending_review`.
- Before wallet debit/provider transfer it conditionally updates the request from `pending`, excluding `transfer_initiating`, and requires `transfer_code IS NULL`; a no-row claim is treated as duplicate. This request-level claim is intended to prevent concurrent double-clicks from sending two transfers.
- This is not a single atomic database function/transaction spanning the claim, wallet debit, external Paystack transfer, and final status save. The wallet update uses a conditional `balance >= amount` filter, but overall approval is a multi-step server workflow. A crash or uncertain provider response can leave the request in `transfer_pending_review`; the code deliberately retains the debit and reference rather than retrying a possibly accepted transfer. Idempotency against repeated clicks is guarded in application logic and conditional updates, but is not a global atomic DB transaction with Paystack.

### Wallet behavior on transfer failure

The wallet is debited after the withdrawal is claimed and before Paystack transfer. If the provider explicitly returns a failed outcome, `refundWallet()` credits the amount and the request returns to pending/under review. If the transfer helper throws for clearly local configuration/invalid-amount errors, the code refunds and restores request fields. For uncertain network errors, it keeps the debit and marks `transfer_pending_review`, because Paystack may already have accepted the transfer; this requires status verification before retry. A successful or pending transfer leaves the wallet debited.

## STEP 1. Receipt rendering, download, and sharing inventory

Search scope: `src` for `ReceiptActions`, `html2canvas`, `jspdf`, and receipt-related code.

| File | Transaction types/data | Current behavior |
| --- | --- | --- |
| [ReceiptActions.tsx](../src/components/dashboard/ReceiptActions.tsx) | Shared action used by dashboard transaction rows and deposit/withdrawal histories | Dropdown offers Download PDF and Download CSV. No image download or Share action. |
| [receipts.ts](../src/lib/receipts.ts) | Generic receipt input; currently populated by crypto, gift-card, deposit, and withdrawal records | Creates a text-oriented A4 PDF via jsPDF and a CSV via Blob download. No HTML capture, PNG, or navigator.share. |
| [dashboard.index.tsx](../src/routes/_authenticated/dashboard.index.tsx) | Recent transactions, currently crypto and gift-card records where present | Maps transaction type/category/asset/amount/quantity/reference/status/date into `ReceiptActions`. Does not currently supply bills or withdrawal rows. |
| [dashboard.deposit.tsx](../src/routes/_authenticated/dashboard.deposit.tsx) | Deposit request history | Renders `ReceiptActions` with amount, currency, stage/status/date/reference/note. This file exports `RequestHistory`. |
| [dashboard.withdraw.tsx](../src/routes/_authenticated/dashboard.withdraw.tsx) | Withdrawal request history | Reuses `RequestHistory` from dashboard.deposit.tsx, so withdrawals also use the generic PDF/CSV action. |
| [dashboard.crypto.tsx](../src/routes/_authenticated/dashboard.crypto.tsx) | Crypto | Contains upload helper text mentioning a user-provided screenshot/receipt; this is not a generated transaction receipt. No `ReceiptActions` usage found here. |
| [dashboard.bills.tsx](../src/routes/_authenticated/dashboard.bills.tsx) | Bills | Purchase form only; no receipt rendering/action found. |
| [dashboard.exchange.tsx](../src/routes/_authenticated/dashboard.exchange.tsx) | Gift cards | Trading page; no receipt action found directly. Gift-card trades can appear in the dashboard transaction row. |

**Coverage summary:** Crypto and gift-card transactions are receipted through the dashboard transaction list; deposits and withdrawals are receipted in their history list. Bills have no receipt UI. No specific receipt rendering was found for a crypto order-history page beyond generic dashboard transactions. There are no `html2canvas` imports/usages, and PDF is jsPDF text generation rather than image capture. Sharing is not implemented.

## Receipt redesign requirements captured for implementation

The requested next change is scoped to receipt UI and receipt-generation code only: one shared `src/components/receipt/TransactionReceipt.tsx` for every transaction type, styled as a responsive ~380px fintech receipt using the existing Zealex tokens/brand assets, status treatment, Naira amount, safe transaction details, masked withdrawal account, copyable on-screen reference, dotted tear line, and support contact sourced from project instructions. Provide PNG image download at scale 2/3, PDF download, and Share with native PNG sharing when supported (otherwise download); wait for the logo to load and enable CORS when needed. Use explicit hex/RGB inline colors inside the captured surface to avoid html2canvas incompatibility with `oklch`/`color-mix`; keep action controls outside the capture. Verify at 360px and 768px and for success/pending/failed states. Security requirement: do not expose gift-card codes/PINs, full account numbers, full user IDs, or secrets; do not add queries.

The repository currently has no support email listed in `AGENTS.md`; that file only contains the Lovable history warning and two layout conventions. The support email must be sourced from another existing project source before rendering it; it must not be invented. The current visible logo source should also be checked during implementation.

## Files created or changed

- Created: [docs/_launch-review.md](./_launch-review.md)
- No application files changed.

No build or terminal commands were run, as requested. After receipt UI work is implemented, run `npm run build` yourself.
