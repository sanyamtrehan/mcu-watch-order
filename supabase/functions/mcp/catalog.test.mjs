import assert from 'node:assert/strict'
import test from 'node:test'
import { matchesCatalogQuery, summarizeProgress, summarizeTitleProgress, unitResult } from './catalog.ts'

const unit = (id, runtimeMinutes, title = `Title ${id}`, titleId = id) => ({
  id,
  position: Number(id),
  titleId,
  title,
  titleKind: 'movie',
  kind: 'movie',
  releaseDate: '2026-01-01',
  runtimeMinutes,
  seasonNumber: null,
  episodeNumber: null,
  episodeTitle: null,
})

test('summarizes only catalog progress and returns the next release-order item', () => {
  const units = [unit('1', 100), unit('2', 50), unit('3', 25)]
  const summary = summarizeProgress(units, new Set(['1', 'missing']))

  assert.deepEqual({ ...summary, next: summary.next?.id }, {
    watchedUnits: 1,
    totalUnits: 3,
    percentComplete: 33.3,
    watchedMinutes: 100,
    remainingMinutes: 75,
    next: '2',
  })
})

test('reports per-episode watch status and the next unwatched episode for one title', () => {
  const units = [
    unit('1', 45, 'Helstrom', 'helstrom'),
    unit('2', 46, 'Helstrom', 'helstrom'),
    unit('3', 44, 'Helstrom', 'helstrom'),
    unit('4', 120, 'Hellboy', 'hellboy'),
  ]
  const progress = summarizeTitleProgress(units, new Set(['1']), 'Helstrom')

  assert.equal(progress.watchedUnits, 1)
  assert.equal(progress.totalUnits, 3)
  assert.equal(progress.next?.id, '2')
  assert.deepEqual(progress.units?.map(({ id, watched }) => ({ id, watched })), [
    { id: '1', watched: true },
    { id: '2', watched: false },
    { id: '3', watched: false },
  ])
})

test('returns title choices instead of guessing an ambiguous partial match', () => {
  const progress = summarizeTitleProgress([
    unit('1', 120, 'Spider-Man', 'spider-man'),
    unit('2', 130, 'Spider-Man 2', 'spider-man-2'),
  ], new Set(), 'Spider')

  assert.deepEqual(progress.matches?.map(({ title }) => title), ['Spider-Man', 'Spider-Man 2'])
})

test('searches episode titles and preserves the parent series in tool results', () => {
  const episode = { ...unit('1', 45, 'Loki', 'loki'), kind: 'episode', titleKind: 'series', seasonNumber: 1, episodeNumber: '1', episodeTitle: 'Glorious Purpose' }
  assert.equal(matchesCatalogQuery(episode, ' glorious PURPOSE '), true)
  assert.equal(matchesCatalogQuery(episode, 'Loki'), true)
  assert.equal(matchesCatalogQuery(episode, 'Wanda'), false)
  assert.equal(matchesCatalogQuery(unit('2', 100), 'Glorious Purpose'), false)
  assert.equal(matchesCatalogQuery(unit('2', 100), ''), true)
  assert.deepEqual(unitResult(episode), {
    id: '1', position: 1, title: 'Loki', type: 'episode', releaseDate: '2026-01-01',
    runtimeMinutes: 45, season: 1, episode: '1', episodeTitle: 'Glorious Purpose',
  })
  assert.equal(unitResult(unit('2', 100)).episodeTitle, null)
  const progress = summarizeTitleProgress([episode], new Set(), 'Loki')
  assert.equal(progress.next?.episodeTitle, 'Glorious Purpose')
  assert.equal(progress.units?.[0].episodeTitle, 'Glorious Purpose')
})

test('partial positions contribute runtime without completing movies or episodes', () => {
  const units = [unit('1', 100), { ...unit('2', 50), kind: 'episode', titleKind: 'series' }, unit('3', 25)]
  const positions = { '1': 2400, '2': 600, missing: 900 }
  const summary = summarizeProgress(units, new Set(['3']), positions)
  assert.equal(summary.watchedUnits, 1)
  assert.equal(summary.percentComplete, 33.3)
  assert.equal(summary.watchedMinutes, 75)
  assert.equal(summary.remainingMinutes, 100)
  assert.equal(summary.next.id, '1')
  const title = summarizeTitleProgress(units, new Set(), 'Title 2', positions)
  assert.equal(title.units[0].status, 'in_progress')
  assert.equal(title.units[0].positionSeconds, 600)
  assert.equal(title.units[0].watched, false)
  assert.equal(summarizeProgress(units, new Set(['1']), positions).watchedMinutes, 110)
})
