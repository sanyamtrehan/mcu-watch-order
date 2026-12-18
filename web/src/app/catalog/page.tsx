import { CatalogClient } from "@/app/catalog/catalog-client";
import { getReleaseOrderCatalog } from "@/lib/catalog/dashboard";
import { createClient } from "@/lib/supabase/server";
import { collectPages } from "@/lib/supabase/pagination";

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  const supabase = await createClient();
  const [{ data: authData }, catalog] = await Promise.all([supabase.auth.getUser(), getReleaseOrderCatalog()]);
  const user = authData.user;

  if (!user) return <CatalogClient units={catalog.units} relationships={catalog.relationships} account={null} initialRemotePositions={{}} initialRemoteWatchedUnitIds={[]} />;

  const progress = await collectPages<{ watch_unit_id: string; status: string; position_seconds: number }>((from, to) => supabase.from("watch_progress").select("watch_unit_id,status,position_seconds").eq("user_id", user.id).order("watch_unit_id").range(from, to));

  return <CatalogClient
    units={catalog.units}
    relationships={catalog.relationships}
    account={{ id: user.id, email: user.email ?? "Signed-in account" }}
    initialRemotePositions={Object.fromEntries(progress.filter((row) => row.status === "in_progress").map((row) => [row.watch_unit_id, row.position_seconds]))}
    initialRemoteWatchedUnitIds={progress.filter((row) => row.status === "watched").map((row) => row.watch_unit_id)}
  />;
}
