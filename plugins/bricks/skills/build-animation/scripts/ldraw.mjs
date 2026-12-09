// Shared LDraw helpers: fetch parts into the local cache, measure them, and pack them for a page.
// The LDraw Parts Library is licensed CC BY 4.0 (https://www.ldraw.org).
// Attribution: "Part geometry: The LDraw Parts Library (ldraw.org), CC BY 4.0".
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

// Three places for LDraw files; reads look in all of them, downloads go to the current target.
// - ROOT, in the skill (assets/ldraw): the parts the examples and most models use. Read-only once the
//   skill is installed, since an install directory is replaced on update.
// - CACHE: every part downloaded later. $BRICKS_LDRAW_CACHE, else $XDG_CACHE_HOME/brick-build-animation/ldraw,
//   else ~/.cache/brick-build-animation/ldraw. To add parts to the skill itself while developing it, set
//   BRICKS_LDRAW_CACHE to the skill's assets/ldraw.
// - RESEARCH_ROOT, $BRICKS_RESEARCH_DIR/ldraw (default ./research/ldraw): parts only the set research
//   uses (mine-omr.mjs, check-omr.mjs call useResearchCache()).
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'ldraw');
export const CACHE = resolve(process.env.BRICKS_LDRAW_CACHE || join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'brick-build-animation', 'ldraw'));
export const RESEARCH_DIR = resolve(process.env.BRICKS_RESEARCH_DIR || 'research');
export const RESEARCH_ROOT = join(RESEARCH_DIR, 'ldraw');
let target = CACHE;
export function useResearchCache() { target = RESEARCH_ROOT; }
const roots = () => [...new Set(target === RESEARCH_ROOT ? [RESEARCH_ROOT, ROOT, CACHE] : [ROOT, CACHE, RESEARCH_ROOT])];
const cachedIn = path => roots().find(r => existsSync(join(r, path)));   // the cache holding path, if any
const BASE = 'https://library.ldraw.org/library/official/';

export const norm = ref => ref.replace(/\\/g, '/').toLowerCase();
const withDat = id => (id.toLowerCase().endsWith('.dat') ? id.toLowerCase() : `${id.toLowerCase()}.dat`);

// Candidate library paths for a reference as written inside an LDraw file.
function candidates(ref) {
  const r = norm(ref);
  if (r.startsWith('s/')) return [`parts/${r}`];
  if (/^(48|8)\//.test(r)) return [`p/${r}`];
  return [`parts/${r}`, `p/${r}`];
}

// ── Fetching (network) ────────────────────────────────────────────────
// The library allows 60 requests/minute: pace requests and honour Retry-After on 429.
const sleep = ms => new Promise(r => setTimeout(r, ms));
let lastRequest = 0;
export let copiedFromResearch = 0;
async function getRemote(path) {
  const local = join(target, path);
  const r = cachedIn(path);
  if (r) {
    const text = readFileSync(join(r, path), 'utf8');
    if (r === RESEARCH_ROOT && target !== RESEARCH_ROOT) {   // a model now uses a part only the research had: keep it for models
      mkdirSync(dirname(local), { recursive: true });
      writeFileSync(local, text);
      copiedFromResearch++;
    }
    return text;
  }
  let res, tries;
  for (;;) {
    const wait = lastRequest + 1050 - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    try { res = await fetch(BASE + path); }
    catch (e) {                                   // dropped connection: wait and retry, up to 5 times
      if ((tries = (tries || 0) + 1) > 5) throw e;
      process.stderr.write(`  ${e.cause?.code || e.message}, retrying…\n`);
      await sleep(5000 * tries); continue;
    }
    if (res.status !== 429) break;
    const retry = Number(res.headers.get('retry-after') || 30);
    process.stderr.write(`  rate limited, waiting ${retry}s…\n`);
    await sleep(retry * 1000 + 500);
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  const text = await res.text();
  mkdirSync(dirname(local), { recursive: true });
  writeFileSync(local, text);
  return text;
}

const SUBFILE = /^\s*1\s+(?:\S+\s+){13}(.+?)\s*$/gm;   // the file name may contain spaces (parts embedded in a model)

// Download parts and everything they reference. Returns { ok: [[id, title]], missing: [ref] }.
export async function fetchParts(ids) {
  const seen = new Map();
  async function resolve(ref) {
    const key = norm(ref);
    if (seen.has(key)) return seen.get(key);
    seen.set(key, null);
    const cands = candidates(key);
    const local = cands.find(p => cachedIn(p));               // cached anywhere? then no network at all
    for (const path of local ? [local] : cands) {
      const text = await getRemote(path);
      if (text === null) continue;
      seen.set(key, path);
      for (const m of text.matchAll(SUBFILE)) await resolve(m[1]);
      return path;
    }
    return null;
  }
  const ok = [], missing = [];
  for (const id of ids.map(withDat)) {
    const path = await resolve(id);
    if (!path) { missing.push(id); continue; }
    ok.push([id, readFileSync(join(cachedIn(path), path), 'utf8').split('\n')[0].replace(/^0\s*/, '').trim()]);
  }
  for (const [r, p] of seen) if (p === null && !ids.map(withDat).includes(r)) missing.push(r);
  return { ok, missing };
}

// ── Local cache ───────────────────────────────────────────────────────
const textCache = new Map();
// A part embedded in an official model's .mpd file (an unofficial part such as a newer tyre), registered
// by mine-omr.mjs so it resolves like a library file for this run. It is never written to the cache.
export function registerEmbedded(name, text) { textCache.set(norm(name), text.replace(/\r/g, '')); }

export function localText(ref) {
  const key = norm(ref);
  if (textCache.has(key)) return textCache.get(key);
  let text = null;
  for (const path of candidates(key)) {
    const r = cachedIn(path);
    if (r) { text = readFileSync(join(r, path), 'utf8').replace(/\r/g, ''); break; }
  }
  if (text !== null) textCache.set(key, text);   // misses aren't cached: the file may be downloaded later
  return text;
}

// Every file a part needs (itself + recursive subfiles), as normalised refs. Throws if any is missing.
export function closure(ids) {
  const out = new Set(), missing = new Set();
  const walk = ref => {
    const key = norm(ref);
    if (out.has(key) || missing.has(key)) return;
    const text = localText(key);
    if (text === null) { missing.add(key); return; }
    out.add(key);
    for (const m of text.matchAll(SUBFILE)) walk(m[1]);
  };
  ids.map(withDat).forEach(walk);
  return { files: [...out], missing: [...missing] };
}

// ── Measuring ─────────────────────────────────────────────────────────
// Walks a part's geometry in LDraw units (LDU: 20 per stud, 8 per plate, −Y is up).
// Returns the bounding box of its faces and the positions of top studs (stud primitives).
export const STUD_TOP = /^(stud|stud2|stud2a|stud10|stud15|stud17a|stud22a|stud23|stud24|stud26|stud29|stud30|studa)\.dat$/;
// `top` = x/z extent of the body's highest face points (studs excluded): for slopes and curves it
// shows which side is the high back edge.
export function measure(id) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const studs = [], body = [];
  const visit = (ref, M, t, inStud) => {
    const text = localText(ref);
    if (text === null) throw new Error(`missing LDraw file ${ref}`);
    for (const line of text.split('\n')) {
      const f = line.trim().split(/\s+/);
      if (f[0] === '1') {
        const n = f.slice(2, 14).map(Number);
        const file = norm(f.slice(14).join(' '));
        const pos = apply(M, t, n.slice(0, 3));
        const base = file.split('/').pop();
        const isStud = STUD_TOP.test(base);
        if (isStud) studs.push(pos.map(v => Math.round(v * 100) / 100));
        visit(file, mul(M, n.slice(3, 12)), pos, inStud || isStud || /^stu/.test(base));
      } else if (f[0] === '3' || f[0] === '4') {
        const k = f[0] === '3' ? 3 : 4;
        for (let v = 0; v < k; v++) {
          const p = apply(M, t, f.slice(2 + v * 3, 5 + v * 3).map(Number));
          for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], p[a]); max[a] = Math.max(max[a], p[a]); }
          if (!inStud) body.push(p);
        }
      }
    }
  };
  visit(withDat(id), [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0], false);
  const r = v => Math.round(v * 100) / 100;
  const yTop = Math.min(...body.map(p => p[1]));
  const tp = body.filter(p => p[1] < yTop + 0.5);
  const top = { y: r(yTop), x: [r(Math.min(...tp.map(p => p[0]))), r(Math.max(...tp.map(p => p[0])))], z: [r(Math.min(...tp.map(p => p[2]))), r(Math.max(...tp.map(p => p[2])))] };
  return { min: min.map(r), max: max.map(r), studs, top };
}
const apply = (M, t, p) => [0, 1, 2].map(i => M[i * 3] * p[0] + M[i * 3 + 1] * p[1] + M[i * 3 + 2] * p[2] + t[i]);
const mul = (A, B) => { const C = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]); return C; };

// ── Packing ───────────────────────────────────────────────────────────
// One MPD text holding a main model (each part once, colour 16) plus every file it needs, stripped
// of comments and conditional lines. Edge lines (type 2) are kept: the loader uses them to decide
// which edges stay sharp when smoothing normals.
export function pack(ids) {
  const { files, missing } = closure(ids);
  if (missing.length) throw new Error(`missing LDraw files: ${missing.join(', ')}`);
  const codes = new Set(['16', '24']);
  const body = [];
  // LDrawLoader rewrites references "s/x" → "parts/s/x" and "48/x" → "p/48/x" before its cache lookup.
  const embeddedName = f => (f.startsWith('s/') ? `parts/${f}` : f.startsWith('48/') ? `p/${f}` : f);
  for (const f of files) {
    body.push(`0 FILE ${embeddedName(f)}`);
    for (const line of localText(f).split('\n')) {
      const s = line.trim();
      if (/^[1234]\s/.test(s)) {
        const f = s.split(/\s+/);
        if (f[0] === '1') f[14] = norm(f[14]);   // the loader matches embedded files by exact name
        body.push(f.join(' '));
        codes.add(f[1]);
      }
      // A Shortcut (an official part assembled from other parts, e.g. 3829c01) is drawn as one part.
      else if (/^0\s+!LDRAW_ORG\s+Shortcut\b/.test(s)) body.push(s.replace(/\s+/g, ' ').replace('Shortcut', 'Part'));
      else if (/^0\s+(BFC|!LDRAW_ORG)\b/.test(s)) body.push(s.replace(/\s+/g, ' '));
    }
    body.push('0 NOFILE');
  }
  const config = localText('../LDConfig.ldr') ?? readFileSync(join(ROOT, 'LDConfig.ldr'), 'utf8');
  const colours = config.split('\n').filter(l => {
    const m = l.match(/^\s*0\s+!COLOUR\s+\S+\s+CODE\s+(\d+)/);
    return m && codes.has(m[1]);
  }).map(l => l.trim().replace(/\s+/g, ' '));
  const main = ['0 FILE main.ldr', '0 Part geometry: The LDraw Parts Library (ldraw.org), CC BY 4.0', ...colours,
    ...ids.map(withDat).map(id => `1 16 0 0 0 1 0 0 0 1 0 0 0 1 ${id}`), '0 NOFILE'];
  return [...main, ...body].join('\n');
}
