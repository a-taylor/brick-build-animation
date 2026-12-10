# What real sets do

Findings from 141 official sets (every City and Creator 3-in-1 set in LDraw's Official Model Repository, plus early cars), mined with `scripts/mine-omr.mjs`. Use them for techniques and proportions. The models you build stay original.

## Asking the sets yourself
The mined data is in `research/omr/mined/`, and `research/omr/index.tsv` lists all 1,473 OMR sets. The research is optional and not shipped with the skill; run these from the folder that holds `research/`, or set `BRICKS_RESEARCH_DIR`:

| Question | Command |
|---|---|
| Which official sets are like my subject? Which are mined already? | `node <skill>/scripts/mine-omr.mjs find fire truck` |
| How do real sets attach part X? | `… report joints --part 4070` |
| Which studs-not-on-top techniques are common? | `… report sideways` (studs on the side or underside of their own part) |
| Which parts do sets in a theme use most? Which aren't in our catalog? | `… report parts --theme City` |
| How big are real vehicles? Wheelbase, overhangs, tyre? | `… report vehicles` (any report takes `--sets 4208,6643` to show just those sets) |
| Where does a clipped-on part sit on its holder (door in frame, glass in window)? | `… fit 60596 60623`: offset and rotation of the second part in the first's frame, counted over the downloaded sets |
| How is one real model put together, layer by layer? | `… layout 60017 "60017 - car.ldr"` (`report set 60017` names its objects) |
| Learn from more sets | `… fetch 4208 6643` or `… fetch --theme "Modular"`, then `… mine` |

Set numbers can be given with or without the `-1`. Objects are measured along their own axes, even when the set's scene turns them. A joint is printed in the base part's own LDraw frame (−y up, 20 LDU per stud, 8 per plate). It gives the held part's origin relative to the centre of the joining studs, its rotation, and where the stud is on the base part. The more sets a joint appears in, the more standard the technique.

## City cars (87697 / 6015 tyres)
Sets 4436, 4200, 60001, 60017, 7747, 7902 and 7942:

| Measure | Real sets |
|---|---|
| Width at the tyres | 6 studs (body 4) |
| Length | 12.8–14.7 studs |
| Wheelbase | **8 studs, in every one** |
| Overhang beyond each axle | 2.4–3.6 studs |
| Height, ground to top | 13–18 plates |
| Upward studs left showing | 8–17% |
| Colours | 8–13, with the top 3 covering 60–75% of parts |

The wheels sit near the ends of the body. Set 60017's car, from `layout`, built bottom up:
1. Car base 52036 (4x12, 2 plates). Its first and last 4 rows are the arches, which gives a wheelbase of 8. Holders 6157 sit under it, and a 0.8-stud curved bumper 93273 is on each end.
2. Mudguards 50745 on the arch rows. The inner arch ends on each side are covered by one 52501 (6x1 double inverted slope).
3. **Nose and tail:** a bracket 52038 (2x4 with front studs) on the end rows. On its front studs go a 1x2 grille tile 2412b in the middle and a 54200 cheese slope at each corner as the light: trans-clear at the front, trans-red at the back.
4. Hood: 50950 curves (3x1) side by side, then the windscreen 57783 behind them, and a steering wheel 3829c01 under it.

`cityCarBase()` in the template builds layers 1–3 exactly like this, and `assets/examples/city-car.html` is a car on it.

Bigger vehicles: vans and pickups are 7–8 wide and 14–20 long with wheelbases of 8–10. Trucks are about 9 × 21 with wheelbases of 11–14 and long rear overhangs (5–7).

## Lights and fronts
On a 4070 headlight brick's side stud, real sets use:

| Part | Sets |
|---|---|
| 6141 (1x1 round plate) | 19 |
| 54200 (cheese slope) | 9 |
| 3024 (1x1 plate) | 8 |
| 3023b (1x2 plate) | 5 |
| 98138 (round tile) | 1 |

The `headlight()` helper uses 6141, at the joint the sets use.

Other common fronts:
- Two 4070s side by side carrying one 1x2 grille tile 2412b or a 1x2 plate across both side studs (offset ±10 LDU, 4–5 sets).
- 1x1 clip-light plate 4081b with a 6141 (6 sets).

Common studs-not-on-top parts:
- brackets 52038, 2436a/b and 44728 (cheese slopes, tiles and grilles go on their side studs)
- brick 30414 (1x4 with side studs)
- 87609 (2x6 plate with side studs, carrying a 2x6 windscreen)

## Houses (Creator 3-in-1)
Nine houses and cabins (31009, 31063, 31153, 4954, 4956, 4996, 5766, 5771, 5891):
- **Doors:** 1x4x6 door frame 60596 with door 60623 (7 of 9 houses). Doors are 6 bricks tall.
- **Windows:** 60592 (1x2x2) and 60594 (1x4x3) frames with their glass 60601 and 57895, in 5 of 9. Glass bricks alone are rare.
- **Roofs:** 45° slopes 3039 (2x2), 3040b (2x1), 3037 (2x4), 3038 (2x3) and 4445 (2x8). Corners use 3046 (concave) and 3045 (convex) where two roof faces meet; ridges use 3041 and 3043.
- **Details:** round 1x1 bricks 3062b (all 9: posts, chimneys, lamps), grille tiles 2412b, lattice fence 3185, and arches 3659 and 3455 over openings.
- Size: Small Cottage 31009 is 16 × 22 studs and 46 plates tall to the chimney top; the large houses (4954, 4956, 5891) fill a 32 × 32 baseplate.

## Most-used parts not in the catalog yet
The next parts to add, in order of how many of the 147 mined sets use them (from `assets/part-usage.json`; `mine-omr.mjs usage` rebuilds it). Parts the catalog already has, under any kind, are left out. Rebuild this table when you add parts.

| Sets | Part | What it is (LDraw title) |
|---|---|---|
| 37 | 2540 | Plate 1 x 2 with Handle (the catalog's `handleplate` is the type 2 version, 48336) |
| 37 | 61409 | Slope Brick 18 2 x 1 x 0.667 Grille. LDraw marks this number obsolete: look up its current number on library.ldraw.org before adding it |
| 35 | 4488 | Plate 2 x 2 with 1 Wheel Pin |
| 34, 33 | 43723a, 43722a | Wing 2 x 3 Left, Right |
| 33 | 2654a | Dish 2 x 2 with Rim |
| 32 | 60478 | Plate 1 x 2 with Handle on End |
| 32 | 4081b | Plate 1 x 1 with Clip Light Type 2 |
| 30 | 4286 | Slope Brick 33 3 x 1 |
| 30 | 2436a | Bracket 1 x 2 - 1 x 4 with Square Corners |
| 29 | 4589 | Cone 1 x 1 |
| 28 | 6231 | Panel 1 x 1 x 1 Corner with Rounded Corners |
| 26 | 30413 | Panel 1 x 4 x 1 with Rounded Corners |
| 26 | 52031 | Slope Brick 45 4 x 6 x 0.667 Double Curved |
| 26 | 92280 | Plate 1 x 2 with Single Clip on Top |
| 26 | 41770a | Wing 2 x 4 Left |
| 25 | 4865a | Panel 1 x 2 x 1 with Square Corners |
| 24 | 3821, 3822 | Door 1 x 3 x 1 Right, Left |
| 24 | 4176 | Windscreen 2 x 6 x 2 |

Technic parts are as common (pins 2780, 43093, 3673 and 4274; bricks with holes 3700, 32000 and 6541) but sit mostly inside mechanisms. Add them only for a model that needs them.

## Caveats
- OMR files are made by hand and sometimes misplace parts by 1–2 LDU (6633 mounts its side plates 2 LDU off-centre). A joint seen in only one set may be a mistake.
- Parts that aren't in the official library yet are usually embedded in the set's .mpd file (4208's tyres, stickered variants). The miner reads them from there. Every part in the 143 mined sets resolves.
