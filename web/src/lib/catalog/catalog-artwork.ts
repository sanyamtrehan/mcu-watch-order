import posters from "./catalog-posters.json" with { type: "json" };

type CatalogPoster = { src: string; width: number; height: number; page: string; image: string; title: string };

export function catalogArtworkForTitle(titleId: string): CatalogPoster | null {
  return (posters as Record<string, CatalogPoster>)[titleId] ?? null;
}
