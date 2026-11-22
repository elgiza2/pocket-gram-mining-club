CREATE TABLE public.tln_contest_rewards (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contest_day date NOT NULL,
  tg_id bigint NOT NULL REFERENCES public.tln_players(tg_id) ON DELETE CASCADE,
  rank integer NOT NULL CHECK (rank BETWEEN 1 AND 10),
  invites integer NOT NULL CHECK (invites > 0),
  reward numeric NOT NULL CHECK (reward > 0),
  notified_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (contest_day, tg_id),
  UNIQUE (contest_day, rank)
);
GRANT ALL ON public.tln_contest_rewards TO service_role;
ALTER TABLE public.tln_contest_rewards ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER update_tln_contest_rewards_updated_at BEFORE UPDATE ON public.tln_contest_rewards FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.tln_contest_board(_day date)
RETURNS TABLE(player_id bigint, invites integer, rank integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH scores AS (
    SELECT p.referrer_id AS player_id, count(*)::integer AS invites, min(p.created_at) AS first_at
    FROM public.tln_players p
    JOIN public.tln_players r ON r.tg_id = p.referrer_id AND NOT r.banned
    WHERE p.referrer_id IS NOT NULL
      AND NOT p.banned
      AND p.created_at >= (_day::timestamp at time zone 'UTC')
      AND p.created_at < ((_day + 1)::timestamp at time zone 'UTC')
    GROUP BY p.referrer_id
  ), ranked AS (
    SELECT player_id, invites, row_number() OVER (ORDER BY invites DESC, first_at ASC, player_id ASC)::integer AS rank
    FROM scores
  )
  SELECT player_id, invites, rank FROM ranked ORDER BY rank LIMIT 10;
$$;
REVOKE ALL ON FUNCTION public.tln_contest_board(date) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tln_contest_board(date) TO service_role;

CREATE OR REPLACE FUNCTION public.tln_settle_referral_contest(_day date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v record;
  inserted_id uuid;
  prize numeric;
  awarded integer := 0;
BEGIN
  IF _day >= public.tln_today() THEN
    RAISE EXCEPTION 'contest day is not finished';
  END IF;

  FOR v IN
    WITH scores AS (
      SELECT p.referrer_id AS player_id, count(*)::integer AS invites, min(p.created_at) AS first_at
      FROM public.tln_players p
      JOIN public.tln_players r ON r.tg_id = p.referrer_id AND NOT r.banned
      WHERE p.referrer_id IS NOT NULL
        AND NOT p.banned
        AND p.created_at >= (_day::timestamp at time zone 'UTC')
        AND p.created_at < ((_day + 1)::timestamp at time zone 'UTC')
      GROUP BY p.referrer_id
    ), ranked AS (
      SELECT player_id, invites, row_number() OVER (ORDER BY invites DESC, first_at ASC, player_id ASC)::integer AS rank
      FROM scores
    )
    SELECT player_id, invites, rank FROM ranked WHERE rank <= 10 ORDER BY rank
  LOOP
    prize := CASE v.rank
      WHEN 1 THEN public.tln_econ('contest_prize_1', 1)
      WHEN 2 THEN public.tln_econ('contest_prize_2', 0.5)
      WHEN 3 THEN public.tln_econ('contest_prize_3', 0.25)
      WHEN 4 THEN public.tln_econ('contest_prize_4', 0.1)
      WHEN 5 THEN public.tln_econ('contest_prize_5', 0.075)
      WHEN 6 THEN public.tln_econ('contest_prize_6', 0.05)
      WHEN 7 THEN public.tln_econ('contest_prize_7', 0.04)
      WHEN 8 THEN public.tln_econ('contest_prize_8', 0.03)
      WHEN 9 THEN public.tln_econ('contest_prize_9', 0.02)
      WHEN 10 THEN public.tln_econ('contest_prize_10', 0.01)
    END;
    inserted_id := NULL;
    INSERT INTO public.tln_contest_rewards (contest_day, tg_id, rank, invites, reward)
    VALUES (_day, v.player_id, v.rank, v.invites, prize)
    ON CONFLICT DO NOTHING
    RETURNING id INTO inserted_id;
    IF inserted_id IS NOT NULL THEN
      PERFORM public.tln_credit(v.player_id, prize, 'daily_referral_contest', 'contest:' || _day::text || ':' || v.rank::text);
      awarded := awarded + 1;
    END IF;
  END LOOP;
  RETURN awarded;
END;
$$;
REVOKE ALL ON FUNCTION public.tln_settle_referral_contest(date) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tln_settle_referral_contest(date) TO service_role;

UPDATE public.tln_config
SET value = value || jsonb_build_object(
  'contest_prize_1', 1,
  'contest_prize_2', 0.5,
  'contest_prize_3', 0.25,
  'contest_prize_4', 0.1,
  'contest_prize_5', 0.075,
  'contest_prize_6', 0.05,
  'contest_prize_7', 0.04,
  'contest_prize_8', 0.03,
  'contest_prize_9', 0.02,
  'contest_prize_10', 0.01
), updated_at = now()
WHERE key = 'economy';