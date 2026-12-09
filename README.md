# bricks: brick build animations for Claude Code

A Claude Code plugin with one skill, `build-animation`. Ask Claude for a LEGO-style model, or give it a photo, and it writes a self-contained web page where the model assembles itself one part at a time. You can play it, scrub through it, change the speed and spin it.

![A terrace of painted town houses with a parked car, built by the skill](docs/street-scene.jpg)

Every part is a real LEGO element drawn from its official [LDraw](https://www.ldraw.org) geometry. Joints and proportions are copied from official sets, and the models themselves are new designs. Before Claude shows you anything, a checker tests the real shapes:
- parts don't collide;
- every part is held by studs, a bar, a clip or a hinge;
- each part can actually go into place in build order;
- the model stands up.

## Install

In Claude Code:

```
/plugin marketplace add a-taylor/brick-build-animation
/plugin install bricks@brick-build-animation
```

To pin a release, add `#v0.1.1` to the marketplace. Then ask for something like "a LEGO build animation of a red fire station", or attach a photo. You can also run the skill directly with `/bricks:build-animation`.

## Requirements

- **Node.js 18 or later.** The checker and tools are plain `.mjs` scripts with no dependencies.
- **Network access the first time a model uses a part the plugin doesn't ship.** Parts are fetched from the LDraw library and cached in `~/.cache/brick-build-animation/ldraw` (set `BRICKS_LDRAW_CACHE` to move it).
- **A browser to view the page.** Three.js loads from a pinned CDN.
- **macOS, only for picking colours from a photo** (`nearest-color.mjs --image` uses `sips`). Elsewhere, pass hex colours instead.

## What's in the plugin

```
plugins/bricks/skills/build-animation/
  SKILL.md                 the workflow Claude follows
  assets/template.html     the page; a model is written between MODEL:START and MODEL:END
  assets/examples/         a house and a City car
  assets/ldraw/            the LDraw parts most models use
  references/              parts catalog, techniques from real sets
  scripts/                 checker, LDraw fetcher, colour matcher, set-research tools
```

## Licence

The code is MIT. LDraw part geometry is CC BY 4.0. See [NOTICE](NOTICE).

LEGO® is a trademark of the LEGO Group, which does not sponsor, authorize or endorse this project.
