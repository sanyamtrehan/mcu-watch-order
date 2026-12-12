import assert from "node:assert/strict";
import test from "node:test";
import { groupCatalogTitles } from "./catalog-grid.ts";

test("the poster grid shows each title once while preserving first-release order", () => {
  const units = [
    { id: "film-1", titleId: "film" },
    { id: "s1e1", titleId: "series" },
    { id: "film-2", titleId: "sequel" },
    { id: "s1e2", titleId: "series" },
    { id: "s2e1", titleId: "series" },
  ];
  const groups = groupCatalogTitles(units, new Set(units.map((unit) => unit.id)));
  assert.deepEqual(groups.map((group) => group.titleId), ["film", "series", "sequel"]);
  assert.deepEqual(groups[1].units.map((unit) => unit.id), ["s1e1", "s1e2", "s2e1"]);
});

test("filters retain full progress totals and restrict selectable episodes to matches", () => {
  const groups = groupCatalogTitles([
    { id: "film-1", titleId: "film" },
    { id: "s1e1", titleId: "series" },
    { id: "s1e2", titleId: "series" },
  ], new Set(["s1e2"]));
  assert.equal(groups.length, 1);
  assert.equal(groups[0].units.length, 2);
  assert.deepEqual(groups[0].visibleUnits.map((unit) => unit.id), ["s1e2"]);
  assert.deepEqual(groupCatalogTitles(groups[0].units, new Set()), []);
});
