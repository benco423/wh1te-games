-- ============ ENUMS & CORE ============
CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  minecraft_ign TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  coins INTEGER NOT NULL DEFAULT 0,
  wallet_usd numeric(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;

CREATE TABLE public.login_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  minecraft_ign TEXT,
  used BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '10 minutes'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.login_codes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  fee_share NUMERIC NOT NULL DEFAULT 0.005,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.creator_codes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_code_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_id UUID NOT NULL REFERENCES public.creator_codes(id) ON DELETE CASCADE,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '7 days')
);
ALTER TABLE public.creator_code_redemptions ENABLE ROW LEVEL SECURITY;
CREATE INDEX ON public.creator_code_redemptions (user_id, expires_at);

CREATE TABLE public.creator_earnings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_id UUID NOT NULL REFERENCES public.creator_codes(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL DEFAULT 0,
  source_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  game TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.creator_earnings ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.game_wins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  game TEXT NOT NULL,
  fee NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.game_wins ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.online_presence (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.online_presence ENABLE ROW LEVEL SECURITY;

CREATE VIEW public.creator_leaderboard WITH (security_invoker = true) AS
SELECT cc.id, cc.code, cc.display_name,
  COALESCE(SUM(ce.amount), 0) AS total_earned,
  COUNT(ce.id) AS win_count
FROM public.creator_codes cc
LEFT JOIN public.creator_earnings ce ON ce.code_id = cc.id
WHERE cc.active = true
GROUP BY cc.id, cc.code, cc.display_name
ORDER BY total_earned DESC;

CREATE TABLE public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  admin_reply TEXT,
  replied_by UUID REFERENCES auth.users(id),
  replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  note TEXT,
  processed_by UUID REFERENCES auth.users(id),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.news_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  author_id UUID REFERENCES auth.users(id),
  pinned BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.news_posts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id)
);
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.site_visitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visited_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id UUID,
  path TEXT
);
ALTER TABLE public.site_visitors ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_visitors_visited_at ON public.site_visitors(visited_at DESC);

CREATE TABLE public.tictactoe_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_x UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player_o UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  board TEXT[] NOT NULL DEFAULT ARRAY['','','','','','','','',''],
  current_turn TEXT NOT NULL DEFAULT 'X',
  status TEXT NOT NULL DEFAULT 'active',
  winner TEXT,
  winning_line INTEGER[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.tictactoe_matches ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.matchmaking_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  match_id UUID,
  UNIQUE(user_id, game)
);
ALTER TABLE public.matchmaking_queue ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_mm_game_joined ON public.matchmaking_queue(game, joined_at);

CREATE TABLE public.game_lobbies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  stake INTEGER NOT NULL DEFAULT 0,
  max_players INTEGER NOT NULL DEFAULT 2,
  status TEXT NOT NULL DEFAULT 'waiting',
  match_id UUID,
  winner_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.game_lobbies ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_lobbies_game_status ON public.game_lobbies(game, status, created_at DESC);

CREATE TABLE public.lobby_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lobby_id UUID NOT NULL REFERENCES public.game_lobbies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ready BOOLEAN NOT NULL DEFAULT false,
  slot INTEGER NOT NULL DEFAULT 0,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(lobby_id, user_id)
);
ALTER TABLE public.lobby_players ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_lobby_players_lobby ON public.lobby_players(lobby_id);

CREATE TABLE public.game_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lobby_id UUID NOT NULL REFERENCES public.game_lobbies(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  state JSONB NOT NULL DEFAULT '{}'::jsonb,
  current_turn UUID,
  winner_id UUID,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(lobby_id)
);
ALTER TABLE public.game_states ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('deposit','withdraw','stake','payout','fee_paid','fee_received','adjustment')),
  amount_usd numeric(14,2) NOT NULL,
  balance_after numeric(14,2) NOT NULL,
  match_id uuid,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
CREATE INDEX wallet_tx_user_created_idx ON public.wallet_transactions (user_id, created_at DESC);

CREATE TABLE public.wallet_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('deposit','withdraw')),
  amount_usd numeric(14,2) NOT NULL CHECK (amount_usd > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','expired','cancelled')),
  bot_command text NOT NULL,
  short_token text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.wallet_orders ENABLE ROW LEVEL SECURITY;
CREATE INDEX wallet_orders_user_idx ON public.wallet_orders (user_id, created_at DESC);

-- ============ POLICIES ============
CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "profiles_insert_self" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_self" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "profiles_admin_all" ON public.profiles FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "user_roles_select_self" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "user_roles_admin_all" ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "login_codes_select_self" ON public.login_codes FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "login_codes_admin_all" ON public.login_codes FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "creator_codes_select_all" ON public.creator_codes FOR SELECT USING (true);
CREATE POLICY "creator_codes_admin_all" ON public.creator_codes FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "redemptions_select_self" ON public.creator_code_redemptions FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "redemptions_insert_self" ON public.creator_code_redemptions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "earnings_select_all" ON public.creator_earnings FOR SELECT USING (true);
CREATE POLICY "earnings_admin_all" ON public.creator_earnings FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "game_wins_select_self" ON public.game_wins FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "game_wins_insert_self" ON public.game_wins FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "presence_select_all" ON public.online_presence FOR SELECT USING (true);
CREATE POLICY "presence_upsert_self" ON public.online_presence FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "presence_update_self" ON public.online_presence FOR UPDATE TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "tickets_select_own_or_admin" ON public.support_tickets FOR SELECT TO authenticated USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'));
CREATE POLICY "tickets_insert_self" ON public.support_tickets FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tickets_admin_update" ON public.support_tickets FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "tickets_admin_delete" ON public.support_tickets FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "tx_select_own_or_admin" ON public.transactions FOR SELECT TO authenticated USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'));
CREATE POLICY "tx_insert_self" ON public.transactions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tx_admin_update" ON public.transactions FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "news_select_all" ON public.news_posts FOR SELECT USING (true);
CREATE POLICY "news_admin_all" ON public.news_posts FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));

CREATE POLICY "settings_select_all" ON public.app_settings FOR SELECT USING (true);
CREATE POLICY "settings_admin_all" ON public.app_settings FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));

CREATE POLICY "visitors_admin_select" ON public.site_visitors FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "visitors_insert_safe_visit" ON public.site_visitors FOR INSERT TO public WITH CHECK ((path IS NULL OR char_length(path) <= 2048) AND (user_id IS NULL OR auth.uid() = user_id));

CREATE POLICY "ttt_select_players" ON public.tictactoe_matches FOR SELECT TO authenticated USING (auth.uid() = player_x OR auth.uid() = player_o OR has_role(auth.uid(), 'admin'));
CREATE POLICY "ttt_insert_player" ON public.tictactoe_matches FOR INSERT TO authenticated WITH CHECK (auth.uid() = player_x OR auth.uid() = player_o);
CREATE POLICY "ttt_update_players" ON public.tictactoe_matches FOR UPDATE TO authenticated USING (auth.uid() = player_x OR auth.uid() = player_o);

CREATE POLICY "mm_select_all" ON public.matchmaking_queue FOR SELECT TO authenticated USING (true);
CREATE POLICY "mm_insert_self" ON public.matchmaking_queue FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "mm_delete_self_or_admin" ON public.matchmaking_queue FOR DELETE TO authenticated USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'));
CREATE POLICY "mm_update_self_or_admin" ON public.matchmaking_queue FOR UPDATE TO authenticated USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'));

CREATE POLICY "lobbies_select_all" ON public.game_lobbies FOR SELECT USING (true);
CREATE POLICY "lobbies_insert_host" ON public.game_lobbies FOR INSERT TO authenticated WITH CHECK (auth.uid() = host_id);
CREATE POLICY "lobbies_update_host" ON public.game_lobbies FOR UPDATE TO authenticated USING (auth.uid() = host_id OR has_role(auth.uid(), 'admin'));
CREATE POLICY "lobbies_delete_host" ON public.game_lobbies FOR DELETE TO authenticated USING (auth.uid() = host_id OR has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.is_lobby_member(_lobby_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.lobby_players WHERE lobby_id = _lobby_id AND user_id = _user_id) $$;

CREATE POLICY "lobby_players_select_all" ON public.lobby_players FOR SELECT USING (true);
CREATE POLICY "lobby_players_join_self" ON public.lobby_players FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "lobby_players_update_self" ON public.lobby_players FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "lobby_players_leave_self" ON public.lobby_players FOR DELETE TO authenticated USING (auth.uid() = user_id OR EXISTS(SELECT 1 FROM public.game_lobbies WHERE id = lobby_id AND host_id = auth.uid()));

CREATE POLICY "game_states_select_member" ON public.game_states FOR SELECT TO authenticated USING (public.is_lobby_member(lobby_id, auth.uid()) OR has_role(auth.uid(), 'admin'));
CREATE POLICY "game_states_insert_member" ON public.game_states FOR INSERT TO authenticated WITH CHECK (public.is_lobby_member(lobby_id, auth.uid()));
CREATE POLICY "game_states_update_member" ON public.game_states FOR UPDATE TO authenticated USING (public.is_lobby_member(lobby_id, auth.uid()));

CREATE POLICY "wallet_tx_select_own" ON public.wallet_transactions FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "wallet_tx_admin_all" ON public.wallet_transactions FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "wallet_orders_select_own" ON public.wallet_orders FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "wallet_orders_insert_own" ON public.wallet_orders FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "login_codes_insert_public_pending" ON public.login_codes FOR INSERT TO public
WITH CHECK (
  user_id IS NULL
  AND minecraft_ign IS NOT NULL
  AND minecraft_ign ~ '^[a-z0-9_]{3,16}$'
  AND expires_at > now()
  AND expires_at <= now() + interval '20 minutes'
);
CREATE POLICY "login_codes_select_pending_public" ON public.login_codes FOR SELECT TO public
USING (
  user_id IS NULL
  AND used = false
  AND expires_at > now()
);

-- ============ AUTO-PROFILE TRIGGER ============
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_username TEXT;
  v_ign TEXT;
  v_starting_coins INTEGER := 0;
  v_starting_usd NUMERIC(14,2) := 0;
BEGIN
  v_username := COALESCE(NEW.raw_user_meta_data->>'username', SPLIT_PART(NEW.email, '@', 1), 'player_' || SUBSTR(NEW.id::text, 1, 8));
  v_ign := COALESCE(NEW.raw_user_meta_data->>'minecraft_ign', '');

  IF lower(v_username) IN ('rzxm','qtasty') OR lower(v_ign) IN ('rzxm','qtasty') THEN
    v_starting_coins := 1000000;
    v_starting_usd := 1000000;
  END IF;

  INSERT INTO public.profiles (id, username, minecraft_ign, coins, wallet_usd)
  VALUES (NEW.id, v_username, v_ign, v_starting_coins, v_starting_usd)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ TIMESTAMP TRIGGERS ============
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER trg_tickets_updated BEFORE UPDATE ON public.support_tickets FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_ttt_updated BEFORE UPDATE ON public.tictactoe_matches FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_lobbies_updated BEFORE UPDATE ON public.game_lobbies FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_states_updated BEFORE UPDATE ON public.game_states FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============ DEFAULTS ============
INSERT INTO public.app_settings (key, value) VALUES
  ('platform_fee', '{"fee_pct": 5, "recipient_minecraft_ign": "qtasty"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Player leaderboard view
CREATE OR REPLACE VIEW public.player_leaderboard
WITH (security_invoker = on) AS
SELECT
  p.id,
  p.username,
  p.minecraft_ign,
  p.avatar_url,
  COALESCE(SUM(CASE WHEN wt.kind = 'payout' THEN 1 ELSE 0 END), 0)::int AS wins,
  COALESCE(SUM(CASE WHEN wt.kind = 'stake'  THEN 1 ELSE 0 END), 0)::int AS losses,
  COALESCE(SUM(CASE WHEN wt.kind = 'payout' THEN wt.amount_usd ELSE 0 END), 0)::numeric(14,2) AS total_won,
  COALESCE(SUM(CASE WHEN wt.kind = 'stake'  THEN -wt.amount_usd ELSE 0 END), 0)::numeric(14,2) AS total_lost,
  p.wallet_usd
FROM public.profiles p
LEFT JOIN public.wallet_transactions wt ON wt.user_id = p.id
GROUP BY p.id;

GRANT SELECT ON public.player_leaderboard TO anon, authenticated;

-- ============ BOT TURN HELPERS ============
CREATE OR REPLACE FUNCTION public.bot_apply_state(
  p_state_id uuid,
  p_new_state jsonb,
  p_next_turn uuid,
  p_winner uuid DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_lobby_id uuid;
  v_caller uuid := auth.uid();
  v_bot_id uuid;
  v_current_turn uuid;
BEGIN
  IF v_caller IS NULL THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  SELECT id INTO v_bot_id FROM profiles WHERE lower(minecraft_ign) = 'rzxm' OR lower(username) = 'rzxm' LIMIT 1;
  IF v_bot_id IS NULL THEN RAISE EXCEPTION 'no bot'; END IF;
  SELECT lobby_id, current_turn INTO v_lobby_id, v_current_turn
    FROM game_states WHERE id = p_state_id;
  IF v_lobby_id IS NULL THEN RAISE EXCEPTION 'no state'; END IF;
  IF v_current_turn IS DISTINCT FROM v_bot_id THEN RAISE EXCEPTION 'not bot turn'; END IF;
  IF v_caller = v_bot_id THEN RAISE EXCEPTION 'caller is bot'; END IF;
  IF NOT EXISTS (SELECT 1 FROM lobby_players WHERE lobby_id = v_lobby_id AND user_id = v_caller) THEN
    RAISE EXCEPTION 'caller not in lobby';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM lobby_players WHERE lobby_id = v_lobby_id AND user_id = v_bot_id) THEN
    RAISE EXCEPTION 'bot not in lobby';
  END IF;
  UPDATE game_states
    SET state = p_new_state,
        current_turn = p_next_turn,
        winner_id = p_winner,
        status = CASE WHEN p_winner IS NOT NULL THEN 'finished' ELSE status END,
        updated_at = now()
    WHERE id = p_state_id;
END $$;
GRANT EXECUTE ON FUNCTION public.bot_apply_state TO authenticated;

CREATE OR REPLACE FUNCTION public.bot_apply_ttt(
  p_match_id uuid,
  p_board text[],
  p_next_turn text,
  p_status text,
  p_winner text DEFAULT NULL,
  p_winning_line int[] DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_bot_id uuid;
  v_x uuid; v_o uuid; v_turn text;
BEGIN
  IF v_caller IS NULL THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  SELECT id INTO v_bot_id FROM profiles WHERE lower(minecraft_ign) = 'rzxm' OR lower(username) = 'rzxm' LIMIT 1;
  SELECT player_x, player_o, current_turn INTO v_x, v_o, v_turn
    FROM tictactoe_matches WHERE id = p_match_id;
  IF v_x IS NULL THEN RAISE EXCEPTION 'no match'; END IF;
  IF v_caller NOT IN (v_x, v_o) THEN RAISE EXCEPTION 'caller not in match'; END IF;
  IF v_caller = v_bot_id THEN RAISE EXCEPTION 'caller is bot'; END IF;
  IF (v_turn = 'X' AND v_x <> v_bot_id) OR (v_turn = 'O' AND v_o <> v_bot_id) THEN
    RAISE EXCEPTION 'not bot turn';
  END IF;
  UPDATE tictactoe_matches
    SET board = p_board,
        current_turn = p_next_turn,
        status = p_status,
        winner = p_winner,
        winning_line = p_winning_line,
        updated_at = now()
    WHERE id = p_match_id;
END $$;
GRANT EXECUTE ON FUNCTION public.bot_apply_ttt TO authenticated;

-- ============ BOT STATUS ============
CREATE TABLE IF NOT EXISTS public.bot_status (
  id int PRIMARY KEY DEFAULT 1,
  online boolean NOT NULL DEFAULT false,
  last_seen timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bot_status_singleton CHECK (id = 1)
);
INSERT INTO public.bot_status (id, online) VALUES (1, false)
  ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.bot_status ENABLE ROW LEVEL SECURITY;
CREATE POLICY bot_status_select_all ON public.bot_status FOR SELECT USING (true);
CREATE POLICY bot_status_admin_all ON public.bot_status FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- ============ INDEXES & REALTIME ============
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user_created ON public.wallet_transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_orders_token ON public.wallet_orders (short_token);
CREATE INDEX IF NOT EXISTS idx_wallet_orders_status_kind ON public.wallet_orders (status, kind);
CREATE INDEX IF NOT EXISTS idx_lobby_players_user ON public.lobby_players (user_id);
CREATE INDEX IF NOT EXISTS idx_game_states_lobby ON public.game_states (lobby_id);
CREATE INDEX IF NOT EXISTS idx_matchmaking_queue_game ON public.matchmaking_queue (game, joined_at);

ALTER TABLE public.login_codes
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
  CHECK (status IN ('pending', 'verified', 'used'));

CREATE INDEX IF NOT EXISTS idx_login_codes_code_status ON public.login_codes (code, status);

-- Withdraw-poll fast index
CREATE INDEX IF NOT EXISTS idx_wallet_orders_pending_withdraw
  ON public.wallet_orders (created_at)
  WHERE kind = 'withdraw' AND status = 'pending';

-- ============ WITHDRAW RPCs ============
CREATE OR REPLACE FUNCTION public.request_withdraw(p_amount numeric)
RETURNS public.wallet_orders LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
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

  v_token := encode(gen_random_bytes(6), 'hex');
  INSERT INTO public.wallet_orders (user_id, kind, amount_usd, short_token, bot_command, expires_at, status)
  VALUES (v_user, 'withdraw', p_amount, v_token, '/pay ' || v_ign || ' ' || p_amount::text, now() + interval '30 minutes', 'pending')
  RETURNING * INTO v_order;

  RETURN v_order;
END $$;

CREATE OR REPLACE FUNCTION public.complete_withdraw_order(p_order_id uuid)
RETURNS public.wallet_orders LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_order public.wallet_orders;
BEGIN
  UPDATE public.wallet_orders
     SET status = 'completed', completed_at = now()
   WHERE id = p_order_id AND status = 'pending' AND kind = 'withdraw'
   RETURNING * INTO v_order;
  IF v_order.id IS NULL THEN RAISE EXCEPTION 'order_not_found_or_not_pending'; END IF;
  RETURN v_order;
END $$;

CREATE OR REPLACE FUNCTION public.cancel_withdraw_order(p_order_id uuid, p_reason text DEFAULT NULL)
RETURNS public.wallet_orders LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_order public.wallet_orders;
  v_balance numeric;
BEGIN
  UPDATE public.wallet_orders
     SET status = 'cancelled', completed_at = now()
   WHERE id = p_order_id AND status = 'pending' AND kind = 'withdraw'
   RETURNING * INTO v_order;
  IF v_order.id IS NULL THEN RAISE EXCEPTION 'order_not_found_or_not_pending'; END IF;

  -- refund
  UPDATE public.profiles SET wallet_usd = wallet_usd + v_order.amount_usd, updated_at = now()
   WHERE id = v_order.user_id RETURNING wallet_usd INTO v_balance;
  INSERT INTO public.wallet_transactions (user_id, kind, amount_usd, balance_after, meta)
  VALUES (v_order.user_id, 'adjustment', v_order.amount_usd, v_balance,
          jsonb_build_object('refund', true, 'order_id', p_order_id, 'reason', COALESCE(p_reason, 'cancelled')));

  RETURN v_order;
END $$;

GRANT EXECUTE ON FUNCTION public.request_withdraw(numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_withdraw_order(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.cancel_withdraw_order(uuid, text) TO service_role, authenticated;

-- ============ REALTIME ============
ALTER TABLE public.wallet_orders REPLICA IDENTITY FULL;
ALTER TABLE public.bot_status REPLICA IDENTITY FULL;
ALTER TABLE public.wallet_transactions REPLICA IDENTITY FULL;
ALTER TABLE public.profiles REPLICA IDENTITY FULL;
ALTER TABLE public.login_codes REPLICA IDENTITY FULL;
ALTER TABLE public.tictactoe_matches REPLICA IDENTITY FULL;
ALTER TABLE public.game_lobbies REPLICA IDENTITY FULL;
ALTER TABLE public.lobby_players REPLICA IDENTITY FULL;
ALTER TABLE public.game_states REPLICA IDENTITY FULL;

DO $$
BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.bot_status; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.wallet_transactions; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.wallet_orders; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.tictactoe_matches; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.matchmaking_queue; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.game_lobbies; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.lobby_players; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.game_states; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.login_codes; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;