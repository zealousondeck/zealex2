# Migration review: `20261204120000_secure_admin_wallet_and_deposit_ops.sql`

## Scope

Reviewed SQL migration:
`supabase/migrations/20261204120000_secure_admin_wallet_and_deposit_ops.sql`

This is a privilege and RLS hardening migration for wallets, transactions, profiles, KYC, roles, withdrawals, announcements, and referrals. It adds schema fields used by crypto/gift-card and withdrawal flows.

## 1. Tables, policies, grants, and direct-user impact

### `public.wallets`

- Revokes `INSERT`, `UPDATE`, and `DELETE` on the table from `authenticated`.
- Drops, if present:
  - `"Users can insert own wallet"`
  - `"Users can update own wallet"`
- Existing `SELECT` privileges and RLS policies are not changed by this migration.

Ordinary signed-in users can no longer insert, update, or delete wallet rows directly. Reads remain governed by the existing privileges and RLS policies. Wallet balance changes must use a trusted server flow/RPC or `service_role`.

### `public.transactions`

- Revokes `INSERT`, `UPDATE`, and `DELETE` on the table from `authenticated`.
- Drops, if present:
  - `"Users can insert own transactions"`
  - `"Users can update own transactions"`
- Existing `SELECT` access is unchanged.
- Adds, with `IF NOT EXISTS`:
  - `crypto_network text`
  - `crypto_tx_hash text`
  - `rate_snapshot numeric(18, 8)`
  - `giftcard_rate_id uuid` with an `ON DELETE SET NULL` foreign key to `public.giftcard_rates(id)`
- Creates unique index `transactions_crypto_hash_unique` over lower-cased `asset`, `crypto_network`, and `crypto_tx_hash`, only for crypto rows with a nonblank transaction hash.

Ordinary signed-in users can no longer directly insert or change transaction ledgers. This is intended to prevent users from creating completed or credit transactions themselves. Reads remain subject to existing RLS. The app's server-side transaction inserts using `supabaseAdmin`/`service_role` are outside these `authenticated` revocations.

### `public.profiles`

- Revokes all table-level `UPDATE` on `profiles` from `authenticated`.
- Then grants column-level `UPDATE` on only:
  - `full_name`
  - `avatar_url`
  - `phone`
  - `updated_at`
- It does not revoke `SELECT` or grant/ revoke `INSERT`/`DELETE`.

Ordinary users can update only those four profile columns. Direct browser updates of `account_status`, email/identity fields, or other profile columns are denied. Column-level privileges apply in addition to RLS policies. The app's profile save is compatible because it updates `full_name`, `phone`, and `updated_at`; `avatar_url` is also grantable. Admin account-status updates use `supabaseAdmin` and remain elevated-server operations.

### `public.kyc_submissions`

- Creates:
  - `"KYC reviewers read submissions"`: authenticated `SELECT` for `admin`, `super_admin`, or `kyc_officer`
  - `"KYC reviewers update submissions"`: authenticated `UPDATE` for `admin`, `super_admin`, or `kyc_officer`, with the role check in both `USING` and `WITH CHECK`
- Revokes table-level `UPDATE` and `INSERT` from `authenticated`.
- Drops, if present:
  - `"Users update own pending KYC"`
  - `"Users insert own KYC"`

Important: the migration creates the reviewer UPDATE policy **before** revoking all authenticated UPDATE table privilege, and it does not later restore an authenticated UPDATE grant. Therefore the policy by itself does not enable reviewer updates through an authenticated Postgres role; direct reviewer updates still require a privilege grant or an elevated/RPC path. The new RPC is service-role-only and is the intended review path.

Ordinary signed-in users can no longer directly insert or update KYC submissions. Their KYC submission currently goes through `submitKycServer`, which uses `supabaseAdmin`, so that server flow is not blocked by the authenticated revocations. This migration does not revoke direct `DELETE` or change `SELECT` generally.

### `storage.objects`

- Creates `"KYC reviewers read identity documents"` for authenticated users who have `admin`, `super_admin`, or `kyc_officer`, restricted to bucket `kyc-documents`.
- It does not revoke or replace other storage policies, and it does not add write grants.

Ordinary users without those roles do not gain document-review access from this policy.

### `public.user_roles`

- This migration creates/restricts `public.admin_mutate_role`, but does not drop or create RLS policies and does not revoke/grant table privileges on `public.user_roles`.
- Existing direct role-table reads/writes therefore remain governed by the pre-migration privileges and RLS policies, except that the new privileged RPC itself is no longer callable directly by ordinary roles.

Ordinary signed-in users lose direct EXECUTE permission for `admin_mutate_role`; this migration does not itself remove direct table-level privileges or policies that may already exist. The app should continue role checks/role mutation through server code and the service-role RPC.

### `public.withdrawal_requests`

- Adds, with `IF NOT EXISTS`:
  - `wallet_debited_at timestamptz`
  - `wallet_refunded_at timestamptz`
- Backfills `wallet_debited_at` for legacy rows it recognizes as approved/paid or in transfer stages:
  - status `approved` or `paid`, or
  - stage `transfer_initiating` or `transfer_pending_review`, or
  - a transfer reference plus stage `approved` or `paid`
- The backfill sets the marker to `COALESCE(updated_at, created_at)`.

There are no direct privilege or RLS policy changes to `withdrawal_requests` in this migration. Ordinary signed-in user behavior remains governed by existing policies, while the new RPCs manage debit/refund state atomically.

### `public.announcements`

- Grants table `INSERT`, `UPDATE`, and `DELETE` to `authenticated`.
- Drops `"Admins manage announcements"`, if present.
- Creates `"Announcement managers manage announcements"` for authenticated roles:
  - `admin`
  - `super_admin`
  - `support`
  - `moderator`
- The policy applies to `SELECT`, `INSERT`, `UPDATE`, and `DELETE` through `FOR ALL`.

The table grant is broad, but RLS restricts the rows and operations available to ordinary signed-in users. Existing `SELECT` behavior is otherwise unchanged. The policy's role set replaces the named prior policy.

### `public.referrals`

- This migration creates/restricts `public.admin_adjust_referral_earnings`, but does not change table policies or grants on `public.referrals`.

Ordinary signed-in users retain existing referral table privileges and RLS. They lose direct EXECUTE access to the new adjustment RPC.

### Other tables referenced only by RPC

The migration also writes or reads `deposit_requests`, `notifications`, `audit_logs`, and `referrals` through SECURITY DEFINER functions. It does not directly revoke, grant, or alter policies on these tables in this migration.

## 2. SECURITY DEFINER functions

All reviewed functions set `SET search_path = public`.

| Function | `auth.uid()` check inside function | Role check inside function | PUBLIC/anon revocation | service_role grant |
|---|---|---|---|---|
| `public.admin_adjust_wallet` | No | Yes; `_admin_id` must have `admin`, `super_admin`, or `finance` | Yes | Yes |
| `public.admin_review_deposit` | No | Yes; `_admin_id` must have `admin`, `super_admin`, or `finance` | Yes | Yes |
| `public.admin_mutate_role` | No | Yes; `_admin_id` must be `super_admin` | Yes | Yes |
| `public.admin_review_kyc` | No | Yes; `_admin_id` must have `admin`, `super_admin`, or `kyc_officer` | Yes | Yes |
| `public.debit_withdrawal_wallet` | No | Yes; `_admin_id` must have `admin`, `super_admin`, or `finance` | Yes | Yes |
| `public.finalize_paystack_withdrawal` | No | Yes; `_admin_id` must have `admin`, `super_admin`, or `finance` | Yes | Yes |
| `public.mark_manual_withdrawal_paid` | No | Yes; `_admin_id` must have `admin`, `super_admin`, or `finance` | Yes | Yes |
| `public.admin_adjust_referral_earnings` | No | Yes; `_admin_id` must have `admin`, `super_admin`, or `finance` | Yes | Yes |

None of these functions calls `auth.uid()`. Each instead receives an `_admin_id` argument and independently verifies that ID's role by calling `public.has_any_role(...)`. This is safe from ordinary browser callers because EXECUTE is revoked from `PUBLIC`, `anon`, and `authenticated` and granted only to `service_role`. The server must pass the authenticated context user ID, and the app RPC call path does so; a caller able to act as `service_role` is already fully trusted and could bypass the RPC's `_admin_id` argument.

The privilege statements are present for all eight functions: direct anonymous and signed-in RPC calls are revoked, and the service role is granted EXECUTE.

## 3. Re-run safety

Not fully idempotent.

Rerunnable items:

- `REVOKE` and `GRANT` statements are repeatable.
- `DROP POLICY IF EXISTS` is repeatable.
- `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` is repeatable.
- `CREATE UNIQUE INDEX IF NOT EXISTS` is repeatable only if creation would not encounter duplicate key values.
- `CREATE OR REPLACE FUNCTION` replaces the function body and is repeatable.
- The withdrawal backfill `UPDATE` is repeatable. It changes only rows still having `wallet_debited_at IS NULL`.

Items that can fail on re-run or initial reapplication:

- `"KYC reviewers read submissions"` uses plain `CREATE POLICY`, not `CREATE POLICY IF NOT EXISTS`. Re-running after this policy was successfully created will raise `policy "KYC reviewers read submissions" already exists`.
- `"KYC reviewers update submissions"` is also plain `CREATE POLICY` and has the same duplicate-policy failure.
- `"KYC reviewers read identity documents"` is plain `CREATE POLICY` and has the same duplicate-policy failure.
- `"Announcement managers manage announcements"` is plain `CREATE POLICY`; re-running after the first application fails because the policy already exists.
- `CREATE UNIQUE INDEX IF NOT EXISTS` can fail during initial or partial application if existing crypto transactions contain duplicate normalized hash values. `IF NOT EXISTS` helps only if the index already exists, not if duplicate data prevents creating it.
- The `giftcard_rate_id` foreign key addition can fail if the column already exists with an incompatible definition or if referenced key constraints/data are invalid, even though `ADD COLUMN IF NOT EXISTS` skips adding the column. The migration assumes `public.giftcard_rates(id)` exists and is compatible.

Supabase migrations are generally executed as migrations and should not normally be run twice; there is no explicit top-level idempotency transaction marker. Partial application can leave the KYC/announcement policy creation as the first rerun failure and must be reconciled before the migration is marked applied.

## 4. App feature impact

### If the migration is NOT applied

- Current admin RPC features fail: wallet adjustments, manual deposit review, KYC review, role mutation, referral earning adjustment, withdrawal debit/refund/finalization, and manual payout finalization.
- Crypto and gift-card server flows that insert the new fields can fail if code has already deployed while the database lacks `crypto_network`, `crypto_tx_hash`, `rate_snapshot`, or `giftcard_rate_id`.
- Admin withdrawal code that selects or updates `wallet_debited_at` / `wallet_refunded_at` will fail if those columns do not exist.
- The database remains less secure: old direct-wallet, direct-transaction, old KYC, old profile, and old role policies can continue to operate if the old policies/grants have not otherwise changed.
- KYC submission itself currently uses `supabaseAdmin`, so it can continue even if migration functions are absent.
- Server-side crypto, gift-card, and Sogo transaction inserts use `supabaseAdmin`, so they can continue if the required columns already exist.

### If the migration IS applied but the app code is NOT deployed

- Old browser code that updates or inserts `wallets`, `transactions`, own KYC submissions, or own pending KYC rows will receive privilege/RLS errors.
- Old wallet UI/admin code that writes wallets or inserts transactions directly will stop working; it must call the wallet, deposit, and withdrawal RPC/server flows.
- Old profile code remains compatible for normal fields, but old code that updates `account_status` directly from the browser will fail. The current app already routes account-status changes through `supabaseAdmin`.
- Old KYC review code that directly updates `kyc_submissions` from the authenticated browser role can fail because authenticated table UPDATE is revoked. The current app uses `admin_review_kyc` through `supabaseAdmin`.
- Old role-management code that directly inserts/deletes `user_roles` may remain policy-dependent, but old code calling `admin_mutate_role` by browser RPC will fail because EXECUTE is service-role-only. The current app uses the server RPC with `supabaseAdmin`.
- Old wallet/transaction read pages generally remain usable because `SELECT` and existing RLS are unchanged.
- Crypto/gift-card creation code that has not yet deployed the new fields will not send those fields, so the base migration itself does not break it. The deployed server code that does send them may require the new columns.
- Old withdrawal code that does not know the new debit/refund marker columns can continue to use withdrawal rows, but it will not benefit from or reliably maintain the new idempotent debit/refund state. It may disagree with the RPC state machine.

The current repository code is largely migration-compatible: profile updates use allowed columns; KYC submission/review use server/elevated paths; crypto/gift-card inserts use `supabaseAdmin`; and admin wallet/deposit/KYC/role/referral/withdrawal operations call or can call service-role RPCs.

## 5. Lockout, data-loss, and consistency risks

- No statement in the migration drops a table, truncates data, or deletes profile/wallet/transaction/KYC data.
- The `DROP POLICY IF EXISTS` statements remove direct RLS access for the named old policies but do not themselves delete rows.
- `admin_mutate_role` has a last-super-admin guard: it counts existing `super_admin` rows and refuses to revoke the role when the count is at most one. This is designed to reduce lockout risk. It may affect an account only if the caller is a super admin and the app/API has already passed the role checks.
- The role function does not check `auth.uid()` directly; it relies on `_admin_id`, `has_any_role`, and service-role-only EXECUTE. This is appropriate as written, but a miscalling server could pass another user's ID and would still need that passed ID to hold the required role.
- Profile hardening does not set `account_status`; it preserves it and can prevent direct client changes. It could make old admin UI lock/change-account-status operations fail, but it does not change existing account statuses or lock users out by the migration itself.
- The legacy withdrawal backfill is idempotent and does not change balances or row status. Its marker may be misleading if a legacy row was marked approved/paid by an external transfer flow without an actual wallet debit. That can make new withdrawal reconciliation functions treat state inconsistently, but it does not delete or rewrite the amount/balance.
- KYC reviewer policies and revocations can leave reviewer UI direct updates blocked. This can operationally lock staff out of direct KYC updates, but it can be worked around with the service-role RPC. It does not lose KYC rows.
- The crypto hash unique index can fail migration deployment when historical duplicates exist; it does not silently delete duplicates. A migration that has already partially run should be treated by data state, not just rerun.
- Balance-changing RPCs use row locks and several guards:
  - wallet adjustment rejects zero/non-two-decimal amounts, negative balances, missing wallets, and unauthorized IDs
  - deposit approval rejects invalid status/currency/amount, only reviews pending deposits, and has duplicate/idempotent handling
  - withdrawal debit/refund/finalization checks reserved state and existing ledger state
- `admin_adjust_referral_earnings` refuses negative earnings.
- The migration does not itself revoke the super admin role, delete all admins, or remove any existing row. The main operational lockout risks are privilege/policy drift and old code not matching the service-role-only RPC surface, not data deletion.
