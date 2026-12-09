#!/usr/bin/env node
// Learns building techniques and proportions from official LEGO sets in LDraw's Official Model
// Repository (OMR), using the checker's exact geometry (scripts/geometry.mjs).
//
//   node mine-omr.mjs find <words…>
//       search the OMR index by set name, theme or number; shows which sets are already mined
//   node mine-omr.mjs fetch <set number…> | --theme "<text>" [--limit N]
//       download the sets' main models into research/omr/ and their parts into the LDraw cache
//   node mine-omr.mjs mine [set number…]
//       analyse downloaded sets (default: all) into research/omr/mined/<set>.json
//   node mine-omr.mjs report <what> [--theme "<text>"] [--sets <n,n,…>] [--part <id>]
//       what = parts | joints | sideways | objects | vehicles | set <number>
//       joints include bars in holes or clips and locking hinges (stud bar / hinge), not only studs
//   node mine-omr.mjs fit <part A> <part B>
//       where B sits in A's frame when no studs join them (a door in its frame, glass in a window)
//   node mine-omr.mjs usage
//       write assets/part-usage.json: for every part, how many mined sets use it. The checker warns
//       about parts real sets hardly use (it reads this file, so the skill works without research/)
//   node mine-omr.mjs layout <set number> "<object name>"
//       every part of one object (e.g. "60017 - car.ldr"), bottom up: plate level, studs from the
//       front-left corner, size, title and LDraw colour. For seeing how a real model is put together.
//
// $BRICKS_RESEARCH_DIR/omr/index.tsv (default ./research/omr) lists every OMR set (id, number, name, theme, year).
// A "joint" is one stud connection between two parts: part B's position and rotation in part A's
// own LDraw frame (A = the part that comes first in the file, as in the instructions). The same
// joint in many sets is a real technique. "Sideways" joints are those whose stud does not point up
// (studs-not-on-top building). Models are original designs; mine techniques, never copy a model.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { placePart, grips, near, joints as nonStudJoints } from './geometry.mjs';
import { fetchParts, closure, localText, norm, registerEmbedded, useResearchCache, RESEARCH_DIR } from './ldraw.mjs';
useResearchCache();          // parts fetched for the sets go to $BRICKS_RESEARCH_DIR/ldraw, not into the model cache

const HERE = dirname(fileURLToPath(import.meta.url));
const RESEARCH = join(RESEARCH_DIR, 'omr');                 // $BRICKS_RESEARCH_DIR/omr, default ./research/omr
const MINED = join(RESEARCH, 'mined');
const OMR = 'https://library.ldraw.org';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const curl = url => execFileSync('curl', ['-s', '-L', '--max-time', '120', url], { encoding: 'utf8', maxBuffer: 1 << 28 });

let indexRows = null;
function index() {
  if (indexRows) return indexRows;
  if (!existsSync(join(RESEARCH, 'index.tsv'))) {
    console.log(`No OMR index at ${join(RESEARCH, 'index.tsv')}. Set BRICKS_RESEARCH_DIR to a research folder (or run from the folder that holds research/); without it, use references/real-sets.md.`);
    process.exit(1);
  }
  const rows = readFileSync(join(RESEARCH, 'index.tsv'), 'utf8').trim().split('\n').slice(1).map(l => l.split('\t'));
  return (indexRows = rows.map(([id, number, name, theme, year]) => ({ id, number, name, theme, year })));
}
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const positional = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const byTheme = (sets, t) => (t ? sets.filter(s => s.theme.toLowerCase().includes(t.toLowerCase())) : sets);
// "1702" or "1702-1" → the set number as the index and the file names have it ("1702-1").
const setNumber = n => (index().some(s => s.number === n) ? n : index().some(s => s.number === `${n}-1`) ? `${n}-1` : n);
const optSets = () => (opt('--sets') ? opt('--sets').split(',').map(s => setNumber(s.trim())) : null);

// ── fetch ────────────────────────────────────────────────────────────
async function fetchSets() {
  if (positional.length < 2 && !opt('--theme')) { console.log('fetch which sets? fetch <set number…> or fetch --theme "<text>" (find <words> lists sets)'); return; }
  let sets = index();
  sets = positional.length > 1 ? sets.filter(s => positional.slice(1).includes(s.number) || positional.slice(1).includes(s.number.replace(/-1$/, ''))) : byTheme(sets, opt('--theme'));
  if (opt('--limit')) sets = sets.slice(0, +opt('--limit'));
  for (const s of sets) {
    const file = join(RESEARCH, `${s.number}.mpd`);
    if (!existsSync(file)) {
      const page = curl(`${OMR}/omr/sets/${s.id}`);
      const links = [...new Set([...page.matchAll(/(\/media\/omr_models\/\d+\/[^"?]+\.mpd)/g)].map(m => m[1]))];
      // the main model is named after the set; alternates have a suffix (e.g. "_B-Model")
      const main = links.find(l => l.endsWith(`/${s.number}.mpd`)) || links[0];
      await sleep(1000);
      if (!main) { console.log(`${s.number} ${s.name}: no .mpd`); continue; }
      writeFileSync(file, curl(OMR + main));
      await sleep(1000);
    }
    const ids = partIds(loadMpd(file));
    // The library files still missing: uncached parts, and the primitives that embedded parts use.
    const need = [...new Set(ids.flatMap(id => closure([id]).missing))];
    process.stdout.write(`${s.number} ${s.name} (${s.theme}): ${ids.length} distinct parts, ${need.length} files to download…`);
    const { missing } = need.length ? await fetchParts(need) : { missing: [] };
    console.log(missing.length ? ` not in the library: ${missing.length}` : ' ok');
  }
}

// ── MPD → placed parts ───────────────────────────────────────────────
function parseMpd(text) {
  text = text.replace(/\r/g, '');
  const files = new Map();
  let cur = null, first = null;
  for (const line of text.split('\n')) {
    const m = line.match(/^0\s+FILE\s+(.+?)\s*$/);
    if (m) { cur = []; files.set(m[1].toLowerCase(), cur); first ??= m[1].toLowerCase(); continue; }
    if (/^0\s+NOFILE/.test(line)) { cur = null; continue; }
    if (cur) cur.push(line); else if (!first) { first = '__single__'; cur = []; files.set(first, cur); cur.push(line); }
  }
  return { files, main: first };
}
const ref = f => f.slice(14).join(' ');
// Every part with its world placement in LDraw coordinates. `object` = the top-level submodel it
// belongs to (a car, a building, a minifig), so proportions can be measured per object.
function flatten({ files, main }) {
  const out = [];
  const apply = (M, t, p) => [0, 1, 2].map(i => M[i * 3] * p[0] + M[i * 3 + 1] * p[1] + M[i * 3 + 2] * p[2] + t[i]);
  const mul = (A, B) => { const C = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]); return C; };
  // M, t: placement in the whole scene (joints between objects, e.g. a minifig in a car, need this).
  // LM, lt: placement for measuring the object. When the scene only turns an object about the vertical
  // (4208's truck stands at 40°), it is measured in its own frame, along its own axes. When the scene
  // tilts it (sub-assemblies built lying down, like 31037's rope), it is measured as it stands.
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const walk = (name, M, t, color, object, depth, LM, lt, own) => {
    for (const line of files.get(name) || []) {
      const f = line.trim().split(/\s+/);
      if (f[0] !== '1') continue;
      const n = f.slice(2, 14).map(Number), r = ref(f).toLowerCase(), c = f[1] === '16' ? color : f[1];
      const M2 = mul(M, n.slice(3, 12)), t2 = apply(M, t, n.slice(0, 3));
      const LM2 = mul(LM, n.slice(3, 12)), lt2 = apply(LM, lt, n.slice(0, 3));
      if (files.has(r) && !isEmbeddedPart(files.get(r))) {
        const turnOnly = Math.abs(n[7] - 1) < 1e-3;                 // the object's placement keeps its up axis
        if (depth === 0) walk(r, M2, t2, c, r, 1, turnOnly ? I : M2, turnOnly ? [0, 0, 0] : t2, turnOnly);
        else walk(r, M2, t2, c, object, depth + 1, LM2, lt2, own);
      } else out.push({ id: resolveMoved(norm(r).replace(/\.dat$/, '')), color: c, M: M2, t: t2, LM: own ? LM2 : M2, lt: own ? lt2 : t2, object });
    }
  };
  walk(main, I, [0, 0, 0], '16', main, 0, I, [0, 0, 0], true);
  return out;
}
// "~Moved to 3023b": LDraw keeps the old number as a file that only references the new one.
function resolveMoved(id) {
  for (let k = 0; k < 5; k++) {
    const t = localText(id + '.dat');
    const m = t && /^0\s+~Moved to\s+(\S+)/.test(t) && t.match(/^1\s+(?:\S+\s+){13}(\S+)\s*$/m);
    if (!m) return id;
    id = norm(m[1]).replace(/\.dat$/, '');
  }
  return id;
}
const isEmbeddedPart = lines => lines.some(l => /^0\s+!LDRAW_ORG\s+\S*(Part|Subpart|Primitive|Shortcut)/i.test(l));
// Reads a set's .mpd and registers the parts embedded in it (unofficial parts, such as 4208's tyres),
// so they resolve like library parts. Without this they were dropped, with every joint they take part in.
function loadMpd(file) {
  const mpd = parseMpd(readFileSync(file, 'utf8'));
  for (const [name, lines] of mpd.files) if (isEmbeddedPart(lines)) registerEmbedded(name, lines.join('\n'));
  return mpd;
}
const partIds = mpd => [...new Set(flatten(mpd).map(p => p.id))];

// ── mine ─────────────────────────────────────────────────────────────
const titleCache = new Map();
export function title(id) {
  // The title is the first comment line, skipping meta lines that editors put first in embedded parts
  // (4208's tyre starts with "0 !LEOCAD …").
  if (!titleCache.has(id)) {
    const line = (localText(id + '.dat') || '').split('\n').find(l => /^0\s+(?!!|\/\/|Name:|Author:|BFC\b)\S/.test(l)) || '';
    titleCache.set(id, line.replace(/^0\s*/, '').trim());
  }
  return titleCache.get(id);
}
const category = id => { const t = title(id).replace(/^[~=_|]+/, ''); return t.split(/\s+/)[0] || '?'; };
const isMinifig = id => /^(Minifig|Torso|Hips|Legs|Hair|Hat|Helmet|Animal)\b/i.test(title(id).replace(/^[~=_|]+/, ''));
const isTyre = id => /^Tyre/i.test(title(id));
const r1 = v => Math.round(v * 10) / 10;

// B relative to base part A, in A's own frame: rotation AᵀB, and the offset of B's origin from
// `at` (the centre of the studs that join them), so the same technique on any studs gives one key.
function relative(A, B, at) {
  const MT = [A.M[0], A.M[3], A.M[6], A.M[1], A.M[4], A.M[7], A.M[2], A.M[5], A.M[8]];
  const d = [0, 1, 2].map(i => MT[i * 3] * (B.t[0] - at[0]) + MT[i * 3 + 1] * (B.t[1] - at[1]) + MT[i * 3 + 2] * (B.t[2] - at[2]));
  const R = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R.push(MT[i * 3] * B.M[j] + MT[i * 3 + 1] * B.M[3 + j] + MT[i * 3 + 2] * B.M[6 + j]);
  const axisAligned = R.every(v => Math.abs(v - Math.round(v)) < 0.02);
  return { d: d.map(v => Math.round(v) + 0), R: axisAligned ? R.map(v => Math.round(v) + 0) : R.map(v => r1(v) + 0), angled: !axisAligned };
}

function mineSet(number) {
  const file = join(RESEARCH, `${number}.mpd`);
  const all = flatten(loadMpd(file));
  const missing = [...new Set(all.map(p => p.id).filter(id => closure([id]).missing.length))];
  const parts = all.filter(p => !missing.includes(p.id));
  parts.forEach(p => { p.P = placePart([{ id: p.id, M: p.M, t: p.t }]); });
  const joints = [], held = parts.map(p => new Set());
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const A = parts[i], B = parts[j];
    if (isMinifig(A.id) || isMinifig(B.id) || !near(A.P, B.P)) continue;
    const gAB = grips(A.P, B.P), gBA = grips(B.P, A.P);          // A's studs held by B, B's by A
    if (!gAB.length && !gBA.length) {
      // not studs: a bar in a hole or clip, or a hinge. base = the part with the bar (for a hinge, the
      // earlier part); `at` = the middle of the joint's axis. dir 'bar' or 'hinge'.
      const js = nonStudJoints(A.P, B.P);
      if (!js.length) continue;
      const k = js[0], [base, other, order] = k.kind === 'bar' && k.barOf === 'B' ? [B, A, 'before'] : [A, B, 'after'];
      const at = [0, 1, 2].map(i => (k.seg[0][i] + k.seg[1][i]) / 2);
      joints.push({ a: base.id, b: other.id, ...relative(base, other, at), studs: 0, dir: k.kind, world: k.kind, order });
      continue;
    }
    gAB.forEach(s => held[i].add(s)); gBA.forEach(s => held[j].add(s));
    // base = the part whose studs are held (if both, the one with more); the stud direction is in
    // world terms (LDraw −y is up): 'side' and 'down' are studs-not-on-top techniques
    const [base, other, ss, order] = gAB.length >= gBA.length ? [A, B, gAB, 'after'] : [B, A, gBA, 'before'];
    const at = [0, 1, 2].map(k => ss.reduce((a, s) => a + s.tip[k], 0) / ss.length);
    // dir: where the stud is on the base part itself (its own −y = 'up'). 'side' and 'down' are the
    // studs-not-on-top techniques; `world` says where it points in the finished model.
    const s = ss[0], M = base.M, ld = [0, 1, 2].map(i => M[i] * s.d[0] + M[3 + i] * s.d[1] + M[6 + i] * s.d[2]);
    const name = v => (v[1] < -0.9 ? 'up' : v[1] > 0.9 ? 'down' : 'side');
    // order: whether the held part comes after the base in the file (built on it) or before (the base hangs under it)
    joints.push({ a: base.id, b: other.id, ...relative(base, other, at), studs: ss.length, dir: name(ld), world: name(s.d), order });
  }
  // objects (top-level submodels): size, wheels, colours, exposed studs
  const objects = new Map();
  parts.forEach((p, i) => {
    if (!objects.has(p.object)) objects.set(p.object, []);
    objects.get(p.object).push(i);
  });
  const objs = [];
  for (const [name, all] of objects) {
    const idx = all.filter(i => !isMinifig(parts[i].id));        // minifigs ride along; they aren't the model
    const ps = idx.map(i => parts[i]);
    if (ps.length < all.length / 2 || !ps.length) continue;
    ps.forEach(p => { p.L = placePart([{ id: p.id, M: p.LM, t: p.lt }]); });   // in the object's own frame
    const box = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    ps.forEach(p => { for (let a = 0; a < 6; a++) box[a] = a % 2 ? Math.max(box[a], p.L.box[a]) : Math.min(box[a], p.L.box[a]); });
    const colours = new Map(); ps.forEach(p => colours.set(p.color, (colours.get(p.color) || 0) + 1));
    let up = 0, exposed = 0;
    idx.forEach(i => parts[i].P.studs.forEach(s => { if (s.d[1] < -0.9) { up++; if (!held[i].has(s)) exposed++; } }));
    const tyres = ps.filter(p => isTyre(p.id)).map(p => ({ id: p.id, c: p.L.box.map(r1) }));
    objs.push({ name, parts: ps.length, size: { x: r1((box[1] - box[0]) / 20), z: r1((box[5] - box[4]) / 20), y: r1((box[3] - box[2]) / 8) },
                box: box.map(r1), colours: [...colours].sort((a, b) => b[1] - a[1]), studsUp: up, studsExposed: exposed, tyres,
                categories: Object.fromEntries([...ps.reduce((m, p) => m.set(category(p.id), (m.get(category(p.id)) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])) });
  }
  const meta = index().find(s => s.number === number) || {};
  const usage = {}; parts.forEach(p => { if (!isMinifig(p.id)) usage[p.id] = (usage[p.id] || 0) + 1; });
  return { number, name: meta.name, theme: meta.theme, year: meta.year, parts: parts.length, missing, usage, objects: objs, joints };
}

function mine() {
  mkdirSync(MINED, { recursive: true });
  const sets = positional.length > 1 ? positional.slice(1).map(setNumber) : readdirSync(RESEARCH).filter(f => f.endsWith('.mpd')).map(f => f.replace(/\.mpd$/, ''));
  for (const n of sets) {
    const t0 = Date.now();
    try {
      const m = mineSet(n);
      writeFileSync(join(MINED, `${n}.json`), JSON.stringify(m));
      console.log(`${n} ${m.name || ''}: ${m.parts} parts, ${m.joints.length} joints, ${m.objects.length} objects${m.missing.length ? `, ${m.missing.length} part types not in the library` : ''} (${Date.now() - t0} ms)`);
    } catch (e) { console.log(`${n}: ${e.message}`); }
  }
}

// ── report ───────────────────────────────────────────────────────────
function loadMined() {
  if (!existsSync(MINED)) return [];
  const only = optSets();
  return byTheme(readdirSync(MINED).filter(f => !only || only.includes(f.replace(/\.json$/, ''))).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(MINED, f), 'utf8'))).map(m => ({ ...m, theme: m.theme || '' })), opt('--theme'));
}
// Templates the catalog already covers (CATALOG in assets/template.html), to flag what's new.
function catalogIds() {
  const t = readFileSync(join(HERE, '..', 'assets', 'template.html'), 'utf8');
  const sec = t.slice(t.indexOf('CHECKABLE:START'), t.indexOf('CHECKABLE:END'));   // CATALOG plus ids used by helpers
  return new Set([...sec.matchAll(/'(\d+[a-z]?\d*[a-z]?\d*)'/g)].map(m => m[1]));
}
const fmtR = R => (R.every((v, i) => v === [1, 0, 0, 0, 1, 0, 0, 0, 1][i]) ? 'same' : R.join(' '));
function usage() {
  const sets = loadMined();
  if (!sets.length) { console.log('Nothing mined yet: run fetch, then mine.'); return; }
  const n = new Map();
  for (const s of sets) for (const id of Object.keys(s.usage)) n.set(id, (n.get(id) || 0) + 1);
  const parts = Object.fromEntries([...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
  const out = join(HERE, '..', 'assets', 'part-usage.json');
  writeFileSync(out, JSON.stringify({ sets: sets.length, note: 'Number of mined OMR sets using each LDraw part. Written by mine-omr.mjs usage.', parts }, null, 0) + '\n');
  console.log(`Wrote ${out}: ${n.size} parts over ${sets.length} sets.`);
}
function report() {
  const what = positional[1], sets = loadMined(), part = opt('--part');
  if (!sets.length) { console.log('Nothing mined yet: run fetch, then mine.'); return; }
  const only = optSets(), unmined = only ? only.filter(n => !sets.some(s => s.number === n)) : [];
  if (unmined.length) console.log(`Not mined yet (run fetch, then mine): ${unmined.join(', ')}`);
  console.log(`${sets.length} sets${opt('--theme') ? ` in themes matching "${opt('--theme')}"` : ''}\n`);
  if (what === 'parts') {
    const cat = catalogIds(), use = new Map();
    for (const s of sets) for (const [id, n] of Object.entries(s.usage)) {
      const u = use.get(id) || { n: 0, sets: 0 }; u.n += n; u.sets++; use.set(id, u);
    }
    console.log('sets  count  part        in catalog  title');
    for (const [id, u] of [...use].sort((a, b) => b[1].sets - a[1].sets || b[1].n - a[1].n).slice(0, +(opt('--top') || 60)))
      console.log(`${String(u.sets).padStart(4)}  ${String(u.n).padStart(5)}  ${id.padEnd(11)} ${cat.has(id) ? '    ✓     ' : '          '}  ${title(id)}`);
  } else if (what === 'joints' || what === 'sideways') {
    const agg = new Map();
    for (const s of sets) for (const j of s.joints) {
      if (what === 'sideways' && j.dir !== 'side' && j.dir !== 'down') continue;
      if (part && j.a !== part && j.b !== part) continue;
      const k = `${j.a}|${j.b}|${j.d}|${j.R}|${j.dir}|${j.studs}`;
      const e = agg.get(k) || { j, n: 0, sets: new Set() }; e.n++; e.sets.add(s.number); agg.set(k, e);
    }
    const rows = [...agg.values()].sort((a, b) => b.sets.size - a.sets.size || b.n - a.n).slice(0, +(opt('--top') || 40));
    console.log("sets  times  A → B   (B held on A's studs, or A's bar in B's hole or clip, or a hinge. In A's LDraw frame (−y up): B's origin minus the centre of the joining studs, in LDU; B's rotation; stud direction; how many studs)");
    for (const { j, n, sets: ss } of rows)
      console.log(`${String(ss.size).padStart(4)}  ${String(n).padStart(5)}  ${j.a} (${title(j.a)}) → ${j.b} (${title(j.b)})\n             offset ${j.d.join(' ')}  rot ${fmtR(j.R)}  ${j.dir === 'bar' ? 'bar of A in B (offset from the middle of the joint)' : j.dir === 'hinge' ? 'hinge (offset from the middle of the axis)' : `stud ${j.dir} ×${j.studs}`}${j.angled ? ' (angled)' : ''}  e.g. ${[...ss].slice(0, 4).join(', ')}`);
  } else if (what === 'objects' || what === 'vehicles') {
    console.log('set        object                              parts  size x·z studs, y plates  colours (top 3 share)  studs showing');
    for (const s of sets) for (const o of s.objects) {
      if (what === 'vehicles' && o.tyres.length < 3) continue;
      const top = o.colours.slice(0, 3).reduce((a, c) => a + c[1], 0) / o.parts;
      let extra = '';
      if (what === 'vehicles') {
        const cz = o.tyres.map(t => (t.c[4] + t.c[5]) / 2), cx = o.tyres.map(t => (t.c[0] + t.c[1]) / 2);
        const long = Math.max(...cz) - Math.min(...cz) > Math.max(...cx) - Math.min(...cx);   // which way is the wheelbase
        const along = long ? cz : cx, lo = long ? o.box[4] : o.box[0], hi = long ? o.box[5] : o.box[1];
        const axles = [...new Set(along.map(v => Math.round(v / 10)))].length;
        const wb = (Math.max(...along) - Math.min(...along)) / 20, dia = (o.tyres[0].c[3] - o.tyres[0].c[2]) / 20;
        extra = `  wheelbase ${r1(wb)}, overhangs ${r1((Math.min(...along) - lo) / 20)}/${r1((hi - Math.max(...along)) / 20)}, tyre ⌀${r1(dia)} (${o.tyres[0].id}), ${axles} axles`;
      }
      console.log(`${s.number.padEnd(10)} ${o.name.slice(0, 35).padEnd(35)} ${String(o.parts).padStart(5)}  ${String(o.size.x).padStart(5)}·${String(o.size.z).padEnd(5)} ${String(o.size.y).padStart(5)}   ${o.colours.length} (${Math.round(top * 100)}%)   ${o.studsExposed}/${o.studsUp}${extra}`);
    }
  } else if (what === 'set') {
    const s = sets.find(x => x.number === positional[2] || x.number === `${positional[2]}-1`);
    if (!s) { console.log('not mined'); return; }
    console.log(JSON.stringify({ ...s, joints: `${s.joints.length} joints`, usage: Object.keys(s.usage).length + ' part types' }, null, 1));
  } else console.log('report what? parts | joints [--part id] | sideways [--part id] | objects | vehicles | set <number>');
}

// How part B sits relative to part A when they aren't joined by studs (a door hinged in its frame,
// glass clipped into a window): for every A in the downloaded sets, the nearest B within 3 studs of
// its origin, as B's origin and rotation in A's own LDraw frame (offset from A's origin, in LDU).
function fit() {
  const [, a, b] = positional;
  if (!a || !b) { console.log('usage: mine-omr.mjs fit <part A> <part B>   e.g. fit 60596 60623'); return; }
  const agg = new Map();
  for (const f of readdirSync(RESEARCH).filter(f => f.endsWith('.mpd'))) {
    const ps = flatten(loadMpd(join(RESEARCH, f)));
    const As = ps.filter(p => p.id === a), Bs = ps.filter(p => p.id === b);
    for (const A of As) {
      const near = Bs.map(B => [B, Math.hypot(...[0, 1, 2].map(i => B.t[i] - A.t[i]))]).filter(([, d]) => d <= 60).sort((x, y) => x[1] - y[1])[0];
      if (!near) continue;
      const r = relative(A, near[0], A.t), k = `${r.d.join(' ')}|${fmtR(r.R)}`;
      const e = agg.get(k) || { r, n: 0, sets: new Set() }; e.n++; e.sets.add(f.replace(/\.mpd$/, '')); agg.set(k, e);
    }
  }
  if (!agg.size) { console.log(`No ${b} within 3 studs of a ${a} in the downloaded sets.`); return; }
  console.log(`sets  times  ${b} (${title(b)}) in ${a} (${title(a)})'s frame: offset from its origin (LDU, −y up), rotation`);
  for (const { r, n, sets } of [...agg.values()].sort((x, y) => y.sets.size - x.sets.size || y.n - x.n))
    console.log(`${String(sets.size).padStart(4)}  ${String(n).padStart(5)}  offset ${r.d.join(' ')}  rot ${fmtR(r.R)}  e.g. ${[...sets].slice(0, 4).join(', ')}`);
}

// Search the OMR index: every word must appear in the set's name or theme. Shows what is mined already.
function find() {
  const words = positional.slice(1).map(w => w.toLowerCase());
  if (!words.length) { console.log('usage: mine-omr.mjs find <words…>   e.g. find fire truck'); return; }
  const hits = index().filter(s => words.every(w => `${s.number} ${s.name} ${s.theme}`.toLowerCase().includes(w)));
  const status = s => (existsSync(join(MINED, `${s.number}.json`)) ? 'mined     ' : existsSync(join(RESEARCH, `${s.number}.mpd`)) ? 'downloaded' : '          ');
  console.log(`${hits.length} set(s) in the OMR index match "${words.join(' ')}"${hits.length > 40 ? ' (first 40)' : ''}`);
  for (const s of hits.slice(0, 40)) console.log(`${s.number.padEnd(9)} ${s.year}  ${status(s)}  ${s.theme.slice(0, 28).padEnd(28)}  ${s.name}`);
}

function layout() {
  const [, rawNumber, objName] = positional, number = setNumber(rawNumber || '');
  const file = join(RESEARCH, `${number}.mpd`);
  if (!existsSync(file)) { console.log(`${number} not downloaded`); return; }
  const parts = flatten(loadMpd(file)).filter(p => (!objName || p.object === objName.toLowerCase()) && !isMinifig(p.id) && !closure([p.id]).missing.length);
  if (!parts.length) { console.log('no parts; objects are:', [...new Set(flatten(loadMpd(file)).map(p => p.object))].join(' | ')); return; }
  parts.forEach(p => { p.P = placePart([{ id: p.id, M: objName ? p.LM : p.M, t: objName ? p.lt : p.t }]); });   // one object: its own frame
  const B = [0, 1, 2, 3, 4, 5].map(a => (a % 2 ? Math.max : Math.min)(...parts.map(p => p.P.box[a])));
  // long axis = z if the object is longer along z; the front is the low end of the long axis
  const alongZ = B[5] - B[4] >= B[1] - B[0];
  console.log(`${parts.length} parts; ${alongZ ? 'long axis z' : 'long axis x'}; plate 0 = the object's lowest point, studs counted from its min corner`);
  console.log(' plate  across      along       part        title');
  const rows = parts.map(p => {
    const b = p.P.box, across = alongZ ? [b[0] - B[0], b[1] - B[0]] : [b[4] - B[4], b[5] - B[4]], along = alongZ ? [b[4] - B[4], b[5] - B[4]] : [b[0] - B[0], b[1] - B[0]];
    return { y: (B[3] - b[3]) / 8, top: (B[3] - b[2]) / 8, across: across.map(v => v / 20), along: along.map(v => v / 20), p };
  }).sort((a, b) => a.y - b.y || a.along[0] - b.along[0] || a.across[0] - b.across[0]);
  const f = v => (Math.round(v * 10) / 10).toString();
  for (const r of rows) console.log(`${f(r.y).padStart(5)}–${f(r.top).padEnd(5)} ${(f(r.across[0]) + '–' + f(r.across[1])).padEnd(11)} ${(f(r.along[0]) + '–' + f(r.along[1])).padEnd(11)} ${r.p.id.padEnd(11)} ${title(r.p.id)} [c${r.p.color}]`);
}

const cmd = positional[0];
if (cmd === 'fetch') await fetchSets();
else if (cmd === 'mine') mine();
else if (cmd === 'report') report();
else if (cmd === 'usage') usage();
else if (cmd === 'layout') layout();
else if (cmd === 'find') find();
else if (cmd === 'fit') fit();
else console.log('usage: node mine-omr.mjs find|fetch|mine|report|usage|layout|fit …  (see the header of this file)');
