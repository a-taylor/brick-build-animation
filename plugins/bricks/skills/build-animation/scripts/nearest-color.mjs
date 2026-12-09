#!/usr/bin/env node
// Maps colours to the template's palette (COLORS), for building a model from a picture.
//
//   node scripts/nearest-color.mjs '#c0392b' '#2e86c1'      nearest palette colour for each
//   node scripts/nearest-color.mjs --image photo.jpg [--k 6] [--region x,y,w,h]
//        the picture's main colours (k-means), each with its nearest palette colour. --region picks
//        part of the picture, as fractions of its width and height (e.g. 0,0,1,0.3 for the top 30%).
//   node scripts/nearest-color.mjs --palette                  list the palette
//
// Distance is CIEDE2000 (ΔE): under 5 is close, over 10 means the palette has nothing like it. Then it
// also lists the nearest real LEGO colours from LDraw's LDConfig.ldr, with a line to add to COLORS.
// A picture's shaded sides read darker than the part's colour: sample a lit face (--region).
// --image needs macOS (sips converts the picture); elsewhere, pass hex colours.
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT } from './ldraw.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const template = readFileSync(join(HERE, '..', 'assets', 'template.html'), 'utf8');
const COLORS = new Function(`${template.match(/const COLORS = \{[\s\S]*?\n\};/)[0]}; return COLORS;`)();
const FAR = 10;

// ── Colour maths ──
const hexRgb = h => { const s = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)); };
const rgbHex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
function lab([r, g, b]) {
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const xyz = [(0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, 0.2126 * R + 0.7152 * G + 0.0722 * B, (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883];
  const f = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const [fx, fy, fz] = xyz.map(f);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function de2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180, C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const A1 = (1 + G) * a1, A2 = (1 + G) * a2, c1 = Math.hypot(A1, b1), c2 = Math.hypot(A2, b2);
  const h = (b, a) => { const t = Math.atan2(b, a) / rad; return t < 0 ? t + 360 : t; };
  const h1 = h(b1, A1), h2 = h(b2, A2);
  let dh = h2 - h1;
  if (c1 * c2 === 0) dh = 0; else if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dL = L2 - L1, dC = c2 - c1, dH = 2 * Math.sqrt(c1 * c2) * Math.sin(dh * rad / 2);
  const Lb = (L1 + L2) / 2, cb = (c1 + c2) / 2;
  let hb = h1 + h2;
  if (c1 * c2 !== 0) hb = Math.abs(h1 - h2) > 180 ? (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2 : (h1 + h2) / 2;
  const T = 1 - 0.17 * Math.cos((hb - 30) * rad) + 0.24 * Math.cos(2 * hb * rad) + 0.32 * Math.cos((3 * hb + 6) * rad) - 0.2 * Math.cos((4 * hb - 63) * rad);
  const SL = 1 + 0.015 * (Lb - 50) ** 2 / Math.sqrt(20 + (Lb - 50) ** 2), SC = 1 + 0.045 * cb, SH = 1 + 0.015 * cb * T;
  const RT = -2 * Math.sqrt(cb ** 7 / (cb ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hb - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}

// ── Palettes ──
const palette = Object.entries(COLORS).map(([name, c]) => ({ name, hex: c.hex, trans: !!c.transparent, lab: lab(hexRgb(c.hex)) }));
function legoColours() {               // solid LDraw colours made today: no transparent, chrome, metallic, glitter, rubber, Modulex…
  const file = join(ROOT, 'LDConfig.ldr');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').map(l => l.match(/^0 !COLOUR (\S+)\s+CODE\s+(\d+)\s+VALUE (#[0-9A-Fa-f]{6})(.*)$/))
    .filter(m => m && !/ALPHA|CHROME|PEARLESCENT|METAL|RUBBER|MATERIAL|LUMINANCE/.test(m[4]) && !/^Rubber_|^Modulex|^Fabuland|Glitter|Speckle|Milky|Opal|_Ink$|Main_Colour|Edge_Colour/i.test(m[1]) && +m[2] < 10000)
    .map(m => ({ name: m[1].replace(/_/g, ' '), code: +m[2], hex: m[3].toUpperCase(), lab: lab(hexRgb(m[3])) }));
}
const nearest = (list, L, n = 1) => list.map(c => ({ ...c, de: de2000(L, c.lab) })).sort((a, b) => a.de - b.de).slice(0, n);
const keyOf = name => name.toLowerCase().replace(/[^a-z]/g, '');

function report(hex, share) {
  const L = lab(hexRgb(hex)), [p] = nearest(palette.filter(c => !c.trans), L);
  const pct = share == null ? '' : `${(share * 100).toFixed(0).padStart(3)}%  `;
  console.log(`${pct}${hex}  →  ${p.name} ${p.hex}  ΔE ${p.de.toFixed(1)}${p.de > FAR ? '  (nothing close in the palette)' : ''}`);
  if (p.de > FAR) {
    for (const c of nearest(legoColours(), L, 3))
      console.log(`        LEGO ${c.name} ${c.hex} (LDraw ${c.code}), ΔE ${c.de.toFixed(1)}: ${COLORS[keyOf(c.name)] ? `COLORS.${keyOf(c.name)} is ${COLORS[keyOf(c.name)].hex}; check it` : `add to COLORS as  ${keyOf(c.name)}: { hex: '${c.hex}' },`}`);
  }
}

// ── Pictures: sips → 24/32-bit BMP, read in Node ──
function pixels(file, region) {
  const dir = mkdtempSync(join(tmpdir(), 'nearest-color-'));
  try {
    const out = join(dir, 'p.bmp');
    execFileSync('sips', ['-s', 'format', 'bmp', '-Z', '160', file, '--out', out], { stdio: 'pipe' });
    const b = readFileSync(out), off = b.readUInt32LE(10), w = b.readInt32LE(18), hRaw = b.readInt32LE(22), bpp = b.readUInt16LE(28);
    const h = Math.abs(hRaw), row = Math.ceil(w * bpp / 32) * 4, px = [];
    const [rx, ry, rw, rh] = region || [0, 0, 1, 1];
    for (let y = Math.floor(ry * h); y < Math.min(h, Math.ceil((ry + rh) * h)); y++)
      for (let x = Math.floor(rx * w); x < Math.min(w, Math.ceil((rx + rw) * w)); x++) {
        const o = off + (hRaw > 0 ? h - 1 - y : y) * row + x * bpp / 8;
        if (bpp === 32 && b[o + 3] < 128) continue;                 // transparent pixel
        px.push([b[o + 2], b[o + 1], b[o]]);
      }
    return px;
  } catch (e) {
    if (e.code === 'ENOENT') { console.error('--image needs macOS (sips). Pass hex colours instead.'); process.exit(1); }
    throw e;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
function kmeans(px, k) {
  const pts = px.map(lab);
  // spread the starting centres: each next one is the point farthest from those so far
  let cs = [pts[0]];
  while (cs.length < k) cs.push(pts.reduce((best, p) => { const d = Math.min(...cs.map(c => de2000(p, c))); return d > best.d ? { p, d } : best; }, { p: pts[0], d: -1 }).p);
  let groups;
  for (let it = 0; it < 12; it++) {
    groups = cs.map(() => []);
    pts.forEach((p, i) => { let bi = 0, bd = Infinity; cs.forEach((c, j) => { const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (d < bd) { bd = d; bi = j; } }); groups[bi].push(i); });
    cs = groups.map((g, j) => (g.length ? [0, 1, 2].map(a => g.reduce((s, i) => s + pts[i][a], 0) / g.length) : cs[j]));
  }
  return groups.map(g => ({ n: g.length, rgb: [0, 1, 2].map(a => g.reduce((s, i) => s + px[i][a], 0) / (g.length || 1)) }))
    .filter(g => g.n).sort((a, b) => b.n - a.n);
}

// ── Command line ──
const args = process.argv.slice(2), opt = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
if (!args.length) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 13).map(l => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(0); }
if (args.includes('--palette')) { for (const c of palette) console.log(`${c.name.padEnd(12)} ${c.hex}${c.trans ? '  transparent' : ''}`); process.exit(0); }
if (opt('--image')) {
  const region = opt('--region')?.split(',').map(Number);
  const px = pixels(opt('--image'), region), k = Number(opt('--k') || 6);
  console.log(`${px.length} pixels sampled${region ? ` in region ${region.join(',')}` : ''}; ${k} main colours, largest first:`);
  for (const g of kmeans(px, k)) report(rgbHex(g.rgb), g.n / px.length);
} else for (const a of args.filter(a => /^#?[0-9a-f]{6}$/i.test(a))) report(a.startsWith('#') ? a.toUpperCase() : '#' + a.toUpperCase());
