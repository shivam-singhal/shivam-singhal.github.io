# Retired homepage paintings

From November 2024 to November 2026 the homepage rotated through eight
palette-and-painting themes, one per visit. Seven were retired when the site
moved toward pixel art; only the Sage/Navy seascape stayed.

This folder starts with an underscore, so Jekyll does not publish it.

## Getting an image back

The files were deleted in the commit after `a42a3d2`, which still has them all:

```bash
git checkout a42a3d2 -- images/hokusai_waves.jpg      # restore one
git checkout a42a3d2 -- images/                       # restore all
git show a42a3d2:_layouts/default.html                # the rotation script
```

The original upload commit is `0eba2cb` (2024-11-16).

## The paintings

Identifications were made by eye in November 2026, without checking museum
sources. "Unknown" means the artist could not be identified.

| # | Theme | File | Work | Confidence |
|---|---|---|---|---|
| 1 | Sage/Navy (kept) | `turner_sea.jpg` | Stormy 19th-century seascape. Long labeled "JMW Turner", but the crisp, realistic style doesn't match Turner. | Artist unknown |
| 2 | Teal/Ocean | `hokusai_waves.jpg` | Katsushika Hokusai, *The Great Wave off Kanagawa*, c. 1830–32, from *Thirty-six Views of Mount Fuji* | High |
| 3 | Forest Green | `ernest_haeckel_ferns.jpg` | Ernst Haeckel, fern plate from *Kunstformen der Natur* (*Art Forms in Nature*), 1904 | High |
| 4 | Olive Green | `van_gogh_olive.jpg` | Vincent van Gogh, *Olive Grove*, 1889, Kröller-Müller Museum (named in the file's metadata) | High |
| 5 | Warm Honey | `georgia_okeefe_desert.jpg` | Georgia O'Keeffe, *My Front Yard, Summertime*, 1941 (Cerro Pedernal from Ghost Ranch) | Fairly sure |
| 6 | Golden Ochre | `sand_dunes_at_sunset.jpg` | Henry Ossawa Tanner, *Sand Dunes at Sunset, Atlantic City*, c. 1885, White House collection | Fairly sure |
| 7 | Mustard | `van_gogh_wheat_fields.jpg` | Vincent van Gogh, *Wheatfield with Crows*, 1890, Van Gogh Museum | High |
| 8 | Red/Yellow | `japanese_maple.jpg` | Japanese six-panel folding screen, red maple and autumn flowers on gold leaf, Rinpa style, Edo period | Artist unknown |

File notes: `van_gogh_wheat_fields.jpg` was 7762 × 3718 px and 27 MB. Shrink
it to about 1100 px wide before using it on a page again.

## The palettes

Each painting had a matching link / hover / background color set.

| # | Theme | Link | Hover | Background |
|---|---|---|---|---|
| 1 | Sage/Navy | `#2F4F4F` | `#7A8F7F` | `#F5F7F6` |
| 2 | Teal/Ocean | `#2A7F7F` | `#5B88A5` | `#F7FAFA` |
| 3 | Forest Green | `#3B7A5B` | `#75956C` | `#F8FAF8` |
| 4 | Olive Green | `#4A6741` | `#8B9A7D` | `#F9FAF7` |
| 5 | Warm Honey | `#996B2F` | `#D4A76A` | `#FAF9F6` |
| 6 | Golden Ochre | `#8B7355` | `#C4A484` | `#FAF8F4` |
| 7 | Mustard | `#8B7E4B` | `#BDB76B` | `#FAF9F5` |
| 8 | Red/Yellow | `#C15B78` | `#F4A460` | `#FAF9F7` |
