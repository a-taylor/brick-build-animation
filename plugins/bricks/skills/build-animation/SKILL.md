---
name: build-animation
description: Create LEGO-style brick build animations as a self-contained Three.js HTML page, where real bricks drop into place one at a time to assemble a model (house, vehicle, object, logo). Use when the user asks for a brick build animation, a LEGO-style model that assembles itself, a LEGO version of something in a photo or picture, or an animated step-by-step brick build.
---

# LEGO-style build animation

Produces one self-contained `index.html` (Three.js from a pinned CDN version, no build step) that animates a brick model being assembled, with playback controls (play/pause, restart, scrub, speed, spin toggle). Every part is a real LEGO element drawn from its official LDraw geometry, which the checker packs into the page.

## Files in this skill

This skill's directory is `${CLAUDE_SKILL_DIR}`; the references write it as `<skill>`.


- `assets/template.html`: the complete page. **Copy it and edit only the section between `MODEL:START` and `MODEL:END`** (plus the `<title>` and `<h1>`). Everything else (LDraw loading, materials, lighting, camera, animation, controls) is tuned carefully; don't change it unless the user asks. Leave the `LDRAW-PARTS` block at the end alone: the checker writes it.
- `assets/examples/house.html`: a worked example (134 parts). It shows 6-brick running-bond walls (one `walls()` call) around a real door frame and stacked window frames with glass, a stepped slope roof with ridge, a chimney, trees made from real parts, and a tiled path.
- `assets/examples/city-car.html`: a worked vehicle example (55 parts) on the real City car base (`cityCarBase`, as in sets 4200, 4436, 60001 and 60017). It shows the wheelbase of 8, a bracket nose with a grille and cheese-slope lights, a footwell with the steering wheel, a curved hood, doors in the side slopes' open centres, a real windscreen and car roof, and wheels last.
- `scripts/check-model.mjs`: validates a page's model, then packs the LDraw geometry of the parts it uses into the page. Run `node "${CLAUDE_SKILL_DIR}/scripts/check-model.mjs" <page.html>`.
- `scripts/geometry.mjs`: the checker's exact-shape tests (collisions and stud grips from the LDraw triangles). `scripts/check-omr.mjs` runs them on an official set, to confirm a technique or a new part behaves as in the real set.
- `scripts/fetch-ldraw.mjs`: downloads LDraw parts into `assets/ldraw/` (the checker calls it for any part not cached yet). `--measure` prints a part's size and studs, for adding parts.
- `scripts/nearest-color.mjs`: maps colours to the palette: hex colours, or a picture's main colours with `--image` (step 0).
- `assets/ldraw/`: the LDraw files that models use, from the LDraw Parts Library (CC BY 4.0). Parts a new model needs that aren't here are downloaded to a cache outside the skill (`~/.cache/brick-build-animation/ldraw`, or `$BRICKS_LDRAW_CACHE`).
- `references/real-sets.md`: what 141 official sets do: City car proportions (wheelbase 8 on a 13–14 long body), how real noses, lights, houses, doors and roofs are built, and the most-used parts not yet in the catalog. `scripts/mine-omr.mjs` answers new questions from the sets (how a part is attached, how a model is laid out).
- `references/parts-catalog.md`: the real parts available, the vehicle recipe, how to add a part, and how to build shapes that have no single part.

## Workflow

0. **From a picture** (when the user gives a photo or drawing to build). Look at it closely, then write a short spec before anything else. Steps 1–6 then run as usual against that spec.
   - **What it is**, and what to search for in step 1 (`find bakery`, `find pickup`).
   - **Scale:** minifig (City) scale unless the user asks otherwise. Size the subject from one thing in the picture whose LEGO size is known:
     - a door is 4 studs wide and 6 bricks tall, frame included (`door()`, frame 60596);
     - a person is a minifig, 4 bricks tall;
     - a car is 4–6 studs wide;
     - a window is 2–4 studs wide.

     Write the width, depth and height in studs and bricks, and the real sets' sizes from step 1 next to them.
   - **Features, most recognisable first.** For each one, say whether it is kept, simplified (and how) or dropped at this scale. A model that keeps the 3–4 features people recognise beats one that half-builds ten.
   - **Colours:** `node "${CLAUDE_SKILL_DIR}/scripts/nearest-color.mjs" --image <picture> --k 6` lists the picture's main colours with the nearest palette colour.
     - Use `--region x,y,w,h` (fractions of the picture) to sample one area, such as a wall or a sign.
     - Shaded sides read darker than the part, so sample a lit face.
     - Where nothing in the palette is close (ΔE over 10), it gives the real LEGO colour and a line to add to `COLORS`.
     - Keep to a few colours, as real sets do.
     - `--image` needs macOS. Elsewhere, pass hex colours read from the picture.
   - **Eyes, noses and markings on a sculpture or animal** are coloured parts (a headlight brick with a round plate for an eye, a slope for a nose), not stickers. Stickers look stuck on there.
   - **Signs, logos and lettering** become `sticker()` art. Redraw them simply, as a sticker sheet would; don't trace them. Shorten long text.
   - **The picture's viewpoint** as `view(azimuth, elevation)`. Step 5 renders the model from it. A photo taken from the front-left, looking along a street that recedes to the right, is about `view(35, 8)`.
   - **A part budget.** At minifig scale a real building is big: each Modular Pet Shop house (10218) is 16x32 studs, 30 bricks tall and about 1,000 parts. Most models fit in 200–500 parts. A showcase scene may go to about 1,000: a 1,025-part street scene renders at 60 fps and builds in 88 s, and viewers can use the speed control. The animation takes about 0.08 s per part; keep that stagger whatever the size. Spend extra parts on the details people recognise rather than on more width, and narrow the units or drop storeys rather than making every part smaller.
1. **Study real sets first.** Before designing, find how official sets build the same kind of thing, and take their proportions and techniques. Skip this only when an example already covers the subject (a City car or a small house).
   The commands below run `node "${CLAUDE_SKILL_DIR}/scripts/mine-omr.mjs"` from a folder that holds the set research in `research/omr/` (or with `BRICKS_RESEARCH_DIR` set to that `research` folder). The research is optional: if it isn't there (`find` says so), use `references/real-sets.md` alone.
   - **Find** 2–5 official sets close to the subject: `find fire truck`, `find lighthouse`. This searches every set in LDraw's Official Model Repository by name and theme, and shows which are mined already. Prefer City, Town and Creator sets: they are at minifig scale, like the catalog. If nothing matches, try a broader word (`truck`, `tower`) or a theme (`find modular`).
   - **Fetch and mine** any that aren't mined yet: `fetch 6643`, then `mine 6643`. This needs network access and takes a few seconds per set.
   - **Proportions:** `report objects --sets 4208,6643`, or `report vehicles` for vehicles (which adds wheelbase, overhangs and tyre). It shows each model's size in studs and plates, its colours, and how many studs are left showing. Size your model from these numbers.
   - **Construction:** `layout 4208 "<object>.ldr"` lists every part bottom up, with its plate level and position. `report set 4208` names the objects. Use it to see how the base, walls, roof or nose are built.
   - **Joints:** `report joints --part <id>` shows how real sets attach a part, such as a bracket or a hinge, with the exact offset. `ldrawAt` places a part at such an offset.
   - **Write down before step 2:** the target size, the techniques you'll use, which sets they come from, and any parts the sets rely on that the catalog lacks. Add those parts ("Adding a part" in the parts catalog) or choose a real substitute.
   - **The model stays original.** Copy proportions and joints, never a set's layout part for part.
2. **Plan on the stud grid.** Sketch the model layer by layer before writing code. Units: x/z in studs (the front faces −z; seen from the front, +x is on the viewer's **left**, so a picture's left-to-right order runs from high x to low x), height in layers (1 brick = 3 plates). Pick a real baseplate big enough to fit the model plus any surroundings.
3. **Write the model** in the template using the helpers:
   - `brick(x, z, w, d, layer, color, group)`. To start a brick, slope or ridge at any plate height, pass `L(plates)` as the layer.
   - `plate(x, z, w, d, yPlates, color, group)`
   - `tile(x, z, w, d, yPlates, color, group)`: a plate with no studs. Use it for smooth finished surfaces. Nothing can attach on top of it.
   - `slope(x, z, w, d, layer, dir, color, group)`: `dir` = the direction it descends toward (`±x`/`±z`)
   - `ridge(x, z, w, d, layer, color, group)`
   - `curve(x, z, w, d, yPlates, dir, color, group)`: a studless curved slope that curves down toward `dir`. Its height follows its length: 2 plates for 2-long parts, 3 plates for 3- or 4-long. It fills the hollow under its high end with plates automatically.
   - `windscreen(x, z, yPlates, dir, color, group)` and `roof(x, z, yPlates, along, color, group)`: a real car windscreen (4x3) and car roof (4x6).
   - `invslope(x, z, w, d, layer, dir, color, group)`: an inverted slope whose cut-away thin end points toward `dir`.
   - `steering(x, z, yPlates, dir, color, group)`: a steering wheel on a 1x2 stand facing `dir`. A cockpit or cabin without one looks empty.
   - `headlight(x, z, layer, dir, color, lensColor, group)`: a 1x1 headlight brick with a round lens on the face toward `dir`. Real sets use these for car lights, never plain transparent plates.
   - `door(x, z, layer, facing, frameColor, doorColor, group)` (a 1x4x6 frame with its door) and `windowFrame(x, z, layer, facing, frameColor, group)` (1x2x2, with glass).
   - Street furniture: `antenna(x, z, yPlates, color)` and `lampHead(antenna, facing, color, lightColor)`, a real street lamp (set 60054).
   - Walls: `walls(list, { from, to, group, maxBrick })` lays brick walls with their doors and windows: running bond, interlocked corners, layer by layer round the building. Each wall in `list` is a run (`{ x, z, len, along, facing, color, openings, trim }`). Bands between storeys go between calls. See "Walls" in the parts catalog.
   - Stickers and prints: `sticker(part, face, art, { printed })` puts an SVG, or `{ text, color, bg }`, on a tile's top or a part's side. It's drawing only. `faceSize(part, face)` gives the art's size in LDU for its viewBox. See "Stickers and prints" in the parts catalog.
   - Bars, clips and hinges: `clipOn(host, () => part, { at, out })` joins a clip (`vClip`, `hClip`, `clipTile`) to a bar or handle (`bar`, `handlePlate`), or a `bar` into a clip or a 1x1 round brick's hollow stud. `hinged(host, () => part, angle)` puts a `hingeDual` on a `hingeSingle` (or the other way round) at any angle. Build the new part flat at (0, 0) on plate 0, as with `onSide`. Details and real-set examples are in the parts catalog.
   - Details: `fence` (railings), `roundPlate`, `roundBrick`, `roundTile` (1x1 or 2x2), `dish`, `jumper`, `grille`, `cheese` (31° slope, 2 plates), `grilleBrick`, `handlePlate`, `handleTile`, `doorRail`, `curvedBrick` (1x2, 4 plates tall), `cornerPlate`, `cornerSlope` (45° outer or inner corner, to turn a run of slopes round a corner). Their arguments are in the parts catalog.
   - x and z may be half studs, e.g. a 2x2 round tile or dish centred on one stud, or a part on a jumper plate. See "Half studs" in the parts catalog.
   - Studs on the side: `sideBrick(x, z, layer, dir, …)` and `bracket(x, z, yPlates, dir, …)` have studs facing `dir`; `onSide(host, col, row, () => tile(0, 0, 2, 1, 0, color, group))` stands any part up on them. See "Parts on side studs" in the parts catalog.
   - Vehicles: `vehicle(name, () => { … })` containing `cityCarBase(x, z, bodyColor, opts)` (a 12-long City car, as real sets build it) or `cityChassis(x, z, len, axleRows, bodyColor)` (any length, built from plates), then the body, then `wheels(axle, rimColor, group)`. Build it facing −z; `vehicle(name, build, { facing: '+x' })` then turns the whole car, e.g. to park it along a kerb.
   - `ldrawAt(origin, id, t, M, color)` places a part exactly as an official model does (position and rotation from its .mpd file), for joints quarter turns can't express.
   - `const BASE = { kind: 'baseplate', x, z, w, d, color }`
   - Optional: `const SCENERY = ['track', …]` lists groups (track, garden, road) to leave out of the review framing.

   Every helper returns its part. The first part of a free-standing piece is marked `.anchor = true` (a vehicle's wheel holders are anchors automatically); it may hover until the rest joins it. Parts drop into place from above, except parts on side studs, which come down 1 stud in front of the studs and slide on (e.g. `cityCarBase`'s lights and bumpers). The checker works out which from the studs. Set `.approach` (a unit vector, e.g. `[0, 0, -1]` = from the front) only to override it. **For any vehicle, read "Vehicles" in the parts catalog and start from `assets/examples/city-car.html`.**

   Generate repetitive structure with small loops, not hundreds of hand-typed lines; for building walls use `walls()`. Colors must be keys of `COLORS`; add a new one there if needed.
4. **Run the checker and fix every problem.** It tests the real LDraw shapes of the parts, not boxes, so its verdicts hold for any part, including ones you add. It catches:
   - parts that aren't real, and unknown colors
   - collisions: two parts' real surfaces crossing (touching is fine), or two parts with the same outline filling the same space (a plate where a tile already is). That covers tyres in bodywork, a steering wheel through the windscreen, a lens against the next part, and a stud pushing into an underside with no room for it
   - parts not connected to an earlier part, i.e. floating or a wrong build order. A part must have one of its studs held by an earlier part, or hold one of that part's studs. The checker finds studs in the LDraw files, so a tile, a curve or a slope's sloped face holds nothing
   - parts off the baseplate, and the same part placed twice in one spot
   - tyres that float or sink
   - a finished model that isn't one piece: every separate piece must be attached to the baseplate or stand on at least 3 wheels
   - a part whose path into place goes through an earlier part or the baseplate, e.g. a seat dropped in after the roof. Place it earlier. A part goes in along the studs that join it to earlier parts: down onto studs on top; onto side studs, down to 1 stud in front of them and then along them. The checker works this out and writes it into the page, and prints the parts that slide in sideways.

   It also warns (⚠, without failing) about **rare parts**: real parts that fewer than 2 of the 147 mined sets use, such as a 6x6 or 2x6 tile. Real sets cover surfaces with common parts (2x2 and 2x4 tiles, 1×N tiles), so swap a rare part for those. If it's really needed, say why at hand-over.

   It also prints a bill of materials and packs the parts' LDraw geometry into the page (it needs network access the first time a part is used). A page that hasn't been through the checker shows plain boxes. Don't show the user anything until it prints `✓ All checks passed`. If it reports "Model code threw: Identifier … has already been declared" or "The page script does not parse", your model reused a name the template already declares (e.g. `WHEELS`, `PLATE`, `parts`, `bar`, `pose`); rename your constant.
5. **Review it critically.** Passing the checker only means the model is buildable, not that it looks good.
   - **Capture.** Serve the folder in the background with `python3 -m http.server 8765 --directory <dir>`. If the port is taken, check whether a server is already serving that directory; otherwise use 8766, 8767, …. Open the page in the browser.
   - Use the `window.brickScene` hook: `seek(1e9)` (finished model), `hideUI()`, then `preset(name)` for each of `front34`, `front`, `side`, `rear34` and `top`. Each preset frames the model from a standard angle, leaving out `SCENERY` groups. Before capturing, move the mouse to the page's top-left corner (hover at 0,0) so the pointer stays out of the shots. For a close-up of one spot, `view(azimuth, elevation, distScale, [x, y, z])` (x, z in studs, y in plates), e.g. `view(225, 30, 0.4, [6, 18, 6])`.
   - Take a screenshot of each with `save_to_disk`, and copy the files to `<model dir>/review/<preset>.jpg`. Also check the console for errors.
   - **Judge each screenshot against this list.** Write down every failure. Don't stop at "it reads as a car".
     1. **Outline:** in `side` and `front`, does the outline match the real subject? Cars are low, with the wheels near the corners; a race car is a long, low wedge; a house has a gable. A boxy slab means the shape is wrong.
     2. **Exposed studs:** in `top` and `front34`, are there studs on surfaces that are smooth on the real object? Replace them with tiles.
     3. **Round things:** is anything that is round in reality (wheels, tyres, trunks) made of square bricks? Use the real round parts.
     4. **Hidden details:** are signature details (lights, grille, door, windows, logos) visible in `front34`, the default view? A detail you can only see from below or behind doesn't count.
     5. **Proportions:** wheel size against the body, door height against the wall, cabin against the hood. Real sets sit at classic minifig scale: a town car is 4–6 studs wide, a door 2 wide and 3–4 bricks tall.
     6. **Visual noise:** too many colours or tiny parts in one area. Real sets use clean blocks of colour.
     7. **Render problems:** gaps or see-through holes the checker can't judge (it tests that parts don't collide and are connected, not that the model looks closed).
     8. **From a picture (step 0):** render the model from the picture's viewpoint with `view(azimuth, elevation)`, save it as `review/picture-view.jpg`, and look at the two images together. Check each feature on the spec's list: is it there, recognisable, in the right place and colour? Is the outline in proportion: height against width, roof against walls? Fix the biggest difference first.
   - **Fix and recheck.** Fix every failure you can, then rerun the checker and recapture.
6. **Hand over.** Give the file path and the screenshot paths in `<model dir>/review/`. When building from a picture, also say what was simplified or dropped, and why. Name the official sets the design learned from (step 1). List the weaknesses you couldn't fix, and say why (e.g. "the catalog has no hinge yet"), and any rare part the checker warned about that you kept, with the reason. Invite feedback on the look, motion, build order and the model.

## Hard rules

- **Real parts, real geometry.** Every part is an official element drawn from its LDraw file. Never invent a part, a size, or a shape. A 3×3 *brick* doesn't exist (a 3×3 *plate* does). If the object is a real element in sets (a ladder, steering wheel, antenna, flag, tool), find it and add it by following "Adding a part" in the parts catalog. Build a shape from several parts only when no single real element exists.
- **Techniques come from real sets.** How special parts join (wheels, holders, mudguards) is copied from official set models, not guessed (the City axle is from set 4436). The models themselves are new designs.
- **Keep the LDraw credit.** The page shows "Part geometry: LDraw Parts Library, CC BY 4.0"; don't remove it.
- **Finish smooth surfaces with tiles.** Hoods, roofs, decks, floors and paths that are smooth on the real object get tiles, not exposed studs (see "Studs or tiles?" in the parts catalog). A model covered in studs looks unfinished.
- **Pieces are rigid.** No squash, stretch, scale or bounce on landing. Each part moves with easeOutCubic and changes position only, never rotation. Most parts drop straight down. Parts on side studs come down beside them and slide on along the studs (worked out by the checker), and wheels slide sideways onto their axle pin, as they're really fitted.
- **Round things use real round parts.** Never fake wheels with stacked bricks. Use the City axle.
- **Vehicles need arches, curves and smooth tops.** Tyres sit in mudguards; noses and hoods use `curve()`; cabins use the real windscreen and roof; other tops are tiled. A car built only from bricks, plates and 45° slopes looks like a stack of plates on casters.
- **Avoid plate sandwiches.** Don't build a vertical face from 3 or more stacked plates; use a brick (3 plates) or a taller part, so the sides don't look striped.
- **The camera stays where the user leaves it.** The auto-spin stops permanently when the user drags; the Spin button brings it back.
- **No washout.** Keep the low-specular material and light settings in the template: no clearcoat, roughness 0.42, envMapIntensity 0.45, key light 1.5, hemisphere 0.7, exposure 0.95. Lights are fixed to the world.

## Animation defaults

| Setting | Value |
|---|---|
| Stagger between parts | 0.08s |
| Drop duration | 0.5s, easeOutCubic |
| Lift height | 5 studs above the final position |
| Pause between groups | 0.4s |

## Build-order conventions

- Bottom up, layer by layer. Within a layer, go around the perimeter in one direction so the build visibly sweeps.
- Walls use running bond: alternate which walls own the corners each layer, and offset the first joint on odd layers.
- Main structure first, then details, then surroundings (garden, road, scenery). Use `group` to mark these sections.
