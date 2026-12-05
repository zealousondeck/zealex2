-- Restrict direct wallet writes. Wallet mutations must use trusted financial flows.
REVOKE INSERT, UPDATE, DELETE ON public.wallets FROM authenticated;
DROP POLICY IF EXISTS "Users can insert own wallet" ON public.wallets;
DROP POLICY IF EXISTS "Users can update own wallet" ON public.wallets;

-- Transactions with payout amounts/statuses are written only by trusted server flows.
REVOKE INSERT, UPDATE, DELETE ON public.transactions FROM authenticated;
DROP POLICY IF EXISTS "Users can insert own transactions" ON public.transactions;
DROP POLICY IF EXISTS "Users can update own transactions" ON public.transactions;
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS crypto_network text,
  ADD COLUMN IF NOT EXISTS crypto_tx_hash text,
  ADD COLUMN IF NOT EXISTS rate_snapshot numeric(18, 8),
  ADD COLUMN IF NOT EXISTS giftcard_rate_id uuid REFERENCES public.giftcard_rates(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS transactions_crypto_hash_unique
  ON public.transactions (lower(asset), lower(crypto_network), lower(crypto_tx_hash))
  WHERE category = 'crypto' AND crypto_tx_hash IS NOT NULL AND btrim(crypto_tx_hash) <> '';

CREATE OR REPLACE FUNCTION public.admin_adjust_wallet(
  _admin_id uuid,
  _wallet_id uuid,
  _delta numeric,
  _reason text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  wallet_row public.wallets%ROWTYPE;
  next_balance numeric;
BEGIN
  IF NOT public.has_any_role(_admin_id, ARRAY['admin','super_admin','finance']::public.app_role[]) THEN
    RAISE EXCEPTION 'Unauthorized administrator';
  END IF;
  IF _delta IS NULL OR _delta = 0 OR round(_delta, 2) <> _delta THEN
    RAISE EXCEPTION 'Adjustment must be non-zero and have at most two decimal places';
  END IF;
  IF _reason IS NULL OR btrim(_reason) = '' OR length(btrim(_reason)) > 200 THEN
    RAISE EXCEPTION 'A reason of 1 to 200 characters is required';
  END IF;

  SELECT * INTO wallet_row FROM public.wallets WHERE id = _wallet_id FOR UPDATE;
  IF wallet_row.id IS NULL THEN RAISE EXCEPTION 'Wallet not found'; END IF;
  next_balance := wallet_row.balance + _delta;
  IF next_balance < 0 THEN RAISE EXCEPTION 'Balance cannot go negative'; END IF;

  UPDATE public.wallets SET balance = next_balance, updated_at = now() WHERE id = wallet_row.id;
  INSERT INTO public.transactions(user_id, type, category, asset, amount, status, stage, reference, reviewer_notes)
  VALUES (wallet_row.user_id, CASE WHEN _delta > 0 THEN 'credit' ELSE 'debit' END,
    'wallet_adjustment', wallet_row.currency, abs(_delta), 'completed', 'admin_adjusted',
    'WALLET-' || upper(replace(gen_random_uuid()::text, '-', '')), btrim(_reason));
  INSERT INTO public.notifications(user_id, title, body, category)
  VALUES (wallet_row.user_id,
    CASE WHEN _delta > 0 THEN 'Wallet credited' ELSE 'Wallet debited' END,
    CASE WHEN _delta > 0 THEN 'Credit' ELSE 'Debit' END || ' of ₦' || abs(_delta)::text || ' — ' || btrim(_reason),
    'wallet');
  INSERT INTO public.audit_logs(admin_id, action, entity_type, entity_id, details)
  VALUES (_admin_id, CASE WHEN _delta > 0 THEN 'wallet.credit' ELSE 'wallet.debit' END,
    'wallets', wallet_row.id::text,
    jsonb_build_object('delta', _delta, 'reason', btrim(_reason), 'balance_after', next_balance, 'user_id', wallet_row.user_id));

  RETURN jsonb_build_object('ok', true, 'balance', next_balance, 'user_id', wallet_row.user_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_adjust_wallet(uuid, uuid, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_wallet(uuid, uuid, numeric, text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_review_deposit(
  _admin_id uuid,
  _deposit_id uuid,
  _target_status text,
  _note text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deposit_row public.deposit_requests%ROWTYPE;
  wallet_row public.wallets%ROWTYPE;
  new_balance numeric;
BEGIN
  IF NOT public.has_any_role(_admin_id, ARRAY['admin','super_admin','finance']::public.app_role[]) THEN
    RAISE EXCEPTION 'Unauthorized administrator';
  END IF;
  IF _target_status NOT IN ('approved', 'rejected') THEN RAISE EXCEPTION 'Invalid deposit decision'; END IF;
  IF _note IS NOT NULL AND length(_note) > 400 THEN RAISE EXCEPTION 'Note is too long'; END IF;

  SELECT * INTO deposit_row FROM public.deposit_requests WHERE id = _deposit_id FOR UPDATE;
  IF deposit_row.id IS NULL THEN RAISE EXCEPTION 'Deposit request not found'; END IF;
  IF deposit_row.status = _target_status THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'status', deposit_row.status, 'amount', deposit_row.amount);
  END IF;
  IF deposit_row.status <> 'pending' THEN RAISE EXCEPTION 'Only pending deposits can be reviewed'; END IF;
  IF deposit_row.currency <> 'NGN' OR deposit_row.amount <= 0 THEN RAISE EXCEPTION 'Invalid deposit amount or currency'; END IF;
  IF _target_status = 'approved' AND deposit_row.note = 'Paystack checkout initiated' THEN
    RAISE EXCEPTION 'Verify Paystack deposits through the payment verification flow';
  END IF;

  IF _target_status = 'approved' THEN
    SELECT * INTO wallet_row FROM public.wallets
    WHERE user_id = deposit_row.user_id AND currency = 'NGN' FOR UPDATE;
    IF wallet_row.id IS NULL THEN RAISE EXCEPTION 'Wallet not found'; END IF;
    new_balance := wallet_row.balance + deposit_row.amount;
    UPDATE public.wallets SET balance = new_balance, updated_at = now() WHERE id = wallet_row.id;
    UPDATE public.deposit_requests SET status = 'approved', stage = 'paid', note = COALESCE(_note, note), updated_at = now()
    WHERE id = deposit_row.id;
    INSERT INTO public.transactions(user_id, type, category, asset, amount, status, stage, reference)
    VALUES (deposit_row.user_id, 'credit', 'deposit', 'NGN', deposit_row.amount, 'completed', 'paid', deposit_row.reference);
  ELSE
    UPDATE public.deposit_requests SET status = 'rejected', stage = 'rejected', note = COALESCE(_note, note), updated_at = now()
    WHERE id = deposit_row.id;
  END IF;

  INSERT INTO public.notifications(user_id, title, body, category)
  VALUES (deposit_row.user_id,
    CASE WHEN _target_status = 'approved' THEN 'Deposit approved' ELSE 'Deposit rejected' END,
    CASE WHEN _target_status = 'approved'
      THEN 'Your ₦' || deposit_row.amount::text || ' deposit has been approved and credited.'
      ELSE 'Your ₦' || deposit_row.amount::text || ' deposit was rejected.' || CASE WHEN _note IS NOT NULL THEN ' Note: ' || _note ELSE '' END END,
    'deposit');
  INSERT INTO public.audit_logs(admin_id, action, entity_type, entity_id, details)
  VALUES (_admin_id, 'deposit.' || _target_status, 'deposit_requests', deposit_row.id::text,
    jsonb_build_object('amount', deposit_row.amount, 'currency', deposit_row.currency, 'reference', deposit_row.reference, 'note', _note));

  RETURN jsonb_build_object('ok', true, 'duplicate', false, 'status', _target_status, 'amount', deposit_row.amount);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_review_deposit(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_deposit(uuid, uuid, text, text) TO service_role;

-- Protect account_status while preserving normal profile editing by users.
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (full_name, avatar_url, phone, updated_at) ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_mutate_role(
  _admin_id uuid,
  _target_user_id uuid,
  _role public.app_role,
  _grant boolean
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  super_admin_count integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('zealex-admin-role-mutation'));
  IF NOT public.has_any_role(_admin_id, ARRAY['super_admin']::public.app_role[]) THEN
    RAISE EXCEPTION 'Only a super admin can manage staff roles';
  END IF;
  IF _target_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users WHERE id = _target_user_id) THEN
    RAISE EXCEPTION 'Target user not found';
  END IF;
  IF _grant THEN
    INSERT INTO public.user_roles(user_id, role) VALUES (_target_user_id, _role)
    ON CONFLICT (user_id, role) DO NOTHING;
    RETURN jsonb_build_object('ok', true, 'duplicate', false, 'role', _role);
  END IF;

  IF _role = 'super_admin' THEN
    SELECT count(*) INTO super_admin_count FROM public.user_roles WHERE role = 'super_admin';
    IF super_admin_count <= 1 THEN RAISE EXCEPTION 'Cannot revoke the last super admin role'; END IF;
  END IF;
  DELETE FROM public.user_roles WHERE user_id = _target_user_id AND role = _role;
  RETURN jsonb_build_object('ok', true, 'duplicate', false, 'role', _role);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_mutate_role(uuid, uuid, public.app_role, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_mutate_role(uuid, uuid, public.app_role, boolean) TO service_role;

DROP POLICY IF EXISTS "KYC reviewers read submissions" ON public.kyc_submissions;
CREATE POLICY "KYC reviewers read submissions" ON public.kyc_submissions
  FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['admin','super_admin']::public.app_role[]));
DROP POLICY IF EXISTS "KYC reviewers update submissions" ON public.kyc_submissions;
CREATE POLICY "KYC reviewers update submissions" ON public.kyc_submissions
  FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['admin','super_admin']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['admin','super_admin']::public.app_role[]));

DROP POLICY IF EXISTS "KYC reviewers read identity documents" ON storage.objects;
CREATE POLICY "KYC reviewers read identity documents" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'kyc-documents'
    AND public.has_any_role(auth.uid(), ARRAY['admin','super_admin']::public.app_role[])
  );

REVOKE UPDATE ON public.kyc_submissions FROM authenticated;
REVOKE INSERT ON public.kyc_submissions FROM authenticated;
DROP POLICY IF EXISTS "Users update own pending KYC" ON public.kyc_submissions;
DROP POLICY IF EXISTS "Users insert own KYC" ON public.kyc_submissions;

CREATE OR REPLACE FUNCTION public.admin_review_kyc(
  _admin_id uuid,
  _submission_id uuid,
  _target_status text,
  _note text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  kyc_row public.kyc_submissions%ROWTYPE;
BEGIN
  IF NOT public.has_any_role(_admin_id, ARRAY['admin','super_admin']::public.app_role[]) THEN
    RAISE EXCEPTION 'Unauthorized KYC reviewer';
  END IF;
  IF _target_status NOT IN ('approved', 'rejected') THEN RAISE EXCEPTION 'Invalid KYC decision'; END IF;
  IF _target_status = 'rejected' AND (_note IS NULL OR btrim(_note) = '') THEN
    RAISE EXCEPTION 'A rejection note is required';
  END IF;
  IF _note IS NOT NULL AND length(_note) > 400 THEN RAISE EXCEPTION 'Reviewer note is too long'; END IF;

  SELECT * INTO kyc_row FROM public.kyc_submissions WHERE id = _submission_id FOR UPDATE;
  IF kyc_row.id IS NULL THEN RAISE EXCEPTION 'KYC submission not found'; END IF;
  IF kyc_row.status = _target_status THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'status', kyc_row.status);
  END IF;
  IF kyc_row.status <> 'pending' THEN RAISE EXCEPTION 'Only pending KYC submissions can be reviewed'; END IF;

  UPDATE public.kyc_submissions
  SET status = _target_status, review_notes = NULLIF(btrim(_note), ''), reviewed_at = now(), reviewed_by = _admin_id
  WHERE id = kyc_row.id;
  INSERT INTO public.notifications(user_id, title, body, category)
  VALUES (kyc_row.user_id,
    CASE WHEN _target_status = 'approved' THEN 'KYC approved' ELSE 'KYC needs attention' END,
    CASE WHEN _target_status = 'approved' THEN 'Your identity was verified. All limits unlocked.'
      ELSE 'Your KYC was rejected: ' || btrim(_note) END,
    'kyc');
  INSERT INTO public.audit_logs(admin_id, action, entity_type, entity_id, details)
  VALUES (_admin_id, 'kyc.' || _target_status, 'kyc_submissions', kyc_row.id::text,
    jsonb_build_object('user_id', kyc_row.user_id, 'note', _note));
  RETURN jsonb_build_object('ok', true, 'duplicate', false, 'status', _target_status);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_review_kyc(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_kyc(uuid, uuid, text, text) TO service_role;

ALTER TABLE public.withdrawal_requests
  ADD COLUMN IF NOT EXISTS wallet_debited_at timestamptz,
  ADD COLUMN IF NOT EXISTS wallet_refunded_at timestamptz;

-- Preserve the debit marker for active/settled legacy transfer requests.
UPDATE public.withdrawal_requests
SET wallet_debited_at = COALESCE(updated_at, created_at)
WHERE wallet_debited_at IS NULL
  AND (
    status IN ('approved', 'paid')
    OR stage IN ('transfer_initiating', 'transfer_pending_review')
    OR (transfer_reference IS NOT NULL AND stage IN ('approved', 'paid'))
  );

CREATE OR REPLACE FUNCTION public.debit_withdrawal_wallet(
  _admin_id uuid,
  _withdrawal_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  withdrawal_row public.withdrawal_requests%ROWTYPE;
  wallet_row public.wallets%ROWTYPE;
  existing_debit_status text;
BEGIN
  IF NOT public.has_any_role(_admin_id, ARRAY['admin','super_admin','finance']::public.app_role[]) THEN
    RAISE EXCEPTION 'Unauthorized administrator';
  END IF;
  SELECT * INTO withdrawal_row FROM public.withdrawal_requests WHERE id = _withdrawal_id FOR UPDATE;
  IF withdrawal_row.id IS NULL THEN RAISE EXCEPTION 'Withdrawal request not found'; END IF;
  IF withdrawal_row.wallet_debited_at IS NOT NULL AND withdrawal_row.wallet_refunded_at IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true);
  END IF;
  IF withdrawal_row.status <> 'pending' OR withdrawal_row.stage <> 'transfer_initiating' THEN
    RAISE EXCEPTION 'Withdrawal is not reserved for transfer';
  END IF;
  SELECT status INTO existing_debit_status FROM public.transactions
  WHERE reference = withdrawal_row.reference AND category = 'withdrawal' FOR UPDATE;
  IF existing_debit_status IS NOT NULL AND existing_debit_status <> 'refunded' THEN
    RAISE EXCEPTION 'Withdrawal debit ledger already exists; reconcile before retrying';
  END IF;
  SELECT * INTO wallet_row FROM public.wallets
  WHERE user_id = withdrawal_row.user_id AND currency = 'NGN' FOR UPDATE;
  IF wallet_row.id IS NULL THEN RAISE EXCEPTION 'Wallet not found'; END IF;
  IF wallet_row.balance < withdrawal_row.amount THEN RAISE EXCEPTION 'Insufficient wallet balance'; END IF;

  UPDATE public.wallets SET balance = balance - withdrawal_row.amount, updated_at = now() WHERE id = wallet_row.id;
  UPDATE public.withdrawal_requests SET wallet_debited_at = now(), wallet_refunded_at = NULL WHERE id = withdrawal_row.id;
  IF existing_debit_status = 'refunded' THEN
    UPDATE public.transactions SET status = 'completed', stage = 'approved', amount = withdrawal_row.amount
    WHERE reference = withdrawal_row.reference AND category = 'withdrawal';
  ELSE
    INSERT INTO public.transactions(user_id, type, category, asset, amount, status, stage, reference)
    VALUES (withdrawal_row.user_id, 'debit', 'withdrawal', 'NGN', withdrawal_row.amount, 'completed', 'approved', withdrawal_row.reference);
  END IF;
  RETURN jsonb_build_object('ok', true, 'duplicate', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_paystack_withdrawal(
  _admin_id uuid,
  _withdrawal_id uuid,
  _expected_reference text,
  _outcome text,
  _transfer_code text DEFAULT NULL,
  _message text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  withdrawal_row public.withdrawal_requests%ROWTYPE;
  wallet_row public.wallets%ROWTYPE;
BEGIN
  IF NOT public.has_any_role(_admin_id, ARRAY['admin','super_admin','finance']::public.app_role[]) THEN
    RAISE EXCEPTION 'Unauthorized administrator';
  END IF;
  IF _outcome NOT IN ('success', 'failed') THEN RAISE EXCEPTION 'Invalid transfer outcome'; END IF;
  SELECT * INTO withdrawal_row FROM public.withdrawal_requests WHERE id = _withdrawal_id FOR UPDATE;
  IF withdrawal_row.id IS NULL THEN RAISE EXCEPTION 'Withdrawal request not found'; END IF;
  IF _expected_reference IS NULL OR (
    withdrawal_row.transfer_reference IS DISTINCT FROM _expected_reference
    AND withdrawal_row.transfer_code IS DISTINCT FROM _expected_reference
  ) THEN
    RAISE EXCEPTION 'Transfer reference changed; reload and verify the current attempt';
  END IF;

  IF _outcome = 'success' THEN
    IF withdrawal_row.status = 'paid' THEN
      RETURN jsonb_build_object('ok', true, 'duplicate', true, 'status', 'paid');
    END IF;
    IF withdrawal_row.wallet_debited_at IS NULL OR withdrawal_row.wallet_refunded_at IS NOT NULL THEN
      RAISE EXCEPTION 'Withdrawal debit state is inconsistent';
    END IF;
    UPDATE public.withdrawal_requests
    SET status = 'paid', stage = 'paid', transfer_code = COALESCE(_transfer_code, transfer_code)
    WHERE id = withdrawal_row.id;
    UPDATE public.transactions SET stage = 'paid'
    WHERE reference = withdrawal_row.reference AND category = 'withdrawal';
    INSERT INTO public.notifications(user_id, title, body, category)
    VALUES (withdrawal_row.user_id, 'Withdrawal paid',
      'Your ₦' || withdrawal_row.amount::text || ' withdrawal has been delivered.', 'withdrawal');
    INSERT INTO public.audit_logs(admin_id, action, entity_type, entity_id, details)
    VALUES (_admin_id, 'withdrawal.transfer_confirmed', 'withdrawal_requests', withdrawal_row.id::text,
      jsonb_build_object('reference', withdrawal_row.reference, 'transfer_code', _transfer_code));
    RETURN jsonb_build_object('ok', true, 'duplicate', false, 'status', 'paid');
  END IF;

  IF withdrawal_row.wallet_refunded_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'status', 'pending');
  END IF;
  IF withdrawal_row.wallet_debited_at IS NULL OR withdrawal_row.status NOT IN ('pending', 'approved') THEN
    RAISE EXCEPTION 'Withdrawal is not eligible for transfer refund';
  END IF;
  SELECT * INTO wallet_row FROM public.wallets
  WHERE user_id = withdrawal_row.user_id AND currency = 'NGN' FOR UPDATE;
  IF wallet_row.id IS NULL THEN RAISE EXCEPTION 'Wallet not found'; END IF;

  UPDATE public.wallets SET balance = balance + withdrawal_row.amount, updated_at = now() WHERE id = wallet_row.id;
  UPDATE public.withdrawal_requests
  SET status = 'pending', stage = 'under_review', wallet_refunded_at = now(), transfer_code = NULL
  WHERE id = withdrawal_row.id;
  UPDATE public.transactions SET status = 'refunded', stage = 'refunded'
  WHERE reference = withdrawal_row.reference AND category = 'withdrawal';
  INSERT INTO public.notifications(user_id, title, body, category)
  VALUES (withdrawal_row.user_id, 'Withdrawal transfer failed',
    'The transfer of ₦' || withdrawal_row.amount::text || ' did not go through. Your wallet has been refunded and the request is back in review.' ||
      CASE WHEN _message IS NOT NULL AND _message <> '' THEN ' ' || _message ELSE '' END, 'withdrawal');
  INSERT INTO public.audit_logs(admin_id, action, entity_type, entity_id, details)
  VALUES (_admin_id, 'withdrawal.transfer_failed', 'withdrawal_requests', withdrawal_row.id::text,
    jsonb_build_object('reference', withdrawal_row.reference, 'message', _message, 'wallet_refunded', true));
  RETURN jsonb_build_object('ok', true, 'duplicate', false, 'status', 'pending');
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_manual_withdrawal_paid(
  _admin_id uuid,
  _withdrawal_id uuid,
  _note text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  withdrawal_row public.withdrawal_requests%ROWTYPE;
  wallet_row public.wallets%ROWTYPE;
BEGIN
  IF NOT public.has_any_role(_admin_id, ARRAY['admin','super_admin','finance']::public.app_role[]) THEN
    RAISE EXCEPTION 'Unauthorized administrator';
  END IF;
  SELECT * INTO withdrawal_row FROM public.withdrawal_requests WHERE id = _withdrawal_id FOR UPDATE;
  IF withdrawal_row.id IS NULL THEN RAISE EXCEPTION 'Withdrawal request not found'; END IF;
  IF withdrawal_row.status = 'paid' THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'status', 'paid');
  END IF;
  IF withdrawal_row.status <> 'pending' OR withdrawal_row.transfer_reference IS NOT NULL OR withdrawal_row.transfer_code IS NOT NULL
    OR withdrawal_row.stage IN ('transfer_initiating', 'transfer_pending_review') THEN
    RAISE EXCEPTION 'Only an unclaimed pending request can be finalized as a manual payout';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.transactions
    WHERE reference = withdrawal_row.reference AND category = 'withdrawal'
  ) THEN
    RAISE EXCEPTION 'Withdrawal debit ledger already exists; reconcile before manual payout';
  END IF;
  SELECT * INTO wallet_row FROM public.wallets
  WHERE user_id = withdrawal_row.user_id AND currency = 'NGN' FOR UPDATE;
  IF wallet_row.id IS NULL THEN RAISE EXCEPTION 'Wallet not found'; END IF;
  IF wallet_row.balance < withdrawal_row.amount THEN RAISE EXCEPTION 'Insufficient wallet balance'; END IF;
  UPDATE public.wallets SET balance = balance - withdrawal_row.amount, updated_at = now() WHERE id = wallet_row.id;
  INSERT INTO public.transactions(user_id, type, category, asset, amount, status, stage, reference)
  VALUES (withdrawal_row.user_id, 'debit', 'withdrawal', 'NGN', withdrawal_row.amount, 'completed', 'paid', withdrawal_row.reference)
  ON CONFLICT (reference) WHERE category = 'withdrawal' DO NOTHING;
  UPDATE public.withdrawal_requests
  SET status = 'paid', stage = 'paid', wallet_debited_at = now(), wallet_refunded_at = NULL,
      note = COALESCE(_note, note), updated_at = now()
  WHERE id = withdrawal_row.id;
  INSERT INTO public.notifications(user_id, title, body, category)
  VALUES (withdrawal_row.user_id, 'Withdrawal paid',
    'Your withdrawal has been marked paid by the finance team.', 'withdrawal');
  INSERT INTO public.audit_logs(admin_id, action, entity_type, entity_id, details)
  VALUES (_admin_id, 'withdrawal.paid', 'withdrawal_requests', withdrawal_row.id::text,
    jsonb_build_object('reference', withdrawal_row.reference, 'amount', withdrawal_row.amount, 'note', _note, 'manual', true));
  RETURN jsonb_build_object('ok', true, 'duplicate', false, 'status', 'paid');
END;
$$;

REVOKE EXECUTE ON FUNCTION public.debit_withdrawal_wallet(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.finalize_paystack_withdrawal(uuid, uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.mark_manual_withdrawal_paid(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.debit_withdrawal_wallet(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_paystack_withdrawal(uuid, uuid, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_manual_withdrawal_paid(uuid, uuid, text) TO service_role;

GRANT INSERT, UPDATE, DELETE ON public.announcements TO authenticated;
DROP POLICY IF EXISTS "Admins manage announcements" ON public.announcements;
DROP POLICY IF EXISTS "Announcement managers manage announcements" ON public.announcements;
CREATE POLICY "Announcement managers manage announcements" ON public.announcements
  FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['admin','super_admin','support','moderator']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['admin','super_admin','support','moderator']::public.app_role[]));

CREATE OR REPLACE FUNCTION public.admin_adjust_referral_earnings(
  _admin_id uuid,
  _referrer_id uuid,
  _delta numeric,
  _reason text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  referral_row public.referrals%ROWTYPE;
  next_earnings numeric;
BEGIN
  IF NOT public.has_any_role(_admin_id, ARRAY['admin','super_admin','finance']::public.app_role[]) THEN
    RAISE EXCEPTION 'Unauthorized administrator';
  END IF;
  IF _delta IS NULL OR _delta = 0 OR round(_delta, 2) <> _delta THEN
    RAISE EXCEPTION 'Adjustment must be non-zero and have at most two decimal places';
  END IF;
  IF _reason IS NULL OR btrim(_reason) = '' OR length(btrim(_reason)) > 400 THEN
    RAISE EXCEPTION 'A reason of 1 to 400 characters is required';
  END IF;
  SELECT * INTO referral_row FROM public.referrals
  WHERE referrer_id = _referrer_id
  ORDER BY created_at DESC
  LIMIT 1 FOR UPDATE;
  IF referral_row.id IS NULL THEN RAISE EXCEPTION 'Referrer has no referral record'; END IF;
  next_earnings := referral_row.earnings + _delta;
  IF next_earnings < 0 THEN RAISE EXCEPTION 'Earnings cannot go negative'; END IF;
  UPDATE public.referrals SET earnings = next_earnings WHERE id = referral_row.id;
  INSERT INTO public.audit_logs(admin_id, action, entity_type, entity_id, details)
  VALUES (_admin_id, 'referral.adjust', 'referrals', referral_row.id::text,
    jsonb_build_object('referrer_id', _referrer_id, 'delta', _delta, 'reason', btrim(_reason), 'earnings_after', next_earnings));
  RETURN jsonb_build_object('ok', true, 'earnings', next_earnings, 'referral_id', referral_row.id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_adjust_referral_earnings(uuid, uuid, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_referral_earnings(uuid, uuid, numeric, text) TO service_role;
