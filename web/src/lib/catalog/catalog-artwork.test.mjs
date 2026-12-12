import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { catalogArtworkForTitle } from "./catalog-artwork.ts";
import { catalogDisplayTitle, catalogEpisodeHeading } from "./catalog-display.ts";

const catalog = JSON.parse(readFileSync(new URL("../../../../data/mcu-release-catalog.json", import.meta.url)));
const titles = [...catalog.movies, ...catalog.specials, ...catalog.series];

test("title artwork uses a real local file and records its source", () => {
  for (const title of titles) {
    const poster = catalogArtworkForTitle(title.id);
    assert.ok(poster, `Missing artwork for ${title.id}`);
    assert.ok(existsSync(new URL(`../../../public${poster.src}`, import.meta.url)), title.id);
    assert.ok(poster.width > 0 && poster.height > 0, title.id);
    assert.ok(/^https:\/\/(en\.wikipedia\.org\/wiki\/|www\.imdb\.com\/title\/)/.test(poster.page), title.id);
  }
});

test("unknown titles never borrow unrelated franchise artwork", () => {
  assert.equal(catalogArtworkForTitle("unknown-title"), null);
  assert.notEqual(catalogArtworkForTitle("movie-x-men")?.src, catalogArtworkForTitle("movie-marvel-s-the-avengers")?.src);
});

test("display names distinguish adaptations without changing stable identifiers", () => {
  assert.equal(catalogDisplayTitle("series-wanda-vision", "Wanda Vision"), "WandaVision");
  assert.equal(catalogDisplayTitle("special-agent-carter", "Agent Carter"), "Agent Carter (short film)");
  assert.equal(catalogDisplayTitle("series-peggy-carter", "Agent Carter"), "Agent Carter");
  assert.equal(catalogDisplayTitle("unknown", "Original title"), "Original title");
});

test("episode headings lead with coordinates and preserve combined episode numbers", () => {
  assert.equal(catalogEpisodeHeading({ seasonNumber: 1, episodeNumber: "3", episodeTitle: "Pilot" }), "S01E03 · Pilot");
  assert.equal(catalogEpisodeHeading({ seasonNumber: 2, episodeNumber: "1-2", episodeTitle: null }), "S02E1-2");
});
