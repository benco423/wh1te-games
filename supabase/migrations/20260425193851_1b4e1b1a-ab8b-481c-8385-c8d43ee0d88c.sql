CREATE OR REPLACE FUNCTION public.request_withdraw(p_amount numeric)
 RETURNS wallet_orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_ign text;
  v_balance numeric;
  v_token text;
  v_order public.wallet_orders;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'invalid_amount'; END IF;
  SELECT minecraft_ign, wallet_usd INTO v_ign, v_balance FROM public.profiles WHERE id = v_user FOR UPDATE;
  IF v_ign IS NULL OR v_ign = '' THEN RAISE EXCEPTION 'no_minecraft_ign'; END IF;
  IF v_balance < p_amount THEN RAISE EXCEPTION 'insufficient_balance'; END IF;

  -- deduct immediately
  UPDATE public.profiles SET wallet_usd = wallet_usd - p_amount, updated_at = now() WHERE id = v_user;
  INSERT INTO public.wallet_transactions (user_id, kind, amount_usd, balance_after, meta)
  VALUES (v_user, 'withdraw', p_amount, v_balance - p_amount, jsonb_build_object('status','requested'));

  -- Use gen_random_uuid (always available) instead of gen_random_bytes (needs pgcrypto in public schema)
  v_token := replace(gen_random_uuid()::text, '-', '');
  v_token := substr(v_token, 1, 12);

  INSERT INTO public.wallet_orders (user_id, kind, amount_usd, short_token, bot_command, expires_at, status)
  VALUES (v_user, 'withdraw', p_amount, v_token, '/pay ' || v_ign || ' ' || p_amount::text, now() + interval '30 minutes', 'pending')
  RETURNING * INTO v_order;

  RETURN v_order;
END $function$;