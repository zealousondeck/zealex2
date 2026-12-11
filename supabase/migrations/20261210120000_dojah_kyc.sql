ALTER TABLE public.kyc_submissions
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS provider_reference text,
  ADD COLUMN IF NOT EXISTS provider_status text,
  ADD COLUMN IF NOT EXISTS provider_result jsonb,
  ADD COLUMN IF NOT EXISTS provider_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 0;

ALTER TABLE public.kyc_submissions
  ALTER COLUMN full_name DROP NOT NULL,
  ALTER COLUMN date_of_birth DROP NOT NULL,
  ALTER COLUMN address DROP NOT NULL,
  ALTER COLUMN id_type DROP NOT NULL,
  ALTER COLUMN id_number DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS kyc_submissions_provider_reference_key
  ON public.kyc_submissions (provider_reference)
  WHERE provider_reference IS NOT NULL;

REVOKE INSERT, UPDATE ON public.kyc_submissions FROM PUBLIC, anon, authenticated;
REVOKE INSERT (provider, provider_reference, provider_status, provider_result, provider_verified_at, attempt_count),
  UPDATE (provider, provider_reference, provider_status, provider_result, provider_verified_at, attempt_count)
  ON public.kyc_submissions FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.dojah_kyc_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  submission_id uuid NOT NULL REFERENCES public.kyc_submissions(id) ON DELETE CASCADE,
  provider_reference text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.dojah_kyc_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dojah_kyc_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.dojah_kyc_attempts TO service_role;

CREATE OR REPLACE FUNCTION public.start_dojah_kyc(_user_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  submission_id uuid;
  reference_id text;
  recent_attempts integer;
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Missing authenticated user';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(_user_id::text));

  SELECT count(*)::integer INTO recent_attempts
  FROM public.dojah_kyc_attempts
  WHERE user_id = _user_id
    AND created_at >= now() - interval '24 hours';

  IF recent_attempts >= 3 THEN
    RAISE EXCEPTION 'Dojah verification attempt limit reached';
  END IF;

  SELECT id INTO submission_id
  FROM public.kyc_submissions
  WHERE user_id = _user_id AND status = 'pending'
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  reference_id := 'zealex-' || gen_random_uuid()::text;

  IF submission_id IS NULL THEN
    INSERT INTO public.kyc_submissions (
      user_id, status, provider, provider_reference, provider_status, attempt_count
    )
    VALUES (_user_id, 'pending', 'dojah', reference_id, 'Pending', 1)
    RETURNING id INTO submission_id;
  ELSE
    UPDATE public.kyc_submissions
    SET provider = 'dojah',
        provider_reference = reference_id,
        provider_status = 'Pending',
        attempt_count = attempt_count + 1
    WHERE id = submission_id;
  END IF;

  INSERT INTO public.dojah_kyc_attempts (user_id, submission_id, provider_reference)
  VALUES (_user_id, submission_id, reference_id);

  RETURN reference_id;
END;
$$;

REVOKE ALL ON FUNCTION public.start_dojah_kyc(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_dojah_kyc(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.record_dojah_kyc_result(
  _provider_reference text,
  _provider_status text,
  _provider_result jsonb,
  _approve boolean,
  _verified_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_count integer;
BEGIN
  UPDATE public.kyc_submissions
  SET provider_status = _provider_status,
      provider_result = _provider_result,
      provider_verified_at = COALESCE(_verified_at, provider_verified_at),
      status = CASE
        WHEN status IN ('approved', 'rejected') THEN status
        WHEN _approve THEN 'approved'
        ELSE 'pending'
      END
  WHERE provider_reference = _provider_reference
    AND provider = 'dojah';

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.record_dojah_kyc_result(text, text, jsonb, boolean, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_dojah_kyc_result(text, text, jsonb, boolean, timestamptz)
  TO service_role;
