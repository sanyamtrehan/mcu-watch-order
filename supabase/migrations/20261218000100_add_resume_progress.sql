ALTER TABLE public.watch_progress
  ADD COLUMN position_seconds integer NOT NULL DEFAULT 0,
  DROP CONSTRAINT watch_progress_status_check,
  ADD CONSTRAINT watch_progress_status_check CHECK (status IN ('unwatched', 'in_progress', 'watched')),
  ADD CONSTRAINT watch_progress_position_check CHECK (position_seconds >= 0 AND (status = 'in_progress' OR position_seconds = 0));

ALTER TABLE public.watch_history
  ADD COLUMN position_seconds integer,
  DROP CONSTRAINT watch_history_action_check,
  ADD CONSTRAINT watch_history_action_check CHECK (action IN ('watched', 'unwatched', 'in_progress'));

CREATE OR REPLACE FUNCTION public.log_watch_progress_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.watch_history (user_id, watch_unit_id, action, occurred_at)
    VALUES (OLD.user_id, OLD.watch_unit_id, 'unwatched', statement_timestamp());
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.status = OLD.status AND NEW.position_seconds = OLD.position_seconds THEN RETURN NEW; END IF;
  END IF;
  INSERT INTO public.watch_history (user_id, watch_unit_id, action, position_seconds, occurred_at)
  VALUES (NEW.user_id, NEW.watch_unit_id, NEW.status, NEW.position_seconds, statement_timestamp());
  RETURN NEW;
END;
$$;

-- Upsert arithmetic keeps concurrent relative updates from losing time.
CREATE FUNCTION public.save_resume_position(p_watch_unit_id text, p_seconds integer, p_mode text DEFAULT 'set')
RETURNS public.watch_progress LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  saved public.watch_progress;
  runtime_seconds integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication is required.'; END IF;
  IF p_seconds IS NULL OR p_seconds < 0 OR p_mode IS NULL OR p_mode NOT IN ('set', 'add') THEN
    RAISE EXCEPTION 'Provide nonnegative seconds and mode set or add.';
  END IF;
  SELECT runtime_minutes * 60 INTO runtime_seconds FROM public.watch_units WHERE id = p_watch_unit_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown watch unit.'; END IF;
  INSERT INTO public.watch_progress AS progress (user_id, watch_unit_id, status, position_seconds, watched_at)
  VALUES (auth.uid(), p_watch_unit_id, 'in_progress', p_seconds, NULL)
  ON CONFLICT (user_id, watch_unit_id) DO UPDATE
    SET status = 'in_progress',
        position_seconds = CASE WHEN p_mode = 'add' THEN progress.position_seconds + p_seconds ELSE p_seconds END,
        watched_at = NULL,
        updated_at = now()
    WHERE p_mode = 'set' OR progress.status <> 'watched'
  RETURNING * INTO saved;
  IF saved.id IS NULL THEN RAISE EXCEPTION 'This item is completed. Set a position explicitly to start it again.'; END IF;
  IF runtime_seconds > 0 AND saved.position_seconds > runtime_seconds THEN
    RAISE EXCEPTION 'Resume position exceeds the catalog runtime.';
  END IF;
  RETURN saved;
END;
$$;
REVOKE ALL ON FUNCTION public.save_resume_position(text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_resume_position(text, integer, text) TO authenticated;
