"use client";

import { useMemo, useState } from "react";
import type { DashboardUnit } from "@/lib/catalog/dashboard";
import { createClient } from "@/lib/supabase/client";
import { collectPages } from "@/lib/supabase/pagination";
import { LOCAL_PROGRESS_KEY, parseLocalProgress, writeLocalProgress } from "./local-progress";
import { appendLocalWatchHistory } from "./watch-history";

export function useResumeProgress(units: DashboardUnit[], account: { id: string } | null, stored: string, watchedIds: Set<string>, initialPositions: Record<string, number>) {
  const [remote, setRemote] = useState(initialPositions);
  const validIds = useMemo(() => new Set(units.map((unit) => unit.id)), [units]);
  const local = useMemo(() => parseLocalProgress(stored, validIds).positions ?? {}, [stored, validIds]);
  const positions = Object.fromEntries(Object.entries(account ? remote : local).filter(([id]) => !watchedIds.has(id)));

  async function save(unit: DashboardUnit, seconds: number) {
    if (!Number.isSafeInteger(seconds) || seconds < 0 || seconds > 2147483647 || (unit.runtimeMinutes > 0 && seconds > unit.runtimeMinutes * 60)) {
      throw new Error("Enter a position within this item's runtime.");
    }
    if (account) {
      const { error } = await createClient().rpc("save_resume_position", { p_watch_unit_id: unit.id, p_seconds: seconds, p_mode: "set" });
      if (error) throw new Error(error.message);
      setRemote((current) => ({ ...current, [unit.id]: seconds }));
    } else {
      const current = parseLocalProgress(window.localStorage.getItem(LOCAL_PROGRESS_KEY), validIds);
      writeLocalProgress(current.watchedUnitIds, { ...current.positions, [unit.id]: seconds });
      try { appendLocalWatchHistory([unit.id], "in_progress", validIds, seconds); }
      catch { throw new Error("Position saved, but this device could not store activity history."); }
    }
  }

  function clear(ids: string[]) {
    setRemote((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !ids.includes(id))));
    const current = parseLocalProgress(window.localStorage.getItem(LOCAL_PROGRESS_KEY), validIds);
    writeLocalProgress(current.watchedUnitIds, Object.fromEntries(Object.entries(current.positions ?? {}).filter(([id]) => !ids.includes(id))));
  }

  async function refresh() {
    if (!account) return;
    const rows = await collectPages<{ watch_unit_id: string; position_seconds: number }>((from, to) =>
      createClient().from("watch_progress").select("watch_unit_id,position_seconds").eq("user_id", account.id).eq("status", "in_progress").order("watch_unit_id").range(from, to));
    setRemote(Object.fromEntries(rows.map((row) => [row.watch_unit_id, row.position_seconds])));
  }

  async function merge(completedIds: Set<string>) {
    if (!account) return;
    for (const [id, seconds] of Object.entries(local)) {
      if (completedIds.has(id) || Object.hasOwn(remote, id)) continue;
      const unit = units.find((unit) => unit.id === id);
      if (unit) await save(unit, seconds);
    }
    writeLocalProgress(completedIds, {});
  }

  return { positions, save, clear, refresh, merge, hasLocalPositions: Object.keys(local).length > 0 };
}
