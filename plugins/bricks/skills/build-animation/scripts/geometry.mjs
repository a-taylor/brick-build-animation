// Exact part geometry for the checker, from the LDraw files.
//
// Every placed part becomes a set of triangles in world LDU (20 per stud, 8 per plate, +y up), plus
// the studs it has (from the LDraw stud primitives it is built from). With these the checker can ask,
// for ANY part, without hand-written rules:
//   - collide(A, B): do the two parts' surfaces cross? Parts that only touch (a brick resting on a
//     plate, a stud tangent to a wall) do not count: each triangle is shrunk by EPS first.
//   - grips(A, B): which of A's studs are held by B (B has walls or tubes against the stud's side).
//   - joints(A, B): the other ways real parts join: a bar (or handle) in a hole or a clip, and the
//     fingers of a locking hinge. See "Connectors" below.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { localText, norm, STUD_TOP, ROOT } from './ldraw.mjs';

const EPS = Number(process.env.GEOM_EPS || 0.8);          // LDU: contact tolerance (0.3 mm). Official set 4436 has a 0.6–0.8 LDU touch (steering wheel vs windscreen)
const GRIP = 1.2;         // LDU: B must come this close to a stud's side to hold it
const CELL = 10;          // LDU: bucket size for triangle lookups

// ── Part models (LDraw coordinates, cached) ──────────────────────────
const models = new Map();
const apply = (M, t, p) => [0, 1, 2].map(i => M[i * 3] * p[0] + M[i * 3 + 1] * p[1] + M[i * 3 + 2] * p[2] + t[i]);
const mul = (A, B) => { const C = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]); return C; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = a => Math.hypot(a[0], a[1], a[2]);

// ── Connectors ───────────────────────────────────────────────────────
// LDraw has no connection data, so bars, holes, clips and hinges are read from the primitives a part
// is built from (verified on the mined sets with check-omr.mjs --all):
//   bar:    a full cylinder of radius 4 LDU (a 3.18 mm bar), faces out, 6+ LDU long, not inside a
//           hollow-stud primitive. Bars, antennas, handles. Also the solid pin under 1xN plates and
//           bricks (stud3): it fits an open stud the same way.
//   socket: a radius-4 cylinder that faces in or is only part of a circle (a clip's jaws), the hole
//           of an open stud (stud2, stud2a), and axle holes (axlehol*). A bar in a socket is a joint.
//   hinge:  a locking-hinge finger primitive (clh3, clh4, clh6: see HINGE_AXIS); two on one axis are a joint.
// assets/connectors.json corrects parts these rules get wrong: { "<id>": { "bars": [[[x,y,z],[x,y,z]], …],
// "sockets": [...], "noBars": true, "noSockets": true } } in the part's LDraw frame.
const CYL = /^(\d+)-(\d+)(cyli|cylo|cyli2|cylc|cyls)\.dat$/;
const HOLLOW = /^(stud2|stud2a)\.dat$/, PIN = /^(stud3|stud3a)\.dat$/, AXLEHOLE = /^axlehol\d*\.dat$/, HINGE = /^clh\d+\.dat$/;
const BAR_R = [3.5, 4.5];
// Each locking-hinge finger primitive's pin axis (point, direction) in its own frame, measured from its
// geometry and checked on set 60054's lamp (30552's clh3 and 44302a's clh4 meet on one line). Finger
// primitives not listed here are ignored until measured.
const HINGE_AXIS = { 'clh3.dat': [[0, 0, -10], [1, 0, 0]], 'clh6.dat': [[0, 0, -10], [1, 0, 0]], 'clh4.dat': [[0, 0, 4], [1, 0, 0]] };
const FIXES_FILE = join(ROOT, '..', 'connectors.json');
const FIXES = existsSync(FIXES_FILE) ? JSON.parse(readFileSync(FIXES_FILE, 'utf8')) : {};
// Collinear segments that touch or overlap become one (a bar drawn in pieces).
function mergeSegments(segs) {
  const out = [];
  for (const s of segs) {
    const u = unit(sub(s[1], s[0]));
    const m = out.find(o => {
      const v = unit(sub(o[1], o[0]));
      if (Math.abs(dot(u, v)) < 0.9986 || lineDist(o, s[0]) > 0.3 || lineDist(o, s[1]) > 0.3) return false;
      const L = len(sub(o[1], o[0])), a = dot(sub(s[0], o[0]), v), b = dot(sub(s[1], o[0]), v);
      return Math.max(a, b) >= -0.3 && Math.min(a, b) <= L + 0.3;
    });
    if (!m) { out.push([s[0], s[1]]); continue; }
    const v = unit(sub(m[1], m[0])), ts = [0, len(sub(m[1], m[0])), dot(sub(s[0], m[0]), v), dot(sub(s[1], m[0]), v)];
    const lo = Math.min(...ts), hi = Math.max(...ts), o = m[0];
    m[0] = o.map((c, i) => c + v[i] * lo); m[1] = o.map((c, i) => c + v[i] * hi);
  }
  return out;
}

export function partModel(id) {
  const key = norm(id.endsWith('.dat') ? id : id + '.dat');
  if (models.has(key)) return models.get(key);
  const tris = [], studs = [], bars = [], sockets = [], hinges = [], partial = [];
  const visit = (ref, M, t, inv = false, ctx = '') => {
    const text = localText(ref);
    if (text === null) throw new Error(`missing LDraw file ${ref}`);
    let invNext = false;
    for (const line of text.split('\n')) {
      const f = line.trim().split(/\s+/);
      if (f[0] === '0' && f[1] === 'BFC' && f[2] === 'INVERTNEXT') { invNext = true; continue; }
      if (f[0] === '1') {
        const n = f.slice(2, 14).map(Number), file = norm(f.slice(14).join(' '));   // names can contain spaces (parts embedded in a model)
        const M2 = mul(M, n.slice(3, 12)), t2 = apply(M, t, n.slice(0, 3));
        const base = file.split('/').pop(), inv2 = inv !== invNext;   // only INVERTNEXT turns a surface inside out; a mirroring matrix doesn't
        invNext = false;
        const c = base.match(CYL);
        if (c) {
          const r = len(apply(M2, [0, 0, 0], [1, 0, 0])), r2 = len(apply(M2, [0, 0, 0], [0, 0, 1])), end = apply(M2, t2, [0, 1, 0]);
          if (Math.abs(r - r2) < 0.2 && r >= BAR_R[0] && r <= BAR_R[1] && len(sub(end, t2)) > 0.5) {
            const full = c[1] === c[2] && c[3] !== 'cyls';
            if (!full && !ctx && /^cyl[io]/.test(c[3])) { partial.push({ seg: [t2, end], frac: c[1] / c[2], inv: inv2 }); }
            else if (ctx === 'pin') bars.push([t2, end]);
            else if (!ctx && full && !inv2 && len(sub(end, t2)) >= 6) bars.push([t2, end]);
            else if (ctx || inv2) sockets.push([t2, end]);
          }
        } else if (AXLEHOLE.test(base)) sockets.push([t2, apply(M2, t2, [0, 1, 0])]);
        else if (HINGE.test(base) && HINGE_AXIS[base]) {
          const [pt, dir] = HINGE_AXIS[base];
          hinges.push({ type: base.replace('.dat', ''), at: apply(M2, t2, pt), axis: unit(apply(M2, [0, 0, 0], dir)) });
        }

        if (STUD_TOP.test(file.split('/').pop())) {
          // stud primitive: base centre at its origin, 4 LDU tall along its −y, radius 6. Parts may
          // stretch it (3665a's open stud starts 4 LDU inside the body, scaled ×2), so keep the tip.
          const tip = apply(M2, t2, [0, -4, 0]), rim = apply(M2, t2, [6, 0, 0]), ax = sub(tip, t2), l = len(ax);
          studs.push({ tip, d: ax.map(v => v / l), r: len(sub(rim, t2)) });
        }
        visit(file, M2, t2, inv2, ctx || (PIN.test(base) ? 'pin' : HOLLOW.test(base) || AXLEHOLE.test(base) ? 'hole' : ''));
      } else if (f[0] === '3' || f[0] === '4') {
        invNext = false;
        const P = []; for (let v = 0; v < +f[0]; v++) P.push(apply(M, t, f.slice(2 + v * 3, 5 + v * 3).map(Number)));
        tris.push([P[0], P[1], P[2]]);
        if (P.length === 4) tris.push([P[0], P[2], P[3]]);
      }
    }
  };
  visit(key, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0]);
  // Partial cylinders: pieces on one axis that together go all the way round are one cylinder (6157's
  // pins are two halves); what's left is a clip's jaws, a socket.
  const used = new Set();
  partial.forEach((p, i) => {
    if (used.has(i)) return;
    const group = [i];
    partial.forEach((q, j) => {
      if (j <= i || used.has(j) || q.inv !== p.inv) return;
      const u = unit(sub(p.seg[1], p.seg[0])), v = unit(sub(q.seg[1], q.seg[0]));
      if (Math.abs(dot(u, v)) > 0.9986 && lineDist(p.seg, q.seg[0]) < 0.3 && lineDist(p.seg, q.seg[1]) < 0.3) group.push(j);
    });
    const whole = group.reduce((s, k) => s + partial[k].frac, 0) >= 0.999;
    if (whole) group.forEach(k => used.add(k));
    const segs = whole ? group.map(k => partial[k].seg) : [p.seg];
    used.add(i);
    for (const seg of segs) (whole && !p.inv && len(sub(seg[1], seg[0])) >= 6 ? bars : sockets).push(seg);
  });
  const fix = FIXES[key.replace(/\.dat$/, '')] || {};
  const m = {
    tris, studs, hinges,
    bars: mergeSegments([...(fix.noBars ? [] : bars), ...(fix.bars || [])]),
    sockets: mergeSegments([...(fix.noSockets ? [] : sockets), ...(fix.sockets || [])]),
  };
  models.set(key, m);
  return m;
}

// ── Placing: page entry {id, x, y, z (scene units, 1 = 1 stud), ry, rx} → world LDU ─────────
// The page loads LDraw rotated 180° about z (LDraw −y is up), scales by 1/20, then turns by
// rotation.x = rx and rotation.y = ry (order YXZ: R = Ry·Rx).
function entryMatrix(e) {
  if (e.m) return mul(e.m, [-1, 0, 0, 0, -1, 0, 0, 0, 1]);       // full rotation (ldrawAt in the template)
  const cy = Math.cos(e.ry || 0), sy = Math.sin(e.ry || 0), cx = Math.cos(e.rx || 0), sx = Math.sin(e.rx || 0);
  const Ry = [cy, 0, sy, 0, 1, 0, -sy, 0, cy], Rx = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
  return mul(mul(Ry, Rx), [-1, 0, 0, 0, -1, 0, 0, 0, 1]);
}
export function placePart(entries) {
  const tris = [], studs = [], bars = [], sockets = [], hinges = [];
  for (const e of entries) {
    const M = e.M || entryMatrix(e), t = e.t || [e.x * 20, e.y * 20, e.z * 20];   // e.M/e.t: raw LDraw placement
    const m = partModel(e.id);
    for (const T of m.tris) tris.push(T.map(p => apply(M, t, p)));
    for (const s of m.studs) studs.push({ tip: apply(M, t, s.tip), d: apply(M, [0, 0, 0], s.d), r: s.r });
    for (const b of m.bars) bars.push(b.map(p => apply(M, t, p)));
    for (const b of m.sockets) sockets.push(b.map(p => apply(M, t, p)));
    for (const h of m.hinges) hinges.push({ type: h.type, at: apply(M, t, h.at), axis: unit(apply(M, [0, 0, 0], h.axis)) });
  }
  const box = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  const tb = tris.map(T => {
    const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (const p of T) for (let a = 0; a < 3; a++) { b[2 * a] = Math.min(b[2 * a], p[a]); b[2 * a + 1] = Math.max(b[2 * a + 1], p[a]); }
    for (let a = 0; a < 6; a++) box[a] = a % 2 ? Math.max(box[a], b[a]) : Math.min(box[a], b[a]);
    return b;
  });
  return { tris, tb, studs, bars, sockets, hinges, box, grid: null, shrunk: null };
}

const boxesTouch = (A, B, pad = 0) => A[0] <= B[1] + pad && B[0] <= A[1] + pad && A[2] <= B[3] + pad && B[2] <= A[3] + pad && A[4] <= B[5] + pad && B[4] <= A[5] + pad;
export const near = (A, B, pad = 2) => boxesTouch(A.box, B.box, pad);

function grid(P) {
  if (P.grid) return P.grid;
  const g = new Map();
  P.tb.forEach((b, i) => {
    for (let x = Math.floor(b[0] / CELL); x <= Math.floor(b[1] / CELL); x++)
      for (let y = Math.floor(b[2] / CELL); y <= Math.floor(b[3] / CELL); y++)
        for (let z = Math.floor(b[4] / CELL); z <= Math.floor(b[5] / CELL); z++) {
          const k = `${x},${y},${z}`; if (!g.has(k)) g.set(k, []); g.get(k).push(i);
        }
  });
  return (P.grid = g);
}
function query(P, b) {               // triangle indices whose buckets meet box b
  const g = grid(P), out = new Set();
  for (let x = Math.floor(b[0] / CELL); x <= Math.floor(b[1] / CELL); x++)
    for (let y = Math.floor(b[2] / CELL); y <= Math.floor(b[3] / CELL); y++)
      for (let z = Math.floor(b[4] / CELL); z <= Math.floor(b[5] / CELL); z++)
        for (const i of g.get(`${x},${y},${z}`) || []) out.add(i);
  return out;
}

// ── Collision ────────────────────────────────────────────────────────
function shrunk(P) {                 // every triangle pulled EPS toward its centroid
  if (P.shrunk) return P.shrunk;
  return (P.shrunk = P.tris.map(T => {
    const c = [0, 1, 2].map(a => (T[0][a] + T[1][a] + T[2][a]) / 3);
    return T.map(p => { const d = sub(c, p), l = len(d); return l <= EPS ? c : p.map((v, a) => v + d[a] * EPS / l); });
  }));
}
const unit = a => { const l = len(a); return l ? a.map(v => v / l) : a; };
// Distance from point p to the infinite line through segment s.
function lineDist(s, p) { const u = unit(sub(s[1], s[0])), v = sub(p, s[0]), along = dot(v, u); return len(v.map((c, i) => c - u[i] * along)); }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function segHitsTri(p, q, T) {       // Möller–Trumbore, segment p→q; returns the hit point or null
  const e1 = sub(T[1], T[0]), e2 = sub(T[2], T[0]), dir = sub(q, p);
  const h = cross(dir, e2), a = dot(e1, h);
  if (Math.abs(a) < 1e-9) return null;
  const f = 1 / a, s = sub(p, T[0]), u = f * dot(s, h);
  if (u < 0 || u > 1) return null;
  const qq = cross(s, e1), v = f * dot(dir, qq);
  if (v < 0 || u + v > 1) return null;
  const t = f * dot(e2, qq);
  return t >= 0 && t <= 1 ? p.map((c, i) => c + dir[i] * t) : null;
}
function trisCross(A, B) {
  const na = cross(sub(A[1], A[0]), sub(A[2], A[0])), nb = cross(sub(B[1], B[0]), sub(B[2], B[0]));
  const la = len(na), lb = len(nb);
  if (la < 1e-9 || lb < 1e-9) return null;
  if (Math.abs(dot(na, nb)) / (la * lb) > 0.9995 && Math.abs(dot(sub(B[0], A[0]), na) / la) < 0.05) return null;   // coplanar: touching faces
  for (let k = 0; k < 3; k++) { const h = segHitsTri(A[k], A[(k + 1) % 3], B); if (h) return h; }
  for (let k = 0; k < 3; k++) { const h = segHitsTri(B[k], B[(k + 1) % 3], A); if (h) return h; }
  return null;
}
// Returns a point (world LDU) where the parts' surfaces cross, or null. excuse(h) → true skips a
// crossing (inside a joint, where LDraw draws a press fit without room for it).
export function collide(A, B, excuse = null) {
  if (!boxesTouch(A.box, B.box, -EPS)) return null;
  const R = [Math.max(A.box[0], B.box[0]), Math.min(A.box[1], B.box[1]), Math.max(A.box[2], B.box[2]),
             Math.min(A.box[3], B.box[3]), Math.max(A.box[4], B.box[4]), Math.min(A.box[5], B.box[5])];
  const SA = shrunk(A), SB = shrunk(B);
  for (const i of query(A, R)) {
    if (!boxesTouch(A.tb[i], R)) continue;
    for (const j of query(B, A.tb[i])) {
      if (!boxesTouch(A.tb[i], B.tb[j])) continue;
      const h = trisCross(SA[i], SB[j]);
      if (h && !(excuse && excuse(h))) return h;
    }
  }
  return null;
}

// ── Grip ─────────────────────────────────────────────────────────────
function closestOnTri(p, [a, b, c]) {    // Ericson, Real-Time Collision Detection 5.1.5
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return a.map((x, i) => x + ab[i] * v); }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return a.map((x, i) => x + ac[i] * w); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return b.map((x, i) => x + (c[i] - b[i]) * w); }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return a.map((x, i) => x + ab[i] * v + ac[i] * w);
}
function distTo(P, p, maxD) {
  let best = Infinity;
  for (const i of query(P, [p[0] - maxD, p[0] + maxD, p[1] - maxD, p[1] + maxD, p[2] - maxD, p[2] + maxD])) {
    const q = closestOnTri(p, P.tris[i]);
    best = Math.min(best, len(sub(p, q)));
    if (best <= maxD) return best;
  }
  return best;
}
// ── Stickers ─────────────────────────────────────────────────────────
// Points (world LDU) `out` LDU off a sticker's face, on a grid inset 2 LDU from its edges. `dir` is
// the face in the page entry's own frame (the template's sticker().local); a side face stops at the
// body's top (LDraw y = 0), below the studs, as the page draws it.
export function facePoints(e, dir, out = 1, n = 4) {
  const d = [-dir[0], -dir[1], dir[2]];                            // page frame → LDraw frame
  const k = d.findIndex(v => v !== 0), s = d[k];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const T of partModel(e.id).tris) for (const p of T) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); }
  if (k !== 1) lo[1] = Math.max(lo[1], 0);
  const [a, b] = [0, 1, 2].filter(i => i !== k), pts = [];
  const along = (i, t) => lo[i] + 2 + (hi[i] - lo[i] - 4) * t;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const p = [0, 0, 0];
    p[k] = (s > 0 ? hi[k] : lo[k]) + s * out;
    p[a] = along(a, (i + 0.5) / n); p[b] = along(b, (j + 0.5) / n);
    pts.push(apply(entryMatrix(e), [e.x * 20, e.y * 20, e.z * 20], p));
  }
  return pts;
}
// True if part P has a surface within maxD LDU of point p.
export const nearSurface = (P, p, maxD) => distTo(P, p, maxD) <= maxD;

// The studs of A that B holds: B has material against the stud's side, 2 LDU below its tip.
export function grips(A, B) {
  const held = [];
  for (const s of A.studs) {
    const mid = s.tip.map((v, i) => v - s.d[i] * 2);
    if (mid[0] < B.box[0] - 8 || mid[0] > B.box[1] + 8 || mid[1] < B.box[2] - 8 || mid[1] > B.box[3] + 8 || mid[2] < B.box[4] - 8 || mid[2] > B.box[5] + 8) continue;
    const u = Math.abs(s.d[1]) < 0.9 ? cross(s.d, [0, 1, 0]) : cross(s.d, [1, 0, 0]);
    const ul = len(u), uu = u.map(x => x / ul), vv = cross(s.d, uu);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, p = mid.map((v, i) => v + s.r * (Math.cos(a) * uu[i] + Math.sin(a) * vv[i]));
      if (distTo(B, p, GRIP) <= GRIP) { held.push(s); break; }
    }
  }
  return held;
}

// The stud of P (if any) whose body contains point h: used to say "a stud of X pushes into Y".
export function studAt(P, h) {
  return P.studs.find(s => {
    const v = sub(h, s.tip), along = -dot(v, s.d);
    if (along < -EPS || along > 4 + EPS) return false;
    const radial = len(v.map((c, i) => c + s.d[i] * along));
    return radial <= s.r + EPS;
  }) || null;
}

// ── Joints that are not studs ────────────────────────────────────────
// A bar of one part lying along a socket of the other (parallel within 3°, axes within 1 LDU, at least
// 2 LDU of the socket on the bar), or two hinge fingers on one axis (within 1.5 LDU, centres at most
// 12 LDU apart along it). Returns [{ kind: 'bar' | 'hinge', seg: [p0, p1] (the joint's axis, world LDU),
// barOf: 'A' | 'B', bar, socket }].
const PAR = Math.cos(3 * Math.PI / 180);
function barInSocket(bar, sock) {
  const u = unit(sub(bar[1], bar[0])), v = unit(sub(sock[1], sock[0]));
  if (Math.abs(dot(u, v)) < PAR || lineDist(bar, sock[0]) > 1 || lineDist(bar, sock[1]) > 1) return null;
  const L = len(sub(bar[1], bar[0])), a = dot(sub(sock[0], bar[0]), u), b = dot(sub(sock[1], bar[0]), u);
  const lo = Math.max(0, Math.min(a, b)), hi = Math.min(L, Math.max(a, b));
  if (hi - lo < Math.min(2, Math.abs(b - a) * 0.9)) return null;
  return [bar[0].map((c, i) => c + u[i] * lo), bar[0].map((c, i) => c + u[i] * hi)];
}
export function joints(A, B) {
  const out = [];
  for (const [P, Q, barOf] of [[A, B, 'A'], [B, A, 'B']])
    for (const bar of P.bars || []) for (const sock of Q.sockets || []) {
      const seg = barInSocket(bar, sock);
      if (seg) out.push({ kind: 'bar', seg, barOf, bar, socket: sock });
    }
  for (const h of A.hinges || []) for (const g of B.hinges || []) {
    if (Math.abs(dot(h.axis, g.axis)) < PAR) continue;
    const s = [h.at, h.at.map((c, i) => c + h.axis[i])];
    if (lineDist(s, g.at) > 1.5 || Math.abs(dot(sub(g.at, h.at), h.axis)) > 12) continue;
    out.push({ kind: 'hinge', seg: [h.at, g.at], types: [h.type, g.type] });
  }
  return out;
}
// Is point h inside a joint: within r LDU of its axis segment (bar 6, hinge 12)?
export function inJoint(js, h) {
  return js.some(j => {
    const d = sub(j.seg[1], j.seg[0]), L = len(d), u = L ? d.map(v => v / L) : [0, 0, 0];
    const t = Math.max(0, Math.min(L, dot(sub(h, j.seg[0]), u)));
    return len(sub(h, j.seg[0].map((c, i) => c + u[i] * t))) <= (j.kind === 'hinge' ? 12 : 6);
  });
}
