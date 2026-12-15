INSERT INTO public.catalog_seasons (id, title_id, season_number)
VALUES ('series-marvel-studios-legends-season-3', 'series-marvel-studios-legends', 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.catalog_episodes (id, season_id, episode_number, release_date, title)
VALUES
  ('series-marvel-studios-legends-season-3-episode-1', 'series-marvel-studios-legends-season-3', '1', '2025-07-29', 'War Dogs'),
  ('series-marvel-studios-legends-season-3-episode-2', 'series-marvel-studios-legends-season-3', '2', '2026-06-24', 'Apocalypse')
ON CONFLICT (id) DO UPDATE SET
  release_date = EXCLUDED.release_date,
  title = EXCLUDED.title;

INSERT INTO public.watch_units (id, title_id, episode_id, kind, release_date, runtime_minutes)
SELECT 'watch-' || id, 'series-marvel-studios-legends', id, 'episode', release_date, 4
FROM public.catalog_episodes
WHERE id IN ('series-marvel-studios-legends-season-3-episode-1', 'series-marvel-studios-legends-season-3-episode-2')
ON CONFLICT (id) DO UPDATE SET
  release_date = EXCLUDED.release_date,
  runtime_minutes = EXCLUDED.runtime_minutes;

DELETE FROM public.ordering_entries WHERE ordering_id = 'release';

INSERT INTO public.ordering_entries (ordering_id, watch_unit_id, position)
SELECT
  'release',
  watch_units.id,
  row_number() OVER (
    ORDER BY watch_units.release_date ASC,
      watch_units.title_id ASC,
      catalog_seasons.season_number ASC NULLS FIRST,
      CASE WHEN catalog_episodes.episode_number ~ '^[0-9]+$' THEN catalog_episodes.episode_number::integer END ASC NULLS FIRST,
      watch_units.id ASC
  )::integer
FROM public.watch_units
LEFT JOIN public.catalog_episodes ON catalog_episodes.id = watch_units.episode_id
LEFT JOIN public.catalog_seasons ON catalog_seasons.id = catalog_episodes.season_id;
