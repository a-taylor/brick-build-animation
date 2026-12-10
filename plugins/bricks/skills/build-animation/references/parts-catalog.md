# Real-parts catalog

Every part is an official LEGO element, drawn from its geometry in the [LDraw Parts Library](https://www.ldraw.org) (CC BY 4.0). Only these parts may appear in a model. The table mirrors `CATALOG` in the template, and the numbers are LDraw part numbers.

Sizes are `short x long` for bricks, plates and tiles. For slopes, ridges, curves and windscreens they are `width x run`, where run is the direction it descends or faces.

| Kind (helper) | Sizes → LDraw part | Notes |
|---|---|---|
| brick, 3 plates | 1x1 3005, 1x2 3004, 1x3 3622, 1x4 3010, 1x6 3009, 1x8 3008, 1x10 6111, 1x12 6112, 1x16 2465, 2x2 3003, 2x3 3002, 2x4 3001, 2x6 2456, 2x8 3007, 2x10 3006, 4x6 2356, 4x12 4202 | **No 3x3 brick.** |
| plate, 1 plate | 1x1 3024, 1x2 3023b, 1x3 3623, 1x4 3710, 1x6 3666, 1x8 3460, 1x10 4477, 1x12 60479, 2x2 3022, 2x3 3021, 2x4 3020, 2x6 3795, 2x8 3034, 2x10 3832, 2x12 2445, 2x16 4282, 3x3 11212, 4x4 3031, 4x6 3032, 4x8 3035, 4x10 3030, 4x12 3029, 6x6 3958, 6x8 3036, 6x10 3033, 6x12 3028, 6x14 3456, 6x16 3027, 6x24 3026, 8x8 41539, 8x16 92438 | |
| tile, 1 plate, no studs | 1x1 3070b, 1x2 3069b, 1x3 63864, 1x4 2431, 1x6 6636, 1x8 4162, 2x2 3068b, 2x3 26603, 2x4 87079, 2x6 69729, 6x6 10202 | Smooth top: nothing attaches on top. |
| slope, 45° | 1x2 3040b, 2x2 3039, 3x2 3038, 4x2 3037 | Studs on the back row only. |
| ridge, 45° double | 1x2 3044b, 2x2 3043, 3x2 3042, 4x2 3041 | No studs. |
| invslope, 45° inverted | 1x2 3665a, 2x2 3660a | `invslope(x, z, w, d, layer, dir, …)`, where `dir` is the way the thin end points. Its underside is cut away there, so it can overhang a tyre. Two studs on top. |
| curve, studless | run 2, 2 plates tall: 1x2 11477, 2x2 15068, 4x2 88930. Run 3–4, 3 plates tall: 1x3 50950, 1x4 61678, 2x3 24309, 2x4 93606 | `curve(x, z, 2, 4, y, '-z', …)` is 93606: 2 wide, curving down over 4 toward −z. These make vehicles and organic shapes look sleek, not stepped. They are hollow under their high end; `curve()` fills that recess with plates first (`{ fill: false }` if your own bricks fill it). |
| headlight | 1x1 4070 + lens 6141 (1x1 round plate) | `headlight(x, z, layer, dir, color, lensColor)`: a 1x1 brick (3 plates) with a stud on the face toward `dir`, carrying the lens. Use `transclear` for headlights, `transred` for tail lights and `transyellow` for indicators. The lens stands 0.2 stud proud, so keep the cell in front empty at that height. Stud on top as usual. |
| steering | 1x2 3829c01: steering wheel on a stand | `steering(x, z, y, dir, color)`: the stand's 1x2 base lies across the car (no studs on top), and `dir` is the way the driver faces. The black wheel reaches almost 6 plates above the base. It goes **under the windscreen**, rim just below the glass, as in set 4436. How far below the windscreen's bottom the base must be depends on the windscreen row it is under: back row 3 plates, middle row 5 plates (4436), front row 6 plates. The checker tests its real shape against the glass and everything else. |
| door | 1x4 60596: door frame 1x4x6, with door 60623 | `door(x, z, layer, facing, frameColor, doorColor)`: one part, 6 bricks tall, `facing` the way the door faces out. The door sits in the frame where real sets put it (31009, 31063, 5766, 5771). The frame stands on studs and has 2 studs on top, at its ends; the opening has nothing on top, so bridge it with a plate or bricks. |
| window | 1x2 60592: window frame 1x2x2, with glass 60601 | `windowFrame(x, z, layer, facing, frameColor, group, glassColor = 'glass')`: one part, 2 bricks tall. Stack two for a window as tall as the door's top (31009, 4996). 2 studs on top. Not called `window()`, which is the browser's. |
| roundplate, roundbrick, roundtile | plate 1x1 6141, 2x2 4032a; brick 1x1 3062b, 2x2 3941; tile 1x1 98138, 2x2 14769 | `roundPlate(x, z, y, color, group, size = 1)`, `roundBrick(x, z, layer, color, group, size = 1)`, `roundTile(x, z, y, color, group, size = 1)`; size 1 or 2. Lights, flowers, posts, lamps, columns, stools. The 2x2 round tile has a round stud below, so it can sit centred on one stud: a café table top on a 1x1 round brick (see half studs below). |
| fence | 1x4 30055: spindled fence, 2 bricks tall, 2 studs on top | `fence(x, z, w, d, y, color)`, w x d 4x1 or 1x4. Railings: black in front of town houses, as in 10218 Pet Shop (4 mined sets). Stands on studs; the checker sees its pins held. |
| dish | 2x2 4740: dome down, 1 stud on top | `dish(x, z, y, color)`. Sits on one stud, centred: on a 1x1 round brick or round plate at (sx, sz) it goes at `x = sx - 0.5, z = sz - 0.5` (31025, 31038 and 9 more sets). Lamp shades, hubcaps, tables. |
| antenna | 1x1 3957a: a bar 4 bricks tall with a rounded top | `antenna(x, z, y, color)`: 12 plates tall from its foot, a tube that goes on one stud (a 1x1 round plate in 4912 and 4955). Lamp posts, masts. |
| hingearm, hingedual (via `lampHead`) | 30552 locking hinge arm, 44302a 1x2 locking hinge plate | `lampHead(antennaPart, facing, color, lightColor)`: a street lamp's head on an antenna, exactly as in set 60054 (3179 is the same): the arm's axle hole on the antenna's tip, the hinge plate in its fingers tilted 20° up, a 1x4 tile on it and a 1x2 plate under the tile's end as the light. It reaches 3.3 studs toward `facing`, with the light about 22 plates above the antenna's foot. |
| jumper | 1x2 3794a: one stud in the middle | `jumper(x, z, w, d, y, color)`. What goes on its stud sits half a stud off the grid, e.g. `jumper(9, 24, 2, 1, 0, …)` then `roundBrick(9.5, 24, …)`. |
| outercorner, innercorner | 2x2 3045 (outer), 2x2 3046 (inner), 45°, a brick tall | `cornerSlope(x, z, layer, corner, color, group, inner = false)`, `corner` = the low corner, the way both slopes face (`'-x-z'`, `'-x+z'`, `'+x+z'`, `'+x-z'`). The outer one turns the corner of a run of slopes (an awning, a hipped roof) and has 1 stud, on the opposite high corner. The inner one has 3 studs in an L. |
| grille | 1x2 2412b: grille tile | `grille(x, z, w, d, y, color)`. A tile: nothing attaches on top. |
| cheese, 31° | 1x1 54200, 2x1 85984, 2 plates tall | `cheese(x, z, w, d, y, dir, color)`, `dir` = the way it slopes down; 1 deep. No studs. Lights, trim, noses. |
| grillebrick | 1x2 2877 | `grilleBrick(x, z, w, d, layer, dir, color)`: a brick with a grille on the face toward `dir`. |
| handleplate | 1x2 48336 | `handlePlate(x, z, w, d, y, dir, color)`: the handle sticks out 0.8 stud toward `dir`, level with the plate, so it must overhang open space (on the ground it hits the baseplate's studs). |
| handletile | 1x2 2432 | `handleTile(x, z, y, dir, color)`: a tile with a bar handle standing 3 plates above it (4 plates in all), leaning toward `dir`. Drawers, hatches, suitcases; its bar takes clips. Nothing attaches on top. The footprint follows `dir`. |
| doorrail | 1x2 32028 | `doorRail(x, z, y, dir, color)`: a plate with a rail along its long side toward `dir`, for sliding doors and shutters. The rail sticks out 0.45 stud at plate height, so put it on an edge with that side facing open space. The footprint follows `dir`. |
| curvedbrick | 1x2 6091 | `curvedBrick(x, z, y, dir, color)`: a 1x2 brick 4 plates tall at its high end, its top curving down along its length toward `dir`. Fenders, fronts of cars and trains. No studs on top. The footprint follows `dir`. |
| cornerplate | 2x2 2420: L of 3 studs | `cornerPlate(x, z, y, corner, color)`, `corner` = the cell where the L bends (`'-x-z'`, `'+x-z'`, `'+x+z'`, `'-x+z'`). |
| sidebrick | 1x4 30414: brick with 4 studs on one face | `sideBrick(x, z, layer, dir, color)`: studs face `dir`, in one row 0.5 stud below the top. Put parts on them with `onSide`. |
| bracket | 1x2 44728: 1x2 – 2x2 down | `bracket(x, z, y, dir, color)`: a 1x2 plate on top at plate `y`, with a 2x2 plate hanging 4 plates below it, studs facing `dir`, 0.2 stud outside the footprint. Put parts on them with `onSide`. |
| windscreen | 4x3 57783: 4 wide, 3 deep, 4 plates tall | `windscreen(x, z, y, dir, color)`, where `dir` is the way it faces. Two studs on the back corners carry the roof. |
| roof | 4x6 98281: car roof, curved on all four edges, 2 plates tall | `roof(x, z, y, along, color)`. Four studs in the middle (real cars leave them showing or fit a light bar). |
| baseplate | 8x16 3865, 16x16 3867, 16x32 3857, 32x32 3811, 48x48 4186 | Not animated; always present. |
| City car base (`cityCarBase`) | car base 52036, holders 6157, mudguards 50745, double inverted slopes 52501, brackets 52038, bumpers 93273, cheese slopes 54200, grille 2412b | Kinds `carbase`, `carbracket`, `dblinvslope` and `bumper` exist only through this helper, which places them exactly as sets 4200, 4436, 60001 and 60017 do. See "Vehicles". |
| City chassis (`cityChassis`, `wheels`) | holder 6157 + mudguard 50745 ×2 + rim 6014a with tyre 87697 ×2 per axle, plus plates and inverted slopes | Any length, built from plates (after set 4436). See "Vehicles". |

**Parts on side studs (`onSide`).** `onSide(host, col, row, () => tile(0, 0, 2, 1, 0, 'red'))` puts a part on a `sideBrick`'s or `bracket`'s studs. Build the part with its usual helper as if it lay flat at (0, 0) on plate 0; `onSide` stands it up against the face, its studs or top facing out. Studs are numbered as you see them facing the studs: col 0 on the left, row 0 at the top. So col 0 is the **+x end on a `'-z'` face**, the −x end on `'+z'`, the −z end on `'-x'` and the +z end on `'+x'`. The part's x runs along the studs and its z runs down the face, so `plate(0, 0, 1, 2, 0, …)` hangs one stud below the row, and a cheese with `dir '-z'` points up the face. This is how every mined set does it: a plate held on side studs sits exactly as it would on top studs, turned (`report joints --part 30414`). The part comes down beside the face, 1 stud out, and slides on, so keep that stud in front of the studs free while it goes on.

Transparent colors are fine for bricks and plates: `glass` for windows, and `transclear`, `transyellow`, `transred` and `transblue` for lights.

## Bars, clips and hinges
Besides studs, the checker joins parts by a bar (a bar, handle or antenna, or the pin under a 1xN part) in a hole or clip, and by locking hinges whose fingers share an axis. It reads bars, holes, clips and hinge fingers from the LDraw geometry (`fetch-ldraw.mjs --measure <part>` lists them). Collisions inside such a joint are allowed, because LDraw draws press fits without room.

| Kind (helper) | Part | Notes |
|---|---|---|
| bar (`bar`) | 30374 bar 4L (28 mined sets) | 4 studs (10 plates) long. Only via `clipOn`: in a clip, or in a 1x1 round brick's hollow stud. |
| vclip (`vClip(x, z, y, dir, color)`) | 4085c 1x1 plate with a vertical clip (34 sets) | The clip is on its `dir` side and holds an upright bar; turned by `clipOn`, it holds a bar any way. |
| hclip (`hClip(x, z, y, dir, color)`) | 6019 1x1 plate with a horizontal clip (33 sets) | The clip is on its `dir` side and holds a bar lying across that side, e.g. a handle (17 sets). |
| cliptile (`clipTile(x, z, y, dir, color)`) | 2555 1x1 tile with a clip on top (27 sets) | The bar lies along `dir`'s axis. |
| hingesingle, hingedual (`hingeSingle`, `hingeDual(x, z, y, dir, color)`) | 44301a and 44302a, 1x2 locking hinge plates (19 and 26 sets; together in 24) | A plate with one or two fingers on its `dir` end, beyond the footprint. Join them with `hinged`. |

`clipOn(host, () => part, opts)` joins the new part to the host, the way real sets clip things on:
- **A clip onto a bar or handle:** e.g. `clipOn(handlePlate(…), () => hClip(0, 0, 0, '-z', 'red'), { out: '-z' })`.
  - `opts.at`: studs along the bar where the clip goes (default the middle).
  - `opts.out`: the way the clip's body points from the bar (default away from the host).
  - The clip turns whichever way keeps its studs up; `opts.flip` takes the other way.
  - It comes on from its body side.
- **A bar into a clip or hole:** e.g. `clipOn(roundBrick(…), () => bar(0, 0, 0, 'black'), { out: 'up' })`.
  - `opts.out`: the way the bar runs out of the socket.
  - `opts.at`: studs from the bar's end to the socket (default 0.2, just the end).
  - It goes into a clip from the clip's open side, and into a hole along the hole.

`hinged(host, () => part, angle)` puts a hinge plate on the host's finger:
- **angle:** degrees from straight. At 0 the plate is in line with the host, pointing away from it; positive tips it up.
- **How it goes on:** it clicks on level from beyond the finger.
- **Example:** `hinged(hingeSingle(4, 6, 3, '+z', 'gray'), () => hingeDual(0, 0, 0, '-z', 'gray'), 45)`.

`lampHead` (above) uses the same joints at a real set's exact angle.

## Walls
`walls(list, { from, to, group, maxBrick })` lays brick walls from plate `from` up to plate `to` (a whole number of bricks). It goes one layer at a time across every wall, so the build sweeps round the building.

Each wall in `list` is a run 1 stud thick: `{ x, z, len, along: 'x' | 'z', facing, color, openings, trim, reverse, maxBrick }`.
- **Openings:** `{ at, kind, y, h }` leaves a hole from column `at`, from plate `y` for `h` plates, and places the real part at its first layer.
  - `'door'`: a 1x4x6 door frame with its door (`frame`, `door` colours). It is 4 wide and 18 plates tall.
  - `'window'`: 1x2x2 frames, stacked to fill `h` (6, 12, 18…), with `frame` and `glass` colours. It is 2 wide.
  - `'gap'`: just the hole, `w` wide.
- **Trim:** `{ cols: [a, b], y: [y0, y1], color }` gives bricks of another colour in those columns, for the layers starting at plates y0 ≤ y < y1: hoods over windows, quoins, stripes.
- **Bricks:** no joint sits on a joint in the layer below, and no 1x1 is left over where it can be avoided. Bricks run up to 1x`maxBrick` (default 4); 6 or 8 suits long plain walls.
- **Corners and junctions:** walls that share a column (a corner, or a party wall meeting a front) take turns to own it, layer by layer, so they interlock. A column that is an opening in either wall stays open.
- **`reverse`:** lays a wall from its far end, to keep the sweep going one way round.
- **Errors:** an opening that doesn't fit its wall, overlaps another opening, or is the wrong size throws a clear error.
- **Bands between storeys** go between calls, so they stay visible in the model: a plinth plate, a floor plate that sticks out as a cornice, a trim course. For example, from a terrace of town houses:
  ```js
  walls(WALLS, { from: 0, to: 12 });         // basement, with its window at 3
  band(12, …); band(13, …);                   // a two-plate white plinth, all round each house
  walls(WALLS, { from: 14, to: 32 });         // ground floor: doors at 14, windows at 20
  band(32, …);                                // hoods: 2xN plates sticking out over the door and window
  ```
- **Return value:** the parts it added, one array per wall.

## Stickers and prints
Real sets put names, signs and pictures on parts with a sticker sheet or a printed part. `sticker(part, face, art, opts)` draws one on a flat face. It returns the part, so it can wrap a helper.
- **`face`:** `'top'` or a side (`'-x'`, `'+x'`, `'-z'`, `'+z'`).
  - Use `'top'` only on a tile or round tile; on a part with studs, the studs would poke through.
  - Name the face as the part was built. A tile stood up by `onSide` keeps its sticker on `'top'`.
- **`art`:** an SVG string, or text as `{ text, color, bg, font, weight }`.
  - Text is fitted to the face; `'\n'` starts a new line.
  - Colours are palette names or CSS colours.
  - In SVG, use system fonts, `<defs>`/`<use>` for repeats, and no scripts, images or web links. The page must work offline, and the checker rejects these.
- **`opts.printed`:** fills the face edge to edge. Without it, the art is a sticker, 1 LDU in from the edges, and a little glossier.
- **Which way up:** the art's top points up on an upright face. On a level face it points away from the front (−z), with the width along the long side; `opts.up` changes that.
- **`faceSize(part, face, opts)`:** gives the art's `[W, H]` in LDU, so an SVG can use `viewBox="0 0 W H"`. Art of another shape is centred, not stretched.
- **Examples:**
  - A sign on a tile stood on side bricks: `onSide(sb, 0, 0, () => sticker(tile(0, 0, 8, 1, 0, 'white'), 'top', { text: 'CAFÉ', color: 'green' }))`.
  - A printed table top: `sticker(roundTile(x, z, 6, 'white', 'tables', 2), 'top', '<svg viewBox="0 0 40 40">…</svg>', { printed: true })`.
- **What the checker checks:** the face and the art, and that no part sits flush against the face and hides it. Otherwise a sticker is drawing only, and has no effect on fit or collisions.

## Half studs
x and z may be half studs (2.5, 23.5); sizes and heights stay whole. Real sets go off the grid with a jumper plate, or by centring a 2x2 round tile or dish on one stud. The checker still judges a half-stud part by its real geometry: off by half a stud the wrong way, it collides or floats.

## How common is a part?
Every catalog part is a real LEGO part, but some are rare in real sets. `assets/part-usage.json` says how many of the 147 mined sets use each part (`mine-omr.mjs usage` rebuilds it). The checker warns about any part in fewer than 2 of them. Rare catalog parts today:
- 2x6 tile 69729 and 6x6 tile 10202 (0 sets): cover surfaces with 2x4 and 2x2 tiles in staggered rows, plus 1×N tiles at the edges.
- 4x6 brick 2356 and 4x12 brick 4202 (0 sets): build with 2xN bricks.
- 3x2 ridge 3042 (0 sets) and 1x2 ridge 3044b (1 set): use the 2x2 and 4x2 ridges.
- 3x3 plate 11212 (1 set): the house's trees use it, and say why.
- 2x3 curve 24309 (1 set).

## Adding a part
0. Check how often real sets use it: look it up in `assets/part-usage.json`, or run `mine-omr.mjs report parts --top 400`. A part no mined set uses is probably the wrong choice, even if it exists.
1. Find the real part's LDraw number (library.ldraw.org, or BrickLink, which usually uses the same number). Then run `node scripts/fetch-ldraw.mjs --measure <number>`. It downloads the part with everything it references, prints its title, size and studs in LDU (20 per stud, 8 per plate, −y is up), shows where the top of its body is, and lists its bars, sockets (holes and clips a bar fits) and hinge fingers as the checker sees them.
2. If the part fits an existing kind (another brick, plate, tile, slope or curve size), add the size and number to that kind in `CATALOG`. Then check its orientation against the kind's convention:
   - bricks, plates and tiles have their long side along LDraw x;
   - slopes and curves descend toward −z;
   - curves are centred, with the origin on the top face, except the 2-plate curves, whose origin is on the bottom face (`BOTTOM_ORIGIN`).
3. A part with a new shape needs its own helper. Model it on `windscreen()`: give it its footprint, its height in plates and the quarter turn that faces it. No collision or stud rules are needed: the checker reads the part's shape and studs from its LDraw file. Then build a small test model that uses the part the way a real set does and run the checker on it. If a stud "pushes into" the new part where the real part has room for one, the LDraw underside is simplified; look at the part's file before trusting either.
4. Render the part on its own and compare it with a photo of the real part before using it in a model. In the browser, `brickScene.missingParts` must be empty. A part listed there failed to load, and the page draws it as a plain box. Assembled parts (LDraw "Shortcut" files such as 3829c01) load as several meshes; the template handles this.

## Vehicles
Real LEGO cars look like cars because of three things: **tyres flush inside wheel arches**, **curved bodywork**, and **smooth tops**. Wheels use the City axle, a technique copied from a real set, not invented. Start from `assets/examples/city-car.html`.

**A normal car (4 wide, about 13 long): use `cityCarBase`.** It is the base every mined City car shares (4200, 4436, 60001, 60017 and more). Its wheelbase is 8, the wheels sit near the ends, and its nose and tail are real brackets carrying lights. Call `const [front, rear] = cityCarBase(x, z, bodyColor, opts)`, which covers rows z … z+11, and build from there:
1. **Plates 1–5 come built:** base, holders, mudguards, a 6x1 double inverted slope down each side between the arches, a bracket at each end with a grille (front) or tile (rear) and a cheese-slope light in each corner, and a curved bumper below each.
   - `opts.front` / `opts.rear` take `{ lights, face }`: lights default to `transclear` at the front and `transred` at the back. Real sets also use `transyellow` headlights.
   - `opts.chassis` is the base and bracket colour (default black). `opts.bumper` defaults to the body colour.
2. **Interior:** in rows z+4 … z+7 the base has a 2x4 footwell down to plate 1. Put `plate(x + 1, z + 4, 2, 4, 1, …)` in it, then `steering(x + 1, z + 4, 2, '-z', …)` on that. This leaves room under the windscreen, as in 60017.
3. **Plates 5–7 (flush at plate 8, as in 60017):**
   - The side slopes are open in the middle, with a 1x4 plate inside at plate 4. Doors start right there: `brick(x, z + 4, 1, 4, L(5), …)` and the same at x + 3. Starting a door at plate 6 leaves a see-through slot.
   - The hood is curves straight on the bracket and mudguards: `curve(…, z, 1, 3, 6, '-z', …)` over rows z … z+2, which tops out at plate 9.
   - Two 1x4 plates across rows z+3 and z+8, at plates 6 and 7.
   - Two plates over the rear arch and tail.
4. **Body from plate 8:** `windscreen(x, z + 3, 8, '-z', …)`, side windows, pillars, and a `roof()` at plate 12.
5. **Wheels last.**

**Other lengths (race cars, long vans): `cityChassis`.** It builds the same layers from plates for any length.

`cityChassis`, for a 4-wide car facing −z:

Build the whole vehicle inside `vehicle('name', () => { … })`. Heights inside are whole plates in the car's own frame. Afterwards the car settles onto its tyres, because a real ride height is not a whole number of plates.

**Turning a vehicle.** Build it facing −z as usual, then pass `{ facing: '+x' }` (or `'-x'`, `'+z'`) as `vehicle()`'s third argument. The whole car turns about the middle of its body, so a 4x12 car built at rows z … z+11 ends up 12 long along x, still centred on the same point. Wheels slide on along their turned axles. Keep street lamps and other overhangs clear of the car's footprint: the settling takes the highest part above each tyre as the ground.

1. **Chassis:** `const [front, rear] = cityChassis(x, z, len, [frontRow, rearRow], bodyColor)`. Each axle takes a 4-row region starting at its row. Leave at least 2 rows before the front axle, 2 between the axles and 2 after the rear axle (the 14-long example uses rows `[2, 8]`). It builds plates 1–5, copying how set 4436 does it:
   - **Plates 1–2:** wheel holders, a 2-wide spine joining them, and solid 4-wide plates everywhere else. The underside is flush with the bottom of the arch legs, as on the real 2-plate car base. A car with only a spine has arches hanging below its body.
   - **Plates 3–5:** the 50745 mudguards. A mudguard is only a 2x2 block on the middle two rows of its arch, so both end rows of every arch are open. The tyre comes up into them, so a brick can't go there. Real sets fill them with **inverted slopes**, whose cut-away undersides clear the tyre. 4436 uses a 6x1 double inverted slope; `cityChassis` uses a 2x1 (3665a) on each side, with a black brick inside. The full end of each inverted slope takes the outer cell of the row next to the arch.
2. **Plates 3–5, the rest:** fill the cells outside the arches that the chassis left free. At each end that means the outermost row, with a `headlight()` brick in each corner and a brick between them, plus the middle of the next row. Between the axles, fill the middle columns. Everything is then flush at plate 6.
3. **Body:** from plate 6 up. Use curves for the hood (they fill their own hollow undersides), then a `windscreen()` whose bottom is flush with the hood top. Side windows are glass bricks, with C-pillars, and a `roof()` on top. Use `L(plates)` to start a brick at any plate height, e.g. `brick(0, 4, 4, 2, L(6), …)`.
4. **Interior:** a `steering()` wheel in the middle two columns, facing forward, under the windscreen. This needs a cabin floor well below the windscreen's bottom: 3 plates under its back row, or 5 under its middle row. Keep the floor low there, for example with plates instead of a brick between the axles. A wheel standing behind the windscreen sticks up above the glass.
5. **Wheels last**, as in the real instructions: `wheels(front, 'ltgray', 'wheels')`.

The tyres stick out 1 stud each side, so a 4-wide car is 6 wide at the wheels (minifig scale, like set 4436). Keep the body 4 wide and 12–16 long. Real City cars put the wheels near the ends: a wheelbase of 8 with about 3 studs of overhang at each end (see `references/real-sets.md`). `cityCarBase` matches this. `cityChassis` needs 2 rows before the front axle for its headlight bricks, so give it a long enough body.

Learning a new technique from a real set: LDraw's Official Model Repository (library.ldraw.org/omr/sets) has official sets as .mpd files that list every part with its exact position. Extract only the joints (how a part attaches) and turn them into a helper. Don't copy whole models.

## Studs or tiles?
Real sets finish surfaces that should look smooth with tiles: car hoods, decks and roofs, floors, paths, roads, counters, flat rooftops. A model covered in exposed studs looks unfinished.
- Tile a surface when the real object is smooth and nothing sits on it.
- Leave studs where something attaches, where the studded texture is the point (grass, baseplates), or where the surface is a slope's back row.
- Tile sizes are limited (no 3x3, no tiles longer than 8). Cover large areas with several tiles, staggering the seams like the bricks below.

## Building shapes that have no single part
First check that no real element exists: ladders, steering wheels, antennas, flags and tools are single parts in real sets. If one does, add it ("Adding a part") instead of building it.
- 3x3 block: a 3x3 plate, then three 1x3 bricks side by side.
- Rounded or tapering forms (tree canopies): step layers inward, e.g. a "plus" of one 1x3 brick plus two 1x1 bricks.
