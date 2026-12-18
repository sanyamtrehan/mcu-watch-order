import assert from "node:assert/strict";
import test from "node:test";
import { parseProgressBackup, serializeProgressBackup } from "./local-progress.ts";

test("progress backups round-trip and discard catalog IDs that no longer exist", () => {
  const backup = serializeProgressBackup(["a", "b", "b"]);
  assert.deepEqual(parseProgressBackup(backup, new Set(["a"])), ["a"]);
});

test("progress backup import rejects unrelated JSON", () => {
  assert.throws(() => parseProgressBackup('{"watchedUnitIds":[]}', new Set()), /not a supported/);
  assert.throws(() => parseProgressBackup("broken", new Set()), /not a valid JSON/);
});

test("resume positions survive exports and filter invalid, unknown, and completed entries", async () => {
  const { parseLocalProgress } = await import("./local-progress.ts");
  const validIds = new Set(["a", "b", "c", "d", "e"]);
  const progress = parseLocalProgress(serializeProgressBackup(["a"], { a: 20, b: 2400, c: -1, d: 1.5, e: "40", missing: 40 }), validIds);
  assert.deepEqual(progress.watchedUnitIds, ["a"]);
  assert.deepEqual(progress.positions, { b: 2400 });
  assert.deepEqual(parseLocalProgress('{"version":1,"watchedUnitIds":["a"]}', validIds).positions, {});
});

test("timestamps distinguish plain minutes from precise resume positions", async () => {
  const { parseResumeTimestamp, formatResumePosition } = await import("./local-progress.ts");
  for (const [input, expected] of [["40", 2400], ["40:15", 2415], ["1:02:03", 3723], ["0:00", 0]]) {
    assert.equal(parseResumeTimestamp(input), expected);
    assert.equal(parseResumeTimestamp(formatResumePosition(expected)), expected);
  }
  for (const input of ["", "-1", "1.5", "1:60", "abc", "1:2", "99999999999999"]) {
    assert.throws(() => parseResumeTimestamp(input));
  }
});

test("writing watched progress preserves other bookmarks and clears completed ones", async () => {
  const { LOCAL_PROGRESS_KEY, writeLocalProgress } = await import("./local-progress.ts");
  const values = new Map([[LOCAL_PROGRESS_KEY, JSON.stringify({ version: 1, watchedUnitIds: [], positions: { a: 2400, b: 600 } })]]);
  const original = globalThis.window;
  globalThis.window = { localStorage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }, dispatchEvent() {} };
  try {
    assert.deepEqual(writeLocalProgress(["a"]).positions, { b: 600 });
    assert.deepEqual(writeLocalProgress([]).positions, { b: 600 });
  } finally { if (original === undefined) delete globalThis.window; else globalThis.window = original; }
});
