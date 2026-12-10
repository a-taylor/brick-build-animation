#!/usr/bin/env node
// Validates the model in a build-animation HTML page made from the template, then packs the LDraw
// geometry of every part it uses into the page (downloading any part not cached yet).
// Usage: node check-model.mjs path/to/index.html
//
// Runs the page's CHECKABLE section (catalog + helpers + model) in a sandbox, then checks:
//   1. every part (and the baseplate) is a real part from CATALOG
//   2. sizes are whole studs/plates, x and z whole or half studs; colors exist; directions are valid
//   3. no two parts collide: their real LDraw surfaces must not cross (touching is fine), and no two
//      parts with the same outline fill the same space (they share walls, so no surfaces cross).
//      Crossings inside a bar, clip or hinge joint are allowed (LDraw draws press fits without room).
//   4. every part is connected to a part placed EARLIER: one of its studs is held by that part, or it
//      holds one of that part's studs, or a bar of one sits in a hole or clip of the other, or their
//      locking hinges share an axis (geometry.mjs joints), judged from the real geometry. Wheels must come after their
//      holder. Anchors (wheel holders, a free-standing piece's first part) are exempt.
//   5. ground-level parts sit on the baseplate
//   6. tyres touch the surface below them, and each separate piece is attached to the baseplate or
//      stands on at least 3 wheels
//   7. each part's path into place is clear (pathOffset in the template): it drops from LIFT above, or
//      comes down beside the side studs it goes onto and slides on,
//      without passing through any earlier part. Wheels slide onto their pin and are not tested.
// Warns (without failing) about parts real sets hardly use: fewer than 2 of the mined sets in
// assets/part-usage.json (written by mine-omr.mjs usage). Swap them for common parts, or say why.
// Prints a bill of materials. Exits 1 if any check fails.
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { join } from 'node:path';
import { closure, fetchParts, pack, copiedFromResearch, localText, ROOT } from './ldraw.mjs';
import { placePart, collide, grips, near, studAt, joints, inJoint, facePoints, nearSurface } from './geometry.mjs';

const file = process.argv[2];
if (!file) { console.error('usage: node check-model.mjs <index.html>'); process.exit(2); }
let html = readFileSync(file, 'utf8');

// The whole page script must parse: the sandbox below runs only the CHECKABLE section, so a name the
// model or a helper declares twice with the renderer (e.g. "pose") would otherwise only fail in the browser.
{
  const mod = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  if (mod) {
    const tmp = join(tmpdir(), `check-model-${process.pid}.mjs`);
    writeFileSync(tmp, mod[1]);
    try { execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' }); }
    catch (err) {
      const msg = String(err.stderr || err.message).split('\n').find(l => /Error/.test(l)) || 'syntax error';
      console.log(`✗ The page script does not parse: ${msg}. A name is probably declared twice; rename yours.`);
      process.exit(1);
    } finally { rmSync(tmp, { force: true }); }
  }
}
const section = html.match(/CHECKABLE:START[^\n]*\n([\s\S]*?)\/\/ ═+ CHECKABLE:END/);
if (!section) { console.error('No CHECKABLE:START … CHECKABLE:END section found.'); process.exit(2); }
const colorsSrc = html.match(/const COLORS = \{[\s\S]*?\n\};/);
const consts = ['PLATE', 'BRICK', 'LIFT'].map(n => html.match(new RegExp(`const ${n} = [^;]+;`))?.[0] ?? '').join('\n');

const sandbox = { console: { log() {}, warn() {}, error() {} } };
vm.createContext(sandbox);
try {
  vm.runInContext(`${consts}\n${colorsSrc ? colorsSrc[0] : 'const COLORS = null;'}\n${section[1]}
    globalThis.__out = { parts, BASE, COLORS, validatePart, partSizeKey, partBox, surfaceUnder, PLATE, vehicles, LIFT: typeof LIFT === 'number' ? LIFT : 5, pathOffset, SIDE_GAP };`,
    sandbox, { filename: 'model' });
} catch (e) {
  console.log(`✗ Model code threw: ${e.message}`); process.exit(1);
}
const { parts, BASE, COLORS, validatePart, partSizeKey, partBox, surfaceUnder, PLATE, vehicles, LIFT, pathOffset, SIDE_GAP } = sandbox.__out;
const EPS = 0.02;

const errors = [];
const fmt = v => (Number.isInteger(v) ? v : v.toFixed(2));
const label = (p, i) => `#${i} ${p.kind}${p.size ? ' ' + p.size : ` ${p.w}x${p.d}`} @(${fmt(p.x)},${fmt(p.z)},y${fmt(p.y)})${p.vehicle ? ' in ' + p.vehicle : ''}${p.color ? ' ' + p.color : ''}`;
const isInt = v => Number.isInteger(v);
const DIRS = ['+x', '-x', '+z', '-z'];

// 1 + 2: catalog, integers, colors, dirs
const baseErr = validatePart(BASE);
if (baseErr) errors.push(`baseplate: ${baseErr}`);
parts.forEach((p, i) => {
  const e = validatePart(p);
  if (e) errors.push(`${label(p, i)}: ${e}`);
  if (p.kind !== 'wheel')
    for (const k of ['y', 'w', 'd', 'h']) if (!isInt(p[k])) errors.push(`${label(p, i)}: ${k}=${p[k]} is not a whole number`);
  // x and z may be half studs: a part on a jumper plate, or a 2x2 round part centred on one stud
  if (p.kind !== 'wheel')
    for (const k of ['x', 'z']) if (!isInt(p[k] * 2)) errors.push(`${label(p, i)}: ${k}=${p[k]} is not a whole or half stud`);
  if (COLORS && !COLORS[p.color]) errors.push(`${label(p, i)}: unknown color "${p.color}"`);
  if (COLORS && p.kind === 'headlight' && !COLORS[p.lens]) errors.push(`${label(p, i)}: unknown lens color "${p.lens}"`);
  if (COLORS && p.kind === 'door' && !COLORS[p.door]) errors.push(`${label(p, i)}: unknown door color "${p.door}"`);
  if (COLORS && p.kind === 'window' && !COLORS[p.glass]) errors.push(`${label(p, i)}: unknown glass color "${p.glass}"`);
  if (COLORS && p.kind === 'wheel' && !COLORS[p.hub]) errors.push(`${label(p, i)}: unknown rim color "${p.hub}"`);
  if (['slope', 'invslope', 'curve', 'windscreen', 'headlight', 'steering', 'door', 'window', 'cheese', 'grillebrick', 'handleplate', 'handletile', 'doorrail', 'curvedbrick', 'sidebrick', 'bracket', 'vclip', 'hclip', 'cliptile', 'hingesingle', 'hingedual'].includes(p.kind) && !DIRS.includes(p.dir)) errors.push(`${label(p, i)}: bad dir "${p.dir}"`);
  if (p.kind === 'wheel' && !p.vehicle) errors.push(`${label(p, i)}: wheels must be built inside vehicle(name, () => { … })`);
  for (const s of p.stickers || []) {
    const bad = m => errors.push(`${label(p, i)}: sticker on '${s.face}': ${m}`);
    if (!s.local) { bad(`face must be 'top', '-x', '+x', '-z' or '+z'`); continue; }
    if (s.face === 'top' && !['tile', 'roundtile'].includes(p.kind)) bad(`only a tile or round tile has a smooth top; on a ${p.kind} the studs would poke through it`);
    if (typeof s.art === 'string') {
      const svg = s.art.trim();
      if (!/^(<\?xml[^>]*>\s*)?<svg\b/.test(svg) || !/<\/svg>$/.test(svg)) bad('art must be one <svg>…</svg>');
      if (/<script\b|<image\b|<foreignObject\b|(href|src)\s*=\s*["']\s*(https?:|\/\/)/i.test(svg)) bad('art may not have scripts, images or links (the page must work offline)');
      if (svg.length > 20000) bad(`art is ${Math.round(svg.length / 1024)} KB of SVG; keep it under 20 KB`);
    } else if (!s.art || typeof s.art.text !== 'string' || !s.art.text) bad('art must be an SVG string or { text, color, bg }');
  }
});

// 3–5: real geometry. Every part becomes its LDraw triangles in world LDU (scripts/geometry.mjs).
//   collisions: two parts' surfaces cross (touching is fine)
//   connections: a part's stud is held by another part's underside (or its own underside holds one),
//                found from the stud shapes in the LDraw files, so this works for any part
// The LDraw files must be cached first.
const ids = [...new Set([BASE, ...parts].flatMap(p => (p.ldraw || []).map(e => e.id)))].sort();
// The page's parts must all be in the skill's own cache: download any that no cache has yet, and copy
// any that only the research cache has (no network needed when everything is cached).
if (closure(ids).missing.length) console.log('Downloading LDraw parts not cached yet…');
{
  const { missing } = await fetchParts(ids);
  if (missing.length) { console.log(`✗ LDraw parts not found in the official library: ${missing.join(', ')}`); process.exit(1); }
  if (copiedFromResearch) console.log(`Copied ${copiedFromResearch} LDraw file(s) from the research cache into the skill.`);
}
const placed = parts.map(p => placePart(p.ldraw || []));
const basePlaced = placePart(BASE.ldraw || []);
const at = h => `near (${fmt(+(h[0] / 20).toFixed(1))}, ${fmt(+(h[2] / 20).toFixed(1))}) at plate ${fmt(+(h[1] / 8).toFixed(1))}`;

// Union-find over connections (BASE = index -1), to check the finished model is in one piece.
const parent = new Map();
const find = a => { while (parent.has(a) && parent.get(a) !== a) a = parent.get(a); return a; };
const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
const linked = parts.map(() => []);
const onBase = (x, z) => x >= BASE.x && x < BASE.x + BASE.w && z >= BASE.z && z < BASE.z + BASE.d;

const seenPlacement = new Map();
const sameSpace = new Set();          // "earlier,later" pairs already reported as filling one space
parts.forEach((p, i) => {
  const k = JSON.stringify((p.ldraw || []).map(e => [e.id, +e.x.toFixed(3), +e.y.toFixed(3), +e.z.toFixed(3), +(e.ry || 0).toFixed(3), +(e.rx || 0).toFixed(3), e.m ? e.m.join(',') : 0]));
  if (p.ldraw?.length && seenPlacement.has(k)) {
    errors.push(`${label(p, i)}: placed exactly on top of ${label(parts[seenPlacement.get(k)], seenPlacement.get(k))}`);
    sameSpace.add(`${seenPlacement.get(k)},${i}`);
  } else seenPlacement.set(k, i);
});
// Two parts with the same outline in the same place (a plate and a tile) share every wall, so no
// surfaces cross and the collision test can't see them. Same footprint and a height overlap of more
// than a stud (a part stacked on another overlaps it by exactly the 4 LDU of the studs) means they
// fill the same space.
const STUD_LDU = 4, TOL = 0.5;
const fillsSameSpace = (A, B) => ['0', '1', '4', '5'].every(a => Math.abs(A[a] - B[a]) < TOL) &&
  Math.min(A[3], B[3]) - Math.max(A[2], B[2]) > STUD_LDU + TOL;
// The way each part goes on, from the studs joining it to earlier parts: onto an earlier part's stud,
// it comes in along that stud's direction; with its own stud pushed into an earlier part, it comes from
// the opposite side. Votes per part: direction key → count.
const votes = parts.map(() => new Map());
const sub3 = (a, b) => a.map((v, k) => v - b[k]), dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const extend = (s, by) => { const u = unitV(sub3(s[1], s[0])); return [s[0].map((v, k) => v - u[k] * by), s[1].map((v, k) => v + u[k] * by)]; };
const mid3 = s => s[0].map((v, k) => (v + s[1][k]) / 2), unitV = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
const vote = (k, d, sign) => {
  const v = d.map(c => +(sign * c).toFixed(3) + 0);       // + 0 turns −0 into 0
  const key = v.join(','); votes[k].set(key, (votes[k].get(key) || 0) + 1);
};
for (let i = 0; i < parts.length; i++) {
  if (!parts[i].vehicle && near(placed[i], basePlaced)) {
    const g = grips(basePlaced, placed[i]);
    if (g.length) { union(i, -1); linked[i].push(-1); g.forEach(s => vote(i, s.d, 1)); }
  }
  for (let j = i + 1; j < parts.length; j++) {
    if (!near(placed[i], placed[j])) continue;
    if (!sameSpace.has(`${i},${j}`) && parts[i].kind !== 'wheel' && parts[j].kind !== 'wheel' && fillsSameSpace(placed[i].box, placed[j].box)) {
      errors.push(`${label(parts[j], j)}: fills the same space as ${label(parts[i], i)} (same footprint, and they overlap by more than a stud's height)`);
      sameSpace.add(`${i},${j}`);
    }
    const js = joints(placed[i], placed[j]);           // bars in holes or clips, hinges
    const h = collide(placed[i], placed[j], js.length ? q => inJoint(js, q) : null);
    if (h) {
      const si = studAt(placed[i], h), sj = studAt(placed[j], h);
      const why = si ? ` (a stud of #${i} pushes into #${j}, which has no room for it there)` : sj ? ` (a stud of #${j} pushes into #${i}, which has no room for it there)` : '';
      errors.push(`${label(parts[j], j)}: collides with ${label(parts[i], i)} ${at(h)}${why}`);
    }
    const gi = grips(placed[i], placed[j]), gj = grips(placed[j], placed[i]);   // i's studs held by j; j's held by i
    if (gi.length || gj.length || js.length) { union(i, j); linked[i].push(j); linked[j].push(i); }
    gi.forEach(s => vote(j, s.d, 1));                     // j (the later part) goes onto i's stud
    gj.forEach(s => vote(j, s.d, -1));                    // j's own stud goes into i
    // A bar joint: j moves along the bar. With the bar, it pulls the bar back out of the hole; with the
    // hole or clip, it slides off the bar's nearer end. A hinge gives no direction (set .approach).
    for (const k of js) if (k.kind === 'bar') {
      const u = unitV(sub3(k.bar[1], k.bar[0])), bm = mid3(k.bar), sm = mid3(k.socket);
      const away = Math.sign(dot3(sub3(k.barOf === 'B' ? bm : sm, k.barOf === 'B' ? sm : bm), u)) || 1;
      vote(j, u.map(c => Math.round(c * away)), 1);
    }
  }
}
// The approach: set by hand (.approach), else the most-voted direction, else straight down from above.
const UP = [0, 1, 0];
const derived = votes.map(m => (m.size ? [...m].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number) : null));
const approach = parts.map((p, i) => p.approach || derived[i] || UP);
// 7: the path into place. The part is tested every 0.1 stud (2 LDU, under a stud's 4 LDU height) from
// its final position back along its whole path (pathOffset), against every earlier part and the baseplate.
const STEP = 0.1;
parts.forEach((p, i) => {
  if (p.kind === 'wheel' || !p.ldraw?.length) return;
  const a = approach[i];
  const blocked = new Set();
  const sideways = Math.abs(a[1]) <= 0.5, total = LIFT + (sideways ? SIDE_GAP : 0);   // path length
  for (let k = 1; k * STEP <= total + 1e-9; k++) {
    const s = k * STEP, [ox, oy, oz] = pathOffset(a, s / total, LIFT);
    const moved = placePart(p.ldraw.map(e => ({ ...e, x: e.x + ox, y: e.y + oy, z: e.z + oz })));
    for (let j = -1; j < i; j++) {
      const other = j < 0 ? basePlaced : placed[j];
      if (blocked.has(j) || sameSpace.has(`${j},${i}`) || (j >= 0 && parts[j].kind === 'wheel') || !near(moved, other)) continue;
      let h = collide(moved, other);
      if (h) {
        // Going on along a joint: a bar slides the whole length of the bar, a hinge clicks onto its
        // finger. Crossings there are the joint itself, judged at the final position.
        const js = joints(placed[i], other).map(k => k.kind === 'bar' ? { ...k, seg: extend(k.bar, 8) } : k);
        if (js.length) h = collide(moved, other, q => inJoint(js, q));
      }
      if (!h) continue;
      blocked.add(j);
      const how = a.join() === UP.join() ? 'dropping in from above' : !sideways ? `moving in along [${a.join(', ')}]`
        : `coming down ${SIDE_GAP} stud out and sliding on along [${a.join(', ')}]${p.approach ? '' : ' (the direction of the studs it goes onto)'}`;
      errors.push(`${label(p, i)}: passes through ${j < 0 ? 'the baseplate' : label(parts[j], j)} while ${how}, ${s.toFixed(1)} studs along its path, ${at(h)}. Place it before that part, or set .approach to the way it really goes on`);
    }
  }
});

parts.forEach((p, i) => {
  if (p.kind === 'wheel' || p.kind === 'mudguard') {
    const hi = parts.indexOf(p.holder);
    if (hi < 0 || hi > i) errors.push(`${label(p, i)}: must come after its wheel holder`);
    else if (p.kind === 'wheel') { union(i, hi); return; }          // held on the holder's pin, not by studs
  }
  if (!p.vehicle) {
    if (p.y < 0) errors.push(`${label(p, i)}: below the baseplate`);
    else if (p.y === 0) for (let a = 0; a < p.w; a++) for (let b = 0; b < p.d; b++)
      if (!onBase(p.x + a, p.z + b)) { errors.push(`${label(p, i)}: hangs off the baseplate`); a = p.w; break; }
  }
  if (!p.anchor && !linked[i].some(j => j < i))
    errors.push(`${label(p, i)}: not connected to any earlier part (no stud of it is held by an earlier part, it holds none of theirs, and no bar, clip or hinge joins them: floating, or wrong build order; a free-standing piece's first part needs .anchor = true)`);
});

// Stickers must face open air: a part flush against the face would hide it.
parts.forEach((p, i) => {
  for (const s of p.stickers || []) {
    if (!s.local || !p.ldraw?.length) continue;
    const pts = facePoints(p.ldraw[0], s.local);
    const P = { box: [0, 1, 2].flatMap(a => [Math.min(...pts.map(q => q[a])) - 2, Math.max(...pts.map(q => q[a])) + 2]) };
    for (const [j, Q] of [...placed.map((Q, j) => [j, Q]), [-1, basePlaced]]) {
      if (j === i || !near(P, Q, 0)) continue;
      const hidden = pts.filter(q => nearSurface(Q, q, 1.5)).length;
      if (hidden * 2 >= pts.length) {
        errors.push(`${label(p, i)}: its sticker on '${s.face}' is hidden by ${j < 0 ? 'the baseplate' : label(parts[j], j)}, flush against that face`);
        break;
      }
    }
  }
});

// 6: tyres on the ground
const grounded = new Map();   // component root → wheels touching the surface
parts.forEach((p, i) => {
  if (p.kind !== 'wheel') return;
  const bottom = partBox(p)[2];
  const surface = surfaceUnder(p.cx, p.cz);      // stud tops (or tile tops) under the tyre
  if (bottom < -EPS) errors.push(`${label(p, i)}: tyre sinks below the baseplate`);
  else if (Math.abs(bottom - surface) <= EPS) { const r = find(i); grounded.set(r, (grounded.get(r) || 0) + 1); }
  else if (surface !== -Infinity) errors.push(`${label(p, i)}: tyre floats ${(bottom - surface).toFixed(2)} above the surface (the ground under this vehicle is uneven)`);
  else errors.push(`${label(p, i)}: tyre is off the baseplate`);
});

// Every finished piece must be attached to the baseplate, or stand on at least 3 wheels.
const comps = new Map();
parts.forEach((p, i) => { const r = find(i); if (!comps.has(r)) comps.set(r, []); comps.get(r).push(i); });
const baseRoot = find(-1);
for (const [r, members] of comps) {
  if (r === baseRoot) continue;
  const g = grounded.get(r) || 0;
  if (g >= 3) continue;
  const what = members.slice(0, 3).map(i => label(parts[i], i)).join('; ') + (members.length > 3 ? `; +${members.length - 3} more` : '');
  errors.push(`${members.length} part(s) form a separate piece that isn't attached to the rest and stands on ${g} wheel(s) (needs 3+): ${what}`);
}

// Bill of materials
const bom = new Map();
for (const p of parts) {
  const ids = (p.ldraw || []).map(e => e.id).join('+');
  const k = `${p.kind} ${partSizeKey(p)} (${ids}) ${p.color}${p.kind === 'wheel' ? ' / ' + p.hub + ' rim' : ''}`;
  bom.set(k, (bom.get(k) || 0) + 1);
}
console.log(`Parts: ${parts.length} on a ${BASE.w}x${BASE.d} baseplate${vehicles.length ? `; vehicles: ${vehicles.map(v => `${v.name} (ride height +${(v.lift / PLATE).toFixed(2)} plates)`).join(', ')}` : ''}`);
for (const [k, n] of [...bom].sort()) console.log(`  ${String(n).padStart(3)} × ${k}`);

// Pack the LDraw geometry of every part used into the page.
{
  // Approaches the page can't work out itself (it has no stud geometry): every part that doesn't drop
  // straight down and has no .approach of its own. Keyed by part index; n guards against a stale block.
  const sideways = {};
  parts.forEach((p, i) => { if (!p.approach && p.kind !== 'wheel' && derived[i] && derived[i].join() !== UP.join()) sideways[i] = derived[i]; });
  const block = `<!-- LDRAW-PARTS:START (written by scripts/check-model.mjs; do not edit) -->\n<script type="text/plain" id="ldraw-parts">\n${pack(ids)}\n</script>\n<script type="application/json" id="ldraw-approach">${JSON.stringify({ n: parts.length, approach: sideways })}</script>\n<!-- LDRAW-PARTS:END -->`;
  const re = /<!-- LDRAW-PARTS:START[\s\S]*?LDRAW-PARTS:END -->/;
  if (!re.test(html)) errors.push('No LDRAW-PARTS:START … LDRAW-PARTS:END block in the page (it comes from the template, just before </body>)');
  else {
    html = html.replace(re, () => block);
    writeFileSync(file, html);
    console.log(`\nPacked ${ids.length} LDraw parts into the page (${Math.round(Buffer.byteLength(block) / 1024)} KB).`);
    const slid = Object.keys(sideways).map(i => `#${i} ${parts[i].kind} [${sideways[i].join(', ')}]`);
    if (slid.length) console.log(`Slide in along their studs: ${slid.join('; ')}`);
  }
}

// Rare parts: real, but hardly used in real sets (part-usage.json). A warning, not an error.
const usageFile = join(ROOT, '..', 'part-usage.json');
if (existsSync(usageFile)) {
  const usage = JSON.parse(readFileSync(usageFile, 'utf8'));
  const base = id => id.replace(/^(\d+)[a-z]$/, '$1');          // 3068, 3068a, 3068b: one part, other moulds
  const byBase = new Map();
  for (const [id, n] of Object.entries(usage.parts)) byBase.set(base(id), (byBase.get(base(id)) || 0) + n);
  const sets = id => usage.parts[id] ?? byBase.get(base(id)) ?? 0;
  const users = new Map();
  parts.forEach((p, i) => { for (const e of p.ldraw || []) if (sets(e.id) < 2) users.set(e.id, [...(users.get(e.id) || []), i]); });
  const title = id => ((localText(id + '.dat') || '').split('\n').find(l => /^0\s+(?!!|\/\/|Name:|Author:|BFC\b)\S/.test(l)) || '').replace(/^0\s*/, '').replace(/\s+/g, ' ').trim();
  if (users.size) {
    console.log(`\n${users.size} rare part(s): real, but hardly used in real sets. Swap each for parts real sets use, or say at hand-over why it's needed:`);
    for (const [id, idx] of users) {
      const at = [...new Set(idx)];
      console.log(`  ⚠ ${id} ${title(id)}: in ${sets(id)} of ${usage.sets} mined sets; used by ${at.slice(0, 6).map(i => '#' + i).join(', ')}${at.length > 6 ? ` and ${at.length - 6} more` : ''}`);
    }
  }
}

if (errors.length) {
  console.log(`\n${errors.length} problem(s):`);
  for (const e of errors) console.log('  ✗ ' + e);
  process.exit(1);
}
console.log('\n✓ All checks passed');
