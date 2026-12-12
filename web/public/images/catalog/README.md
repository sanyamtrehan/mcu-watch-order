# Catalog artwork sources

- `captain-america-dark.jpg`: [GetWallpapers source](https://getwallpapers.com/collection/cool-captain-america-wallpapers).
- `avengers-core-dark.jpg`: [Wallpaper Abyss source](https://pics.alphacoders.com/pictures/view/624442).
- Iron Man records reuse the existing `../iron-man-avengers.jpg` project asset.

These fan/promotional assets are suitable for this personal tracker. Replace them with licensed artwork before commercial distribution.

The remaining title-family images were retrieved from the corresponding English Wikipedia page thumbnails through the MediaWiki API. Most film posters are non-free promotional artwork; series marks may be copyrighted logos. They are included only for this personal catalog prototype.

## Title-specific catalog artwork

The catalog now uses local images in `titles/`, keyed by stable catalog title ID.
`web/src/lib/catalog/catalog-posters.json` records each image's original URL,
source page, source title, and dimensions. Images were matched to the individual
film, short, or series rather than to its franchise. All 141 seed titles have an
asset. Series episodes share their own series artwork.

Sources are Wikipedia page images and IMDb title posters. These promotional
images remain subject to their respective owners' rights and are retained for
this personal tracker, consistent with the assets above.
