-- 1. Add wins/losses columns to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS wins integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS losses integer NOT NULL DEFAULT 0;

-- 2. Refund m0ntrex 5000 coins for the failed deposit
DO $$
DECLARE
  v_user_id uuid;
  v_new_balance numeric;
BEGIN
  SELECT id INTO v_user_id
  FROM public.profiles
  WHERE lower(minecraft_ign) = 'm0ntrex' OR lower(username) = 'm0ntrex'
  LIMIT 1;

  IF v_user_id IS NOT NULL THEN
    UPDATE public.profiles
       SET wallet_usd = wallet_usd + 5000, updated_at = now()
     WHERE id = v_user_id
    RETURNING wallet_usd INTO v_new_balance;

    INSERT INTO public.wallet_transactions (user_id, kind, amount_usd, balance_after, meta)
    VALUES (
      v_user_id,
      'adjustment',
      5000,
      v_new_balance,
      jsonb_build_object('reason', 'manual_refund_failed_deposit', 'admin_note', 'Refund for missing deposit credit')
    );
  END IF;
END $$;

-- 3. Cancel pending withdraw orders and refund the coins
DO $$
DECLARE
  r RECORD;
  v_balance numeric;
BEGIN
  FOR r IN
    SELECT id, user_id, amount_usd
      FROM public.wallet_orders
     WHERE kind = 'withdraw' AND status = 'pending'
  LOOP
    UPDATE public.wallet_orders
       SET status = 'cancelled', completed_at = now()
     WHERE id = r.id;

    UPDATE public.profiles
       SET wallet_usd = wallet_usd + r.amount_usd, updated_at = now()
     WHERE id = r.user_id
    RETURNING wallet_usd INTO v_balance;

    INSERT INTO public.wallet_transactions (user_id, kind, amount_usd, balance_after, meta)
    VALUES (
      r.user_id,
      'adjustment',
      r.amount_usd,
      v_balance,
      jsonb_build_object('refund', true, 'order_id', r.id, 'reason', 'auto_cancel_pending_withdraw_etappe1')
    );
  END LOOP;
END $$;