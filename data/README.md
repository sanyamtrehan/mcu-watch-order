# MCU Release Catalog Seed

`mcu-release-catalog.json` is the normalized catalog snapshot used by the
Next.js/Supabase application. It contains 985 release-order entries:

- 78 movies
- 18 specials and one-shots
- 47 series with 889 episodes

Each title, season, episode, and watchable item has a stable ID. Movies and
specials have one watch unit; every TV episode has one watch unit. This lets
future progress rows and ordering entries remain stable when display names or
metadata are corrected.

Episode names are stored as `catalog_episodes.title` and as `title` on each seed
episode, separately from the parent series title. The November 26, 2026 backfill
covers all 860 existing episodes. Future unconfirmed names may be `null`; missing,
blank, or non-string names fail seed validation. Existing IDs and episode numbers
are preserved, including combined episodes.

Titles are attributed to [TVmaze](https://www.tvmaze.com) under
[CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/), with
[TheTVDB](https://thetvdb.com/series/marvel-studios-legends/allseasons/official)
used for Legends runtimes and season 1–2 titles. Season 3 uses the
[Wikipedia episode list](https://en.wikipedia.org/wiki/Marvel_Studios:_Legends)
for titles and dates, including July 29 for “War Dogs” (also listed as
“Wakanda’s War Dogs”). Per-series source links and numbering adjustments are recorded
in `source.episodeTitles` in the seed. The app reads stored titles; browsing the
catalog does not make requests to these providers.

Run `npm run catalog:test` to verify the backfill and title validation. Apply
`20261126000100_add_episode_titles.sql` before deploying the updated web app or
MCP function; the migration adds the column and backfills titles without
rebuilding release order or changing watch progress.

`titleRelations` contains curated, direct movie-sequel edges. An edge points
from the sequel to its immediate predecessor. It deliberately does not imply
watch order and does not yet include inferred crossovers or spin-offs.

Run `npm run catalog:validate` from the repository root before importing a seed
change.
Run `npm run catalog:import` after migrations to upsert the validated seed into
Supabase Postgres and rebuild the derived release order. The import script reads
`DATABASE_URL` from the environment or root `.env`; it is an admin-only tool and
must never run in the browser or a Vercel runtime.

The source was manually gathered from Wikipedia before this repository was
converted to a Supabase-backed catalog. The snapshot includes the Marvel
Television and Netflix-era series already present in that source.

Special-format sources:

- [Marvel One-Shots](https://en.wikipedia.org/wiki/Marvel_One-Shots)
- [Marvel's Special Presentations](https://en.wikipedia.org/wiki/Marvel%27s_Special_Presentations)

This is a baseline, not the final catalog. It currently reaches November 2026 and
still needs periodic review for corrected titles, source URLs and revisions,
additional releases, title relationships, and curated chronological ordering.

Marvel Zombies season 1 adds four episodes released September 24, 2025. Episode
names and runtimes (37, 33, 32 and 31 minutes) are sourced from
[TVmaze](https://www.tvmaze.com/shows/58949/marvel-zombies/episodeguide).

Eyes of Wakanda season 1 adds four episodes released August 1, 2025. Episode
names and runtimes (31, 31, 30 and 29 minutes) are sourced from
[TVmaze](https://www.tvmaze.com/shows/73415/eyes-of-wakanda/episodeguide).
MCU phase releases are included even when animated; animation alone is not a
reason to exclude them.

X-Men '97 is explicitly included with seasons 1 and 2 (19 episodes), excluding
its predecessor, X-Men: The Animated Series. Episode metadata is sourced from
[TVmaze](https://www.tvmaze.com/shows/58951/x-men-97/episodeguide).

Avengers: Doomsday is included ahead of its December 18, 2026 release.
Release date: https://movies.disney.com/avengers-doomsday
Runtime (150 minutes): https://www.rottentomatoes.com/m/avengers_doomsday
