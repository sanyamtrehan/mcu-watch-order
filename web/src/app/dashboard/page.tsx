import { LocalDashboard } from "@/app/dashboard/local-dashboard";
import { getReleaseOrderCatalog } from "@/lib/catalog/dashboard";
import type { WatchHistoryEntry } from "@/lib/progress/watch-history";
import { createClient } from "@/lib/supabase/server";
import { collectPages } from "@/lib/supabase/pagination";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();
  const [{ data: authData }, catalog] = await Promise.all([supabase.auth.getUser(), getReleaseOrderCatalog()]);
  const user = authData.user;

  if (!user) return <LocalDashboard catalog={catalog} account={null} initialRemotePositions={{}} initialRemoteWatchedUnitIds={[]} initialRemoteHistory={[]} />;

  const [progress, history] = await Promise.all([
    collectPages<{ watch_unit_id: string; status: string; position_seconds: number }>((from, to) => supabase.from("watch_progress").select("watch_unit_id,status,position_seconds").eq("user_id", user.id).order("watch_unit_id").range(from, to)),
    supabase.from("watch_history").select("id, watch_unit_id, action, position_seconds, occurred_at").eq("user_id", user.id).order("occurred_at", { ascending: false }).limit(5),
  ]);

  return <LocalDashboard
    catalog={catalog}
    account={{ id: user.id, email: user.email ?? "Signed-in account" }}
    initialRemotePositions={Object.fromEntries(progress.filter((row) => row.status === "in_progress").map((row) => [row.watch_unit_id, row.position_seconds]))}
    initialRemoteWatchedUnitIds={progress.filter((row) => row.status === "watched").map((row) => row.watch_unit_id)}
    initialRemoteHistory={(history.data ?? []).map((entry) => ({ id: entry.id, watchUnitId: entry.watch_unit_id, action: entry.action, positionSeconds: entry.position_seconds ?? undefined, occurredAt: entry.occurred_at } as WatchHistoryEntry))}
  />;
}
