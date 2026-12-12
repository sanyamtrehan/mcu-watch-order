type SearchableUnit = {
  title: string;
  episodeTitle?: string | null;
  seasonNumber?: number | null;
  episodeNumber?: string | null;
};

function normalize(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function matchesCatalogSearch(unit: SearchableUnit, query: string) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const coordinates = unit.seasonNumber != null && unit.episodeNumber != null
    ? `S${unit.seasonNumber}E${unit.episodeNumber} S${String(unit.seasonNumber).padStart(2, "0")}E${unit.episodeNumber.padStart(2, "0")}`
    : "";
  const text = normalize(`${unit.title} ${unit.episodeTitle ?? ""} ${coordinates}`);
  return terms.every((term) => text.includes(term));
}
