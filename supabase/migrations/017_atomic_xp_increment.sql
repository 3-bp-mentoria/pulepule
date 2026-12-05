-- Migration 017: Atomic XP increment to eliminate read-then-write race condition
-- Replaces the read-then-write pattern in:
--   src/app/api/missions/[id]/validate-narration/route.ts
--   src/app/api/mentor/missions/[id]/approve/route.ts

CREATE OR REPLACE FUNCTION public.increment_teen_xp(
  p_teen_id UUID,
  p_xp_reward INT
)
RETURNS TABLE(total_xp INT, current_level INT, autonomy_index INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_xp      INT;
  v_new_level   INT;
  v_new_autonomy INT;
BEGIN
  -- Atomic increment: no separate read, no race condition
  UPDATE teen_xp
    SET total_xp = teen_xp.total_xp + p_xp_reward
    WHERE teen_id = p_teen_id
    RETURNING teen_xp.total_xp INTO v_new_xp;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'teen_xp row not found for teen_id %', p_teen_id;
  END IF;

  -- Replicate calculateLevel from src/lib/constants/game.ts:
  --   Math.floor(totalXp / XP_PER_LEVEL) + 1   (XP_PER_LEVEL = 500)
  v_new_level := FLOOR(v_new_xp::NUMERIC / 500)::INT + 1;

  -- Atomic autonomy_index increment, capped at 100
  UPDATE teen_xp
    SET
      current_level  = v_new_level,
      autonomy_index = LEAST(100, teen_xp.autonomy_index + 2),
      updated_at     = NOW()
    WHERE teen_id = p_teen_id
    RETURNING teen_xp.autonomy_index INTO v_new_autonomy;

  RETURN QUERY
    SELECT t.total_xp, t.current_level, t.autonomy_index
    FROM teen_xp t
    WHERE t.teen_id = p_teen_id;
END;
$$;

-- Restrict execution: only service_role (used by server-side Supabase client) may call this.
-- authenticated role cannot call it directly, preventing XP manipulation from the client.
REVOKE EXECUTE ON FUNCTION public.increment_teen_xp(UUID, INT) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.increment_teen_xp(UUID, INT) TO service_role;
