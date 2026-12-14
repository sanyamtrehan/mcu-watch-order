import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const require = createRequire(import.meta.url);
const catalog = require('../data/mcu-release-catalog.json');
const episodes = catalog.series.flatMap((series) => series.seasons.flatMap((season) => season.episodes));
const byId = new Map(episodes.map((episode) => [episode.id, episode]));

test('the title backfill matches the seed, including apostrophes and combined episodes', () => {
  const migration = fs.readFileSync(new URL('../supabase/migrations/20261126000100_add_episode_titles.sql', import.meta.url), 'utf8');
  const titles = [...migration.matchAll(/\('([^']+)', '((?:[^']|'')*)'\)/g)];
  assert.equal(titles.length, 860);
  for (const [, id, title] of titles) assert.equal(byId.get(id)?.title, title.replaceAll("''", "'"), id);
  assert.equal(byId.get('series-agents-of-shield-season-2-episode-21-22').title, 'S.O.S.: Part 1 / S.O.S.: Part 2');
  assert.equal(byId.get('series-blade-the-series-season-1-episode-1').title, 'Pilot (1) / Pilot (2)');
  assert.equal(byId.get('series-blade-the-series-season-1-episode-2').title, 'Death Goes On');
  assert.equal(byId.get('series-marvel-studios-assembled-season-1-episode-15').title, 'The Making of Ant-Man and The Wasp: Quantumania');
  assert.equal(byId.get('series-the-daily-bugle-season-2-episode-14').title, "Spider-Man's Web of Lies...");
});

test('seed validation accepts unknown titles and rejects missing, blank or non-string titles', () => {
  const catalogPath = require.resolve('../data/mcu-release-catalog.json');
  const validatorPath = require.resolve('./validate-catalog-seed.js');
  for (const title of [null, undefined, '', '   ', 42]) {
    const program = `const c = require(${JSON.stringify(catalogPath)}); c.series[0].seasons[0].episodes[0].title = ${JSON.stringify(title)}; require(${JSON.stringify(validatorPath)});`;
    const result = spawnSync(process.execPath, ['-e', program], { encoding: 'utf8' });
    assert.equal(result.status, title === null ? 0 : 1);
    if (title !== null) assert.match(result.stderr, /Invalid episode title/);
  }
});

test('Legends season 3 includes both releases with separate progress IDs', () => {
  const prefix = 'series-marvel-studios-legends-season-3-episode-';
  for (const [number, title, date] of [[1, 'War Dogs', '2025-07-29'], [2, 'Apocalypse', '2026-06-24']]) {
    const episode = byId.get(prefix + number);
    assert.equal(episode.title, title);
    assert.equal(episode.releaseDate, date);
    assert.equal(episode.runtimeMinutes, 4);
    assert.equal(episode.watchUnitId, 'watch-' + prefix + number);
  }
});
