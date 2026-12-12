import assert from "node:assert/strict";
import test from "node:test";
import { matchesCatalogSearch } from "./catalog-search.ts";

const episode = { title: "WandaVision", episodeTitle: "Don't Touch That Dial", seasonNumber: 1, episodeNumber: "2" };

test("search matches film and series titles without case, spacing, or punctuation sensitivity", () => {
  assert.ok(matchesCatalogSearch({ title: "Spider-Man: No Way Home" }, "SPIDER man"));
  assert.ok(matchesCatalogSearch(episode, "wanda vision"));
  assert.ok(matchesCatalogSearch({ title: "Écho" }, "echo"));
  assert.ok(matchesCatalogSearch(episode, "   "));
  assert.equal(matchesCatalogSearch(episode, "Ironheart"), false);
});

test("search matches episode names, combined title terms, and episode coordinates", () => {
  assert.ok(matchesCatalogSearch(episode, "don't touch"));
  assert.ok(matchesCatalogSearch(episode, "wandavision dial"));
  assert.ok(matchesCatalogSearch(episode, "S01E02"));
  assert.ok(matchesCatalogSearch(episode, "s1e2"));
  assert.equal(matchesCatalogSearch(episode, "S01E03"), false);
  assert.equal(matchesCatalogSearch({ title: "Iron Man" }, "S01E01"), false);
});
