#!/usr/bin/env node
// Download LDraw parts (and every subfile/primitive they reference) from the official LDraw parts
// library into assets/ldraw/. Already-cached files are not downloaded again.
//
// Usage: node fetch-ldraw.mjs 3001 4600 28326 ...       (part numbers, with or without .dat)
//        node fetch-ldraw.mjs --measure 3001 ...         (also print size, studs, and bars, sockets and
//                                                        hinges as the checker sees them, for CATALOG entries)
import { fetchParts, measure } from './ldraw.mjs';
import { partModel } from './geometry.mjs';

const args = process.argv.slice(2);
const doMeasure = args[0] === '--measure';
const ids = doMeasure ? args.slice(1) : args;
if (!ids.length) { console.error('usage: node fetch-ldraw.mjs [--measure] <part> [part …]'); process.exit(2); }
const { ok, missing } = await fetchParts(ids);
for (const [id, title] of ok) {
  console.log(`✓ ${id}: ${title}`);
  if (doMeasure) {
    const m = measure(id);
    const st = m.studs.filter(s => Math.abs(s[1]) < 0.5).map(s => `(${s[0]},${s[2]})`);
    console.log(`    LDU x[${m.min[0]},${m.max[0]}] y[${m.min[1]},${m.max[1]}] z[${m.min[2]},${m.max[2]}]  body top y=${m.top.y} at x[${m.top.x}] z[${m.top.z}]  top studs at y=0: ${st.length} ${st.join(' ')}`);
    const other = m.studs.filter(s => Math.abs(s[1]) >= 0.5);
    if (other.length) console.log(`    other studs: ${other.map(s => `(${s.join(',')})`).join(' ')}`);
    // Bars, sockets (holes, clips) and hinge axes, as geometry.mjs reads them. If one is wrong, correct
    // it in assets/connectors.json.
    const c = partModel(id), r = p => p.map(v => Math.round(v * 10) / 10 + 0).join(',');
    if (c.bars.length) console.log(`    bars (radius 4): ${c.bars.map(s => `(${r(s[0])})→(${r(s[1])})`).join(' ')}`);
    if (c.sockets.length) console.log(`    sockets (a bar fits): ${c.sockets.map(s => `(${r(s[0])})→(${r(s[1])})`).join(' ')}`);
    if (c.hinges.length) console.log(`    hinge fingers: ${c.hinges.map(h => `${h.type} at (${r(h.at)}) axis (${r(h.axis)})`).join(' ')}`);
  }
}
if (missing.length) { console.log(`✗ not found: ${missing.join(', ')}`); process.exit(1); }
