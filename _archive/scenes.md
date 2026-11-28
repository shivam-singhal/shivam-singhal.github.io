# Retired homepage scenes

In November 2026 the homepage had five pixel-art scenes, a characters mode, a
framed layout and a pause button. They were retired in favor of one scene, the
little boat, with sliders for weather and time of day (the squall became the
stormy end of the weather slider).

This folder starts with an underscore, so Jekyll does not publish it.

## Getting them back

Commit `302d4ca` has everything as it was:

```bash
git show 302d4ca:assets/scenes/scenes.js > /tmp/scenes-all.js   # all five scenes, characters mode, framed layout
git checkout 302d4ca -- assets/scenes/ _includes/scene.html style.css _layouts/default.html
```

The original prototype page for the first three scenes is in
`_prototypes/night-sea-studies.html`.

## What they were

| Scene | What it showed | Text treatment |
|---|---|---|
| Night swell | Moonlit sea with waves rolling toward the viewer and a glittering moon path; the cursor moved the moon | Above the scene |
| Lighthouse | A lighthouse on a rocky headland sweeping its beam; the cursor aimed it, and the words it touched lit up | Drawn into the scene in the Silkscreen pixel font |
| Tempest | A pixel version of the stormy seascape that used to hang on the homepage: headland, reef, breaking waves, spray, gulls; tapping threw up spray | Above the scene |
| Little boat | (kept) | Flows around the sail (Pretext) |
| Squall | (kept as the stormy end of the weather slider) | Flows around the sail |

Characters mode redrew any scene as colored characters on a dark background
(an 80 x 30 grid of 3 x 5 pixel cells), choosing each character by brightness
and edge direction.

The Silkscreen font (SIL Open Font License) was self-hosted in `assets/fonts/`
for the lighthouse and removed with it.

## Later removals

- **Text flowing around the sail.** The words used to part around the boat's
  sail on each crest, laid out live with Pretext (Cheng Lou's text layout
  library, MIT, vendored in `assets/vendor/pretext/`). It was distracting, so
  the text now sits still in the top-left of the sky. Restore from `952a491`.
- **The time-of-day slider** (night, twilight, day). The scene now follows the
  visitor's clock instead. Also in `952a491`.
