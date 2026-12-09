#!/usr/bin/env node
// Runs the checker's geometry tests (collisions, stud grips) on one submodel of an official set from
// LDraw's Official Model Repository, to confirm the checker agrees with how real sets are built.
// Usage: node check-omr.mjs <set.mpd> "<submodel name.ldr>"     one submodel, every hit listed
//        node check-omr.mjs --all [--no-joints]                   every submodel of every downloaded set:
//            totals, and the part pairs behind collisions and unjoined parts, most common first.
//            --no-joints counts only stud grips (as before bar, clip and hinge joints), to compare.
// Joints: a stud grip (geometry.mjs grips) or a bar, clip or hinge joint (geometry.mjs joints).
// A collision inside a joint (a press fit LDraw draws without room) is not counted.
//
// All 147 mined sets (2026-12, --all): 2,673 collisions and 10,276 unjoined parts in 41,593, against
// 3,097 and 11,390 with stud grips only; the rest is mostly minifigs, Technic and embedded primitives.
// Results on the cars in research/omr (2026-11): 4436 and 1477 are clean. Every other hit is
// explained: press-fit joints outside the catalog (minifig arms and hands, clips on bars), OMR
// placement errors (6633 mounts plates on 4070 side studs 2 LDU off-centre), parts whose LDraw file
// changed after the model was made (4212b in 6634), and studs pushed into undersides that LDraw
// draws without room for them (45677 in 7612). Parts that hold nothing are usually wheels: they hang
// on pins, which the checker handles separately.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { placePart, collide, grips, near, joints, inJoint, studAt } from './geometry.mjs';
import { fetchParts, closure, useResearchCache, RESEARCH_DIR } from './ldraw.mjs';
useResearchCache();          // an official set's parts go to $BRICKS_RESEARCH_DIR/ldraw, not into the model cache
const args = process.argv.slice(2);
const ALL = args.includes('--all'), NO_JOINTS = args.includes('--no-joints');
const pos = args.filter(a => !a.startsWith('--'));
if (!ALL && pos.length < 2) { console.error('usage: node check-omr.mjs <set.mpd> "<submodel.ldr>" | --all [--no-joints]'); process.exit(2); }

// The parts of one FILE block (references to other submodels left out), checked against each other.
async function checkBlock(text, block, verbose) {
  const subs = new Set([...text.matchAll(/^0 FILE (.+)$/gm)].map(m => m[1].trim().toLowerCase()));
  const lines = block.split('\n').filter(l => /^1 /.test(l)).map(l => { const f = l.trim().split(/\s+/); f[14] = f.slice(14).join(' '); return f.slice(0, 15); })
    .filter(f => !subs.has(f[14].toLowerCase()));
  const id = f => f[14].toLowerCase().replace(/\.dat$/, '').replace(/\\/g, '/');
  const ids = [...new Set(lines.map(id))];
  const missing = closure(ids).missing.length ? (await fetchParts(ids)).missing : [];
  if (missing.length && verbose) console.log('missing', missing);
  const P = [];
  for (const f of lines) {
    const n = f.slice(2, 14).map(Number);
    try { P.push({ id: id(f), P: placePart([{ id: id(f), t: n.slice(0, 3), M: n.slice(3, 12) }]) }); } catch { /* part not in LDraw */ }
  }
  const res = { parts: P.length, collisions: [], unjoined: [], grips: 0, barJoints: 0, hingeJoints: 0, kinds: [] };
  const conn = P.map(() => 0);
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    if (!near(P[i].P, P[j].P)) continue;
    const js = NO_JOINTS ? [] : joints(P[i].P, P[j].P);
    const h = collide(P[i].P, P[j].P, js.length ? q => inJoint(js, q) : null);
    if (h) { res.collisions.push([P[i].id, P[j].id]); if (verbose) console.log(`COLLIDE #${i} ${P[i].id} × #${j} ${P[j].id} at ${h.map(v => v.toFixed(1)).join(',')}${studAt(P[i].P, h) ? ` (a stud of ${P[i].id})` : studAt(P[j].P, h) ? ` (a stud of ${P[j].id})` : ''}`); }
    const g = grips(P[i].P, P[j].P).length + grips(P[j].P, P[i].P).length;
    if (g) res.grips++;
    for (const k of js) { res[k.kind === 'hinge' ? 'hingeJoints' : 'barJoints']++; res.kinds.push(k.kind === 'hinge' ? `hinge ${[P[i].id, P[j].id].sort().join(' + ')}` : `bar of ${k.barOf === 'A' ? P[i].id : P[j].id} in ${k.barOf === 'A' ? P[j].id : P[i].id}`); if (verbose) console.log(`JOINT #${i} ${P[i].id} × #${j} ${P[j].id}: ${k.kind === 'hinge' ? `hinge ${k.types.join(' + ')}` : `bar of ${k.barOf === 'A' ? P[i].id : P[j].id} in ${k.barOf === 'A' ? P[j].id : P[i].id}`}`); }
    if (g || js.length) { conn[i]++; conn[j]++; }
  }
  P.forEach((p, i) => { if (!conn[i]) res.unjoined.push(p.id); });
  return res;
}

const t0 = Date.now();
if (!ALL) {
  const text = readFileSync(pos[0], 'utf8').replace(/\r/g, '');
  const block = text.split(/^0 FILE /m).find(b => b.split('\n')[0].trim().toLowerCase() === pos[1].toLowerCase());
  if (!block) { console.error(`No submodel "${pos[1]}" in ${pos[0]}`); process.exit(2); }
  const r = await checkBlock(text, block, true);
  console.log(`${r.parts} parts, ${r.collisions.length} collisions, ${r.grips} gripping pairs, ${r.barJoints} bar joints, ${r.hingeJoints} hinge joints, ${Date.now() - t0} ms`);
  for (const id of r.unjoined) console.log(`  not joined: ${id}`);
} else {
  const DIR = join(RESEARCH_DIR, 'omr');
  const tot = { sets: 0, parts: 0, collisions: 0, unjoined: 0, grips: 0, barJoints: 0, hingeJoints: 0 };
  const pairs = new Map(), lone = new Map(), kinds = new Map(), count = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const f of readdirSync(DIR).filter(f => f.endsWith('.mpd')).sort()) {
    const text = readFileSync(join(DIR, f), 'utf8').replace(/\r/g, '');
    tot.sets++;
    for (const block of text.split(/^0 FILE /m).slice(1)) {
      const r = await checkBlock(text, block, false);
      tot.parts += r.parts; tot.collisions += r.collisions.length; tot.unjoined += r.unjoined.length;
      tot.grips += r.grips; tot.barJoints += r.barJoints; tot.hingeJoints += r.hingeJoints;
      for (const [a, b] of r.collisions) count(pairs, [a, b].sort().join(' × '));
      for (const a of r.unjoined) count(lone, a);
      for (const k of r.kinds) count(kinds, k);
    }
  }
  console.log(`${tot.sets} sets, ${tot.parts} parts${NO_JOINTS ? ' (stud grips only)' : ''}: ${tot.collisions} collisions, ${tot.unjoined} parts not joined to anything in their submodel; ${tot.grips} gripping pairs, ${tot.barJoints} bar joints, ${tot.hingeJoints} hinge joints. ${Math.round((Date.now() - t0) / 1000)} s`);
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${String(v).padStart(5)}  ${k}`).join('\n');
  if (!NO_JOINTS) console.log(`\nMost common bar, clip and hinge joints:\n${top(kinds, 60)}`);
  console.log(`\nMost common colliding pairs:\n${top(pairs, 40)}\n\nParts most often not joined:\n${top(lone, 40)}`);
}
