INSERT INTO public.catalog_titles (id, title, kind, release_date)
VALUES ('movie-avengers-doomsday', 'Avengers: Doomsday', 'movie', '2026-12-18')
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, release_date = EXCLUDED.release_date;

INSERT INTO public.watch_units (id, title_id, kind, release_date, runtime_minutes)
VALUES ('watch-movie-avengers-doomsday', 'movie-avengers-doomsday', 'movie', '2026-12-18', 150)
ON CONFLICT (id) DO UPDATE SET release_date = EXCLUDED.release_date, runtime_minutes = EXCLUDED.runtime_minutes;

INSERT INTO public.title_relations (from_title_id, to_title_id, type)
VALUES ('movie-avengers-doomsday', 'movie-avengers-endgame', 'sequel')
ON CONFLICT (from_title_id, to_title_id, type) DO NOTHING;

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
