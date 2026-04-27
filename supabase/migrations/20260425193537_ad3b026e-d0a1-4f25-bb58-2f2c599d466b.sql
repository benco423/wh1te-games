-- The previous policy only allowed SELECT while used=false. Once the bot
-- marks the code as verified+used, the anon client could no longer read it,
-- so the AuthModal polling never saw the "verified" status and login hung.
DROP POLICY IF EXISTS login_codes_select_pending_public ON public.login_codes;

CREATE POLICY login_codes_select_recent_public
  ON public.login_codes
  FOR SELECT
  TO public
  USING (
    user_id IS NULL
    AND created_at > (now() - interval '30 minutes')
  );