export const LOCAL_PROGRESS_KEY = "mcu-watch-order:progress";
export const LOCAL_PROGRESS_EVENT = "mcu-watch-order:progress-updated";

export type LocalProgress = {
  version: 1;
  watchedUnitIds: string[];
  updatedAt: string;
  positions?: Record<string, number>;
};

const EMPTY_PROGRESS: LocalProgress = {
  version: 1,
  watchedUnitIds: [],
  updatedAt: new Date(0).toISOString(),
};

export function readLocalProgress(validUnitIds: Set<string>): LocalProgress {
  if (typeof window === "undefined") return EMPTY_PROGRESS;

  return parseLocalProgress(window.localStorage.getItem(LOCAL_PROGRESS_KEY), validUnitIds);
}

export function parseLocalProgress(value: string | null, validUnitIds: Set<string>): LocalProgress {
  try {
    if (!value) return EMPTY_PROGRESS;

    const parsed = JSON.parse(value) as Partial<LocalProgress>;
    if (!parsed || typeof parsed !== "object" || parsed.version !== 1 || !Array.isArray(parsed.watchedUnitIds)) return EMPTY_PROGRESS;

    return {
      version: 1,
      watchedUnitIds: [...new Set(parsed.watchedUnitIds.filter((id): id is string => typeof id === "string" && validUnitIds.has(id)))],
      positions: sanitizePositions(parsed.positions, validUnitIds, new Set(parsed.watchedUnitIds)),
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : EMPTY_PROGRESS.updatedAt,
    };
  } catch {
    return EMPTY_PROGRESS;
  }
}

export function writeLocalProgress(watchedUnitIds: Iterable<string>, positions?: Record<string, number>): LocalProgress {
  const ids = [...new Set(watchedUnitIds)];
  const previous = positions ?? readStoredPositions();
  const progress: LocalProgress = {
    version: 1,
    watchedUnitIds: ids,
    positions: sanitizePositions(previous, new Set(Object.keys(previous)), new Set(ids)),
    updatedAt: new Date().toISOString(),
  };

  window.localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(progress));
  window.dispatchEvent(new Event(LOCAL_PROGRESS_EVENT));
  return progress;
}

export function serializeProgressBackup(watchedUnitIds: Iterable<string>, positions: Record<string, number> = {}) {
  return JSON.stringify({
    version: 1,
    watchedUnitIds: [...new Set(watchedUnitIds)],
    positions,
    updatedAt: new Date().toISOString(),
  } satisfies LocalProgress, null, 2);
}

export function parseProgressBackup(value: string, validUnitIds: Set<string>) {
  let parsed: Partial<LocalProgress>;
  try {
    parsed = JSON.parse(value) as Partial<LocalProgress>;
  } catch {
    throw new Error("This is not a valid JSON backup.");
  }
  if (!parsed || typeof parsed !== "object" || parsed.version !== 1 || !Array.isArray(parsed.watchedUnitIds) || parsed.watchedUnitIds.some((id) => typeof id !== "string")) {
    throw new Error("This backup is not a supported MCU Watch Order export.");
  }

  return [...new Set(parsed.watchedUnitIds.filter((id): id is string => typeof id === "string" && validUnitIds.has(id)))];
}

export function sanitizePositions(value: unknown, validIds: Set<string>, watchedIds = new Set<string>()): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([id, seconds]) =>
    validIds.has(id) && !watchedIds.has(id) && typeof seconds === "number" && Number.isSafeInteger(seconds) && seconds >= 0 && seconds <= 2147483647,
  ));
}

function readStoredPositions(): Record<string, number> {
  try { return JSON.parse(window.localStorage.getItem(LOCAL_PROGRESS_KEY) ?? "{}")?.positions ?? {}; }
  catch { return {}; }
}

export function parseResumeTimestamp(value: string): number {
  const text = value.trim();
  if (!/^\d+(?::[0-5]\d){0,2}$/.test(text)) throw new Error("Enter minutes, mm:ss, or hh:mm:ss.");
  const parts = text.split(":").map(Number);
  const seconds = parts.length === 1 ? parts[0] * 60 : parts.reduce((total, part) => total * 60 + part, 0);
  if (!Number.isSafeInteger(seconds) || seconds > 2147483647) throw new Error("That timestamp is too large.");
  return seconds;
}

export function formatResumePosition(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = String(seconds % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${remainder}` : `${minutes}:${remainder}`;
}
