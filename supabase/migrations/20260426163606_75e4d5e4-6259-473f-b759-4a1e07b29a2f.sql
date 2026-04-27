-- Atomic match settlement: transfer stake from loser to winner, take 5% fee, update wins/losses.
-- Idempotent: skips if a wallet_transaction with kind='win' and matching match_id already exists.
CREATE OR REPLACE FUNCTION public.settle_match(
  p_match_id uuid,
  p_winner uuid,
  p_loser uuid,
  p_stake numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_fee numeric;
  v_payout numeric;
  v_winner_balance numeric;
  v_loser_balance numeric;
  v_already boolean;
BEGIN
  IF v_caller IS NULL THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF v_caller <> p_winner AND v_caller <> p_loser THEN
    RAISE EXCEPTION 'caller_not_in_match';
  END IF;
  IF p_stake IS NULL OR p_stake < 0 THEN
    RAISE EXCEPTION 'invalid_stake';
  END IF;

  -- Idempotency guard
  SELECT EXISTS (
    SELECT 1 FROM public.wallet_transactions
    WHERE match_id = p_match_id AND kind = 'win'
  ) INTO v_already;
  IF v_already THEN
    RETURN jsonb_build_object('already_settled', true);
  END IF;

  v_fee := floor(p_stake * 0.05);
  v_payout := (p_stake * 2) - v_fee;  -- winner gets both stakes minus fee

  -- Deduct stake from loser
  UPDATE public.profiles
     SET wallet_usd = greatest(0, wallet_usd - p_stake),
         losses = losses + 1,
         updated_at = now()
   WHERE id = p_loser
  RETURNING wallet_usd INTO v_loser_balance;

  INSERT INTO public.wallet_transactions (user_id, kind, amount_usd, balance_after, match_id, meta)
  VALUES (p_loser, 'stake', -p_stake, v_loser_balance, p_match_id,
          jsonb_build_object('result', 'loss', 'fee_pct', 5));

  -- Credit winner with payout
  UPDATE public.profiles
     SET wallet_usd = wallet_usd + v_payout,
         wins = wins + 1,
         updated_at = now()
   WHERE id = p_winner
  RETURNING wallet_usd INTO v_winner_balance;

  INSERT INTO public.wallet_transactions (user_id, kind, amount_usd, balance_after, match_id, meta)
  VALUES (p_winner, 'win', v_payout, v_winner_balance, p_match_id,
          jsonb_build_object('stake', p_stake, 'fee', v_fee, 'fee_pct', 5));

  RETURN jsonb_build_object(
    'payout', v_payout,
    'fee', v_fee,
    'winner_balance', v_winner_balance,
    'loser_balance', v_loser_balance
  );
END;
$$;

-- Disconnect win: caller wins because opponent has been offline > 60s.
-- Verifies opponent's online_presence.last_seen before settling.
CREATE OR REPLACE FUNCTION public.forfeit_match(
  p_match_id uuid,
  p_opponent uuid,
  p_stake numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_last_seen timestamptz;
BEGIN
  IF v_caller IS NULL THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF v_caller = p_opponent THEN RAISE EXCEPTION 'cannot_forfeit_self'; END IF;

  SELECT last_seen INTO v_last_seen
    FROM public.online_presence WHERE user_id = p_opponent;

  -- Require opponent to be offline > 60s (or never seen)
  IF v_last_seen IS NOT NULL AND v_last_seen > now() - interval '60 seconds' THEN
    RAISE EXCEPTION 'opponent_still_online';
  END IF;

  RETURN public.settle_match(p_match_id, v_caller, p_opponent, p_stake);
END;
$$;

GRANT EXECUTE ON FUNCTION public.settle_match(uuid, uuid, uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.forfeit_match(uuid, uuid, numeric) TO authenticated;