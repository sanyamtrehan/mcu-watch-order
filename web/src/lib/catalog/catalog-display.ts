const TITLE_NAMES: Record<string, string> = {
  "series-wanda-vision": "WandaVision",
  "series-the-falcon-and-the-winter-soldier": "The Falcon and the Winter Soldier",
  "movie-marvel-s-the-avengers": "The Avengers",
  "movie-spider-man-2002": "Spider-Man (2002)",
  "movie-fantastic-four-2005": "Fantastic Four (2005)",
  "special-agent-carter": "Agent Carter (short film)",
};

export function catalogDisplayTitle(titleId: string, title: string) {
  return TITLE_NAMES[titleId] ?? title;
}

export function catalogEpisodeHeading(unit: { seasonNumber: number | null; episodeNumber: string | null; episodeTitle: string | null }) {
  const code = `S${String(unit.seasonNumber ?? "?").padStart(2, "0")}E${String(unit.episodeNumber ?? "?").padStart(2, "0")}`;
  return unit.episodeTitle ? `${code} · ${unit.episodeTitle}` : code;
}
