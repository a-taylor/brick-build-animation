# Changelog

## 0.1.2 (2026-12-10)
- New parts, shipped with the plugin: tile with handle 2432 (`handleTile`), door rail plate 32028 (`doorRail`) and curved-top brick 6091 (`curvedBrick`). Each is in 36–43 of the 147 mined sets. Their helpers work out the footprint from `dir`.
- The "most-used parts not in the catalog yet" list in `references/real-sets.md` was out of date: 15 of its 16 parts were already in the catalog. It is rebuilt from `assets/part-usage.json`.

## 0.1.1 (2026-12-09)
- When a model needs an object that real sets make as a single part (a ladder, steering wheel, antenna, flag, tool), the skill now adds that part instead of building the shape from several parts.

## 0.1.0 (2026-12-03)
First release as a plugin (`bricks`, skill `build-animation`, run as `/bricks:build-animation`), extracted from its development repo.
- Builds a self-contained Three.js page that animates a model assembling from real LDraw parts.
- A checker that tests every part's real geometry: collisions, stud and bar/clip/hinge connections, build paths, rare parts.
- Building from a photo: a spec step, palette matching (`nearest-color.mjs`), and a review against the photo's viewpoint.
- Helpers for walls, doors and windows, slopes, curves, side studs, clips and hinges, stickers, street lamps, and City cars, which can be turned with `vehicle(…, { facing })`.
- Parts not shipped are downloaded to `~/.cache/brick-build-animation/ldraw` (or `$BRICKS_LDRAW_CACHE`), never into the install.
