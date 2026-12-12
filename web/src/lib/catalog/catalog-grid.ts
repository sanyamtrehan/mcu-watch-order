type CatalogGridUnit = { id: string; titleId: string };

export function groupCatalogTitles<T extends CatalogGridUnit>(units: T[], visibleIds: Set<string>) {
  const groups = new Map<string, { titleId: string; units: T[]; visibleUnits: T[] }>();
  for (const unit of units) {
    let group = groups.get(unit.titleId);
    if (!group) {
      group = { titleId: unit.titleId, units: [], visibleUnits: [] };
      groups.set(unit.titleId, group);
    }
    group.units.push(unit);
    if (visibleIds.has(unit.id)) group.visibleUnits.push(unit);
  }
  return [...groups.values()].filter((group) => group.visibleUnits.length > 0);
}
