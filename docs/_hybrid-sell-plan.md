# Hybrid gift-card sell plan (read-only review)

**Scope constraint:** Keep the existing Sogo SELL path in `src/lib/sogo/gift-cards.ts` and the current Sogo sell form behavior unchanged. The recommendations below add a separate manual-review branch for active brands in `giftcard_rates` that are not in the Sogo sell catalog. No code or SQL was changed or run for this report.

## 1. What `src/lib/giftcard-exchange.ts` already does

This file provides client-side React Query hooks and types for a manual gift-card trade flow:

- `useGiftCardRates()` reads active rows from `giftcard_rates`, ordered by brand.
- `useKycGate()` reads the signed-in user's latest KYC state.
- `useMyGiftCardTrades()` reads the signed-in user's own gift-card rows from `transactions` (including `proof_path`).
- `useSubmitGiftCardTrade()` validates input and approved KYC, computes a Naira payout with `computeNairaPayout(input.amount, input.rate)`, optionally uploads an image, inserts a pending `transactions` row with `category: 'giftcard'`, and inserts a notification.

The manual submission writes to `storage` bucket `Trades` (optional image) and tables `transactions` and `notifications`. It does **not** directly credit a wallet. Wallet credit is deferred until an admin completes the transaction using the settlement RPC described below.

Important implementation/security details:

- The hook accepts `rate`, `minAmount`, and card value from the client. The payout amount (`transactions.amount`) is computed client-side and inserted directly, so the hook itself does not authoritatively fetch/lock the applicable rate at submission.
- It appends the E-code redemption code to `reviewer_notes` in plain text. That is sensitive card data, not merely a note; it can be exposed through normal admin transaction reads and potentially other surfaces that display notes. Avoid repeating this design in the new branch.
- Physical proof upload failures are swallowed and saved as `proof_path: 'pending_manual_upload'`; the transaction still submits, so the reviewer may have no image.
- Reference generation uses timestamp plus a short random suffix; there is no unique fingerprint for the card code, so it does not prevent same-code resubmission.
- This implementation is not currently wired into the examined Sogo form in `dashboard.exchange.tsx`; that route imports and submits through the Sogo functions.

## 2. Admin approval and wallet settlement today

`useUpdateTransactionStatus()` in `src/lib/admin-data.ts` calls the authenticated `updateTransactionStatusServer` server function. The server verifies the caller has `admin`, `super_admin`, or `finance`, then invokes `settle_exchange_transaction`.

The migration `supabase/migrations/20260826143000_authoritative_exchange_settlement.sql` defines that RPC. It:

1. Locks the eligible crypto/gift-card transaction row with `FOR UPDATE`.
2. For a sell approved as `completed`, locks the user's NGN wallet row with `FOR UPDATE`.
3. Credits the wallet by `transaction_row.amount`, marks the transaction completed and sets `wallet_settled_at`, and writes audit/notification records.
4. Returns a duplicate result for an already completed transaction; later concurrent approvals serialize on the locked transaction and see its completed/settled state.

**Assessment:** wallet settlement is atomic within this database function and is designed to credit exactly once, assuming all completion actions go through this RPC. A failure during the function rolls its database work back. The RPC is granted to `service_role`, not directly to authenticated clients; the server function performs the role check.

**Rate used:** It uses the payout already stored in `transactions.amount`; it does not look up the current `giftcard_rates` rate or recompute from `quantity`. For Sogo orders, the order amount comes from Sogo's returned payout. For rows created by `useSubmitGiftCardTrade`, amount is the client-calculated payout at submit time, and reviewer notes contain a quoted rate; the RPC credits that stored amount. There is no separate immutable structured rate snapshot on the transaction row in the examined migration. Thus the current rate is not applied on approval, but the client can currently choose the submitted amount/rate in the manual hook unless another policy/service constrains it.

## 3. Proof image storage and admin viewing

- **Bucket:** `Trades`.
- **Path:** `{signed-in-user-uuid}/giftcard/{timestamp}.{extension}`. The manual hook permits a sanitized extension derived from the filename and enforces a 5 MB maximum; the Sogo dashboard upload uses the same prefix and validates JPEG/PNG up to 2 MB before sending a physical-card photo to Sogo.
- **Admin display:** `src/routes/_authenticated/admin.exchange.tsx` opens the order, reads its `proof_path`, and calls `supabase.storage.from('Trades').createSignedUrl(proof, 300)`. It displays the signed image URL in the trade dialog. The admin interface also checks `manage_transactions` permission. A `pending_manual_upload` sentinel is excluded from signing and results in the “No proof uploaded” UI.
- **RLS/policy evidence:** In the tracked migrations searched, I found explicit storage object policies for `kyc-documents`, but **no** `Trades` bucket creation or `storage.objects` policy definitions for the `Trades` bucket. The repo therefore does not establish which deployed `Trades` RLS policies apply. Client uploads and admin signed-URL creation depend on bucket settings/policies configured elsewhere (possibly in the Supabase project dashboard). Confirm the deployed bucket is private and has a narrowly scoped owner-upload policy plus staff read access; do not assume public access or infer missing policies.

## 4. Proposed UI and implementation outline

### Brand selection behavior

Build a single dropdown from two sources:

1. Sogo sell catalog brands, tagged **Automatic**.
2. Active `giftcard_rates` brands not present in the Sogo catalog, tagged **Manual review**.

Use normalized brand names for matching, but preserve each source's original stable identifier. If an active `giftcard_rates` brand matches a Sogo brand, the Sogo entry wins and is automatic (avoid two options for one brand). Only rates with `is_active = true` are eligible for the manual branch. Keep current Sogo fields and submission behavior unchanged for automatic entries; selecting a manual entry shows the manual-review form and submits through a new secure server-side path. Include the relevant currency, card format, country, amount, physical proof or E-code details, and an estimated payout. Make clear the amount is a quote pending review.

### Files to change in a future implementation

- `src/routes/_authenticated/dashboard.exchange.tsx` — merge dropdown options and branch the existing form by source, without changing the existing Sogo sell submission branch.
- `src/lib/giftcard-exchange.ts` — retain/reuse the read hooks and add or adapt client mutation wiring for the new authenticated manual-submission server function. Do not trust a client-provided rate or payout.
- **New:** `src/lib/giftcard-exchange.server.ts` (or equivalent server-only module) — authenticate user, verify approved KYC, resolve an active matching `giftcard_rates` row, choose the approved sell-to-platform rate field (likely `buy_rate`, but confirm business meaning), validate card value/minimum/currency/type, persist an immutable quote snapshot, and create the pending manual order. Keep any raw E-code out of `reviewer_notes` and ordinary transaction list payloads; use a restricted/short-lived review flow or protected secret storage.
- `src/routes/_authenticated/admin.exchange.tsx` — show manual-vs-Sogo source and saved rate/amount snapshot to reviewers; continue using the existing approval RPC for settlement. Avoid displaying full redemption codes outside the narrowly authorized review action.
- **New SQL migration (proposal below)** — snapshot rate/source and enforce duplicate submission protection at the database boundary. If the submission/order creation is moved into an RPC for atomicity, grant execution only to `service_role`; the authenticated server function must perform auth/KYC checks and pass the verified user ID.
- `src/lib/sogo/gift-cards.ts` — **do not change**; it remains the automatic flow.

### SQL proposal (not applied)

At minimum, persist the exact rate row and rate/value snapshot used at submission, and add a unique digest to stop repeated E-code submissions. Do not store the raw code in these new columns. Example schema migration fragment:

```sql
alter table public.transactions
  add column if not exists giftcard_source text,
  add column if not exists giftcard_rate_id uuid references public.giftcard_rates(id) on delete set null,
  add column if not exists giftcard_rate_snapshot numeric(18, 2),
  add column if not exists giftcard_currency_snapshot text,
  add column if not exists giftcard_submission_fingerprint text;

alter table public.transactions
  add constraint transactions_giftcard_source_check
  check (giftcard_source is null or giftcard_source in ('sogo', 'manual'));

create unique index if not exists transactions_giftcard_submission_fingerprint_unique
  on public.transactions (giftcard_submission_fingerprint)
  where giftcard_submission_fingerprint is not null;
```

This fragment is illustrative, not sufficient alone: a trusted server must generate the fingerprint (for example HMAC-SHA-256 of a normalized code using a server secret, scoped by brand/country where appropriate) and write rate snapshot/payout from the database-selected rate, never from client claims. For stronger atomicity, create a private `giftcard_manual_submissions` table with a unique fingerprint and have a `SECURITY DEFINER` submission RPC lock/validate the active rate and insert both the transaction and submission record in one transaction. Revoke that RPC from `public`, `anon`, and `authenticated`; grant only to `service_role`, and ensure its search path is fixed. Keep raw codes encrypted or in restricted storage and exclude them from general transaction reads. The existing settlement RPC can still credit the stored `transactions.amount` exactly once.

If the `Trades` bucket currently lacks tracked policies, add explicit private-bucket storage policies separately after verifying deployed policy state. Illustrative least-privilege intent (adapt to actual roles/project configuration; do not apply blindly):

```sql
-- Authenticated users may add proof only under their own UUID folder.
create policy "Users upload own trade proof"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'Trades'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Staff may read trade proof to review it; user reads own proof if needed.
create policy "Owners and staff read trade proof"
on storage.objects for select to authenticated
using (
  bucket_id = 'Trades'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.has_any_role(auth.uid(), array['admin','super_admin','finance','support']::public.app_role[])
  )
);
```

Do not add broad authenticated `UPDATE`/`DELETE` policies without a product need. Verify whether `Trades` is actually private before choosing policies; signed URLs rely on appropriately authorized object access.

## 5. Risks and recommended controls

| Risk | Current exposure / mitigation |
| --- | --- |
| **Double credit** | The existing settlement RPC uses row locks plus `wallet_settled_at` and duplicate-completed handling, so repeat admin approvals through it should not credit twice. Preserve that single path; do not implement a separate manual wallet update. Ensure manual requests are real `sell` transactions in `category = 'giftcard'` and never permit client status completion. |
| **Rate change between submit and approval** | The current settlement RPC credits stored `transactions.amount` and does not look up current rates, which is good for quote consistency only if the stored amount was server-authoritatively derived. Existing `giftcard-exchange.ts` trusts client `rate` and `amount`. Snapshot `giftcard_rate_id`, rate, currency, face value, and computed payout at submit; display that snapshot at review. If the operator intends to change the quote, require an explicit user re-acceptance rather than silently using the current rate. |
| **Fake or missing proof** | Client upload is not validation of card authenticity; the manual hook can continue after an upload error by storing a sentinel. Require successful upload for physical cards in the new path, inspect media type/size server-side where possible, use a private bucket and signed short-lived admin links, and require human verification before approval. A user-provided image/code cannot prove card balance/redeemability by itself. |
| **Same code submitted twice** | There is no duplicate-code detection. E-code is currently stored verbatim in `reviewer_notes`; the random transaction reference does not prevent reuse. Generate a server-side keyed digest of normalized code and enforce a unique database index (scope/key design should account for brand/country). Reject duplicates before submission. Never log the raw code or return it through general transaction history. |
| **Client-controlled price/identity** | Existing manual hook calculates and inserts payout client-side and uses client database calls. Put rate lookup, KYC check, payout calculation, immutable quote, and dedupe on the server/database boundary. Ensure the authenticated user ID is derived from session, not a request field. |
| **Brand collisions/outdated catalog** | Merge with normalized names; give Sogo automatic precedence for any overlap. Show manual only for active admin rates absent from Sogo catalog. Keep source/identifier with the option so a manual rate row cannot accidentally be submitted to the Sogo endpoint. |

## Files reviewed

- `src/lib/giftcard-exchange.ts`
- `src/lib/sogo/gift-cards.ts`
- `src/routes/_authenticated/dashboard.exchange.tsx`
- `src/lib/admin-data.ts`
- `src/routes/_authenticated/admin.exchange.tsx`
- `src/lib/rates.ts`
- `supabase/migrations/20260717084600_6939c743-4ec4-42f8-89ba-aa55e4ac8e4f.sql`
- `supabase/migrations/20260826143000_authoritative_exchange_settlement.sql`
- `supabase/migrations/20260714121433_b07f784e-f7c9-453b-a163-8f3dac10b06a.sql`

**Report file:** `docs/_hybrid-sell-plan.md`. It is the only file created; no application files or SQL migrations were changed. No terminal commands were run.
