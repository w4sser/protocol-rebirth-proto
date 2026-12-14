// Generates the low-poly Archipelago test trees from ProcThreeTree (MIT, SamG-Coder).
//   PROC_THREE_TREE=/path/to/ProcThreeTree node tools/trees/gen-archipelago-trees.mjs
// Writes nodspel/archipelago-generated-trees-data.mjs (runtime, base64) and tools/trees/archipelago-trees-test.glb (review only).
// The generator only supplies STRUCTURE (trunk/branch skeleton and where the leaf mass sits). The mesh we ship is
// our own: 4-6 sided tapered tubes plus a handful of flat-shaded crown blobs or cone tiers, vertex-coloured in the
// game palette. No textures, no leaf cards, no wind.
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(process.env.PROC_THREE_TREE ?? '/workspace/ProcThreeTree');
const { createTree } = await import(pathToFileURL(resolve(SRC, 'src/index.js')).href);

// ---------- palette (same hexes as nodspel/archipelago-painted-trees.mjs) ----------
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const PAL = {
  barkLow: hex('#6e4a33'), barkHigh: hex('#a8653a'), spruceBark: hex('#3e342c'),
  pine: ['#40592c', '#4b6631', '#577238'].map(hex), spruce: ['#1d3a2d', '#234333', '#2a4b37'].map(hex),
  birchBark: hex('#cfc9ba'), birchBarkDark: hex('#4a4540'), birch: ['#5f8238', '#6c8f3f', '#7a9a47'].map(hex),
  grey: hex('#8b8176'), greyDark: hex('#5e564e'), char: hex('#26201c'), charTip: hex('#3b322c'),
  juniper: ['#2f4a37', '#375540', '#40603f'].map(hex), hazel: ['#4f6e30', '#5b7b36', '#678840'].map(hex),
  windPine: ['#3a5229', '#46602e', '#52693a'].map(hex),
};

// ---------- deterministic random ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------- variants ----------
// height = metres in game; wScale squeezes the generator's crown width (its spruce is very broad).
const VARIANTS = [
  { id: 'pine-a', name: 'Scots pine A', species: 'Scots Pine', seed: 98, height: 5.4, crown: 'blobs', k: 8, kf: 2.3, flat: .5, trunk: 'pine', pal: 'pine', branches: 0, wScale: .75, trunkThick: 1.9 },
  { id: 'pine-b', name: 'Scots pine B', species: 'Scots Pine', seed: 311, height: 4.6, crown: 'blobs', k: 7, kf: 2.3, flat: .5, trunk: 'pine', pal: 'pine', branches: 0, wScale: .75, trunkThick: 1.9 },
  { id: 'spruce-a', name: 'Norway spruce A', species: 'Norway Spruce', seed: 42, height: 5.2, crown: 'tiers', tiers: 7, trunk: 'spruce', pal: 'spruce', branches: 0, wScale: .78 },
  { id: 'spruce-b', name: 'Norway spruce B', species: 'Norway Spruce', seed: 777, height: 4.0, crown: 'tiers', tiers: 6, trunk: 'spruce', pal: 'spruce', branches: 0, wScale: .82 },
  { id: 'birch', name: 'Silver birch', species: 'Silver Birch', seed: 17, height: 4.6, crown: 'blobs', k: 10, kf: 2.0, flat: .9, trunk: 'birch', pal: 'birch', branches: 5, wScale: .85, trunkThick: 1.4 },
  { id: 'wind-pine', name: 'Windswept island pine', species: 'Scots Pine', habit: 'storm', seed: 5, height: 3.3, crown: 'blobs', k: 6, kf: 2.0, flat: .55, trunk: 'pine', pal: 'windPine', branches: 2, wScale: .9, shear: .55, trunkThick: 1.6 },
  { id: 'dead-pine', name: 'Dead pine', species: 'Scots Pine', habit: 'dead', seed: 23, height: 4.4, crown: 'none', trunk: 'grey', branches: 14, wScale: .8, minBranchLen: .35 },
  { id: 'burnt-spruce', name: 'Burnt spruce', species: 'Norway Spruce', habit: 'charred', seed: 9, height: 4.2, crown: 'none', trunk: 'char', branches: 12, wScale: .7, minBranchLen: .3 },
  { id: 'juniper', name: 'Juniper', species: 'Rocky Mountain Juniper', seed: 4, height: 1.2, crown: 'blobs', k: 5, kf: 2.2, flat: .6, trunk: null, pal: 'juniper', branches: 0, wScale: 1.7 },
  { id: 'hazel', name: 'Hazel bush', species: 'Common Hazel', seed: 6, height: 1.25, crown: 'blobs', k: 6, kf: 2.1, flat: .65, trunk: null, pal: 'hazel', branches: 0, wScale: .95 },
];

// ---------- geometry builder (non-shared verts per face is not needed: material is flat shaded) ----------
class Mesh {
  constructor() { this.p = []; this.c = []; this.i = []; }
  v(x, y, z, col) { this.p.push(x, y, z); this.c.push(...col); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  get tris() { return this.i.length / 3; }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// tapered tube along points[] with radii[] (sides-gon), open at the bottom, closed at the tip
function tube(m, pts, radii, sides, colAt, tipCap = true) {
  const rings = [];
  for (let k = 0; k < pts.length; k++) {
    const t = norm(sub(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)]));
    let u = norm(cross(t, Math.abs(t[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), w = cross(t, u);
    const ring = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + k * .3, cs = Math.cos(a) * radii[k], sn = Math.sin(a) * radii[k];
      ring.push(m.v(pts[k][0] + u[0] * cs + w[0] * sn, pts[k][1] + u[1] * cs + w[1] * sn, pts[k][2] + u[2] * cs + w[2] * sn, colAt(k / (pts.length - 1))));
    }
    rings.push(ring);
  }
  for (let k = 0; k < rings.length - 1; k++)
    for (let s = 0; s < sides; s++) {
      const a = rings[k][s], b = rings[k][(s + 1) % sides], c = rings[k + 1][s], d = rings[k + 1][(s + 1) % sides];
      m.tri(a, b, c); m.tri(b, d, c);
    }
  if (tipCap) {
    const last = rings[rings.length - 1], tip = m.v(...pts[pts.length - 1], colAt(1));
    for (let s = 0; s < sides; s++) m.tri(last[s], last[(s + 1) % sides], tip);
  }
}

// icosahedron blob (detail 0, 20 tris), vertex jitter + random orientation
const PHI = (1 + Math.sqrt(5)) / 2;
const ICO_V = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]].map(norm);
const ICO_F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
function blob(m, c, r, rand, palette, top) {
  const ang = rand() * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang), base = palette[Math.floor(rand() * palette.length)];
  const ids = ICO_V.map(v => {
    const j = .86 + rand() * .3;
    const x = v[0] * ca - v[2] * sa, z = v[0] * sa + v[2] * ca;
    const light = .8 + .2 * Math.max(0, v[1]) + .06 * top; // brighter on top, like the painted clumps
    return m.v(c[0] + x * r[0] * j, c[1] + v[1] * r[1] * j, c[2] + z * r[2] * j, base.map(ch => Math.min(255, Math.round(ch * light))));
  });
  for (const f of ICO_F) m.tri(ids[f[0]], ids[f[1]], ids[f[2]]);
}
// drooping cone tier (8 sides, no cap)
function tier(m, cx, cz, yBase, h, rad, rand, palette, k) {
  const col = palette[Math.floor(rand() * palette.length)], sides = 8, a0 = rand() * 6.28;
  const apex = m.v(cx, yBase + h, cz, col.map(ch => Math.min(255, Math.round(ch * 1.35))));
  const ring = [];
  for (let s = 0; s < sides; s++) {
    const a = a0 + (s / sides) * Math.PI * 2, rr = rad * (.88 + rand() * .24), droop = s % 2 ? -.07 * h : 0;
    ring.push(m.v(cx + Math.cos(a) * rr, yBase + droop, cz + Math.sin(a) * rr, col.map(ch => Math.min(255, Math.round(ch * (1.12 + .1 * k))))));
  }
  for (let s = 0; s < sides; s++) m.tri(ring[s], ring[(s + 1) % sides], apex);
}

// ---------- k-means ----------
function kmeans(pts, k, rand) {
  const cs = [pts[Math.floor(rand() * pts.length)].slice()];
  while (cs.length < k) { // farthest-point init
    let best = -1, bd = -1;
    for (let i = 0; i < pts.length; i += 3) { const d = Math.min(...cs.map(c => Math.hypot(pts[i][0] - c[0], pts[i][1] - c[1], pts[i][2] - c[2]))); if (d > bd) { bd = d; best = i; } }
    cs.push(pts[best].slice());
  }
  let lab = new Array(pts.length).fill(0);
  for (let it = 0; it < 12; it++) {
    for (let i = 0; i < pts.length; i++) { let bi = 0, bd = 1e9; for (let c = 0; c < k; c++) { const d = (pts[i][0] - cs[c][0]) ** 2 + (pts[i][1] - cs[c][1]) ** 2 + (pts[i][2] - cs[c][2]) ** 2; if (d < bd) { bd = d; bi = c; } } lab[i] = bi; }
    const sum = cs.map(() => [0, 0, 0, 0]);
    pts.forEach((p, i) => { const s = sum[lab[i]]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; });
    sum.forEach((s, c) => { if (s[3]) cs[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  return cs.map((c, ci) => {
    const mem = pts.filter((_, i) => lab[i] === ci);
    const sd = [0, 1, 2].map(a => Math.sqrt(mem.reduce((s, p) => s + (p[a] - c[a]) ** 2, 0) / Math.max(1, mem.length)));
    return { c, sd, n: mem.length };
  }).filter(b => b.n > 8);
}

// ---------- build one variant ----------
function build(v) {
  const input = { species: v.species, seed: v.seed, resolution: 128, ...(v.habit ? { habit: v.habit } : {}) };
  const tree = createTree(input);
  const wood = tree.children[0].geometry, foliage = tree.children[1].geometry;
  const P = wood.attributes.position.array, grids = wood.lodGrids;
  // skeleton: ring centres + radii per grid
  const paths = []; let start = 0;
  for (let i = 0; i < grids.length; i += 3) {
    const rows = grids[i], cols = grids[i + 1], level = grids[i + 2], cen = [], rad = [];
    for (let r = 0; r <= rows; r++) {
      let cx = 0, cy = 0, cz = 0; const base = start + r * (cols + 1);
      for (let k = 0; k < cols; k++) { cx += P[(base + k) * 3]; cy += P[(base + k) * 3 + 1]; cz += P[(base + k) * 3 + 2]; }
      cx /= cols; cy /= cols; cz /= cols; let rr = 0;
      for (let k = 0; k < cols; k++) rr += Math.hypot(P[(base + k) * 3] - cx, P[(base + k) * 3 + 1] - cy, P[(base + k) * 3 + 2] - cz);
      cen.push([cx, cy, cz]); rad.push(rr / cols);
    }
    paths.push({ level, cen, rad }); start += (rows + 1) * (cols + 1);
  }
  const trunk = paths.find(p => p.level === 0);
  const b0 = trunk.cen[0], top = Math.max(...paths.map(p => Math.max(...p.cen.map(c => c[1]))));
  const hGen = top - b0[1], s = v.height / hGen, ws = s * v.wScale;
  // leaf mass
  const stride = foliage.attributes.position.count / Math.max(1, tree.stats.leaves), F = foliage.attributes.position.array, leaves = [];
  if (tree.stats.leaves) for (let l = 0; l < tree.stats.leaves; l += Math.max(1, Math.floor(tree.stats.leaves / 3000))) {
    let x = 0, y = 0, z = 0; for (let k = 0; k < stride; k++) { x += F[(l * stride + k) * 3]; y += F[(l * stride + k) * 3 + 1]; z += F[(l * stride + k) * 3 + 2]; }
    leaves.push([x / stride, y / stride, z / stride]);
  }
  // map generator space -> game space: origin at trunk base, y scaled by s, xz by ws, optional shear (wind lean)
  const rand = rng(v.seed * 7919 + 13);
  const T = p => { const y = (p[1] - b0[1]) * s; return [(p[0] - b0[0]) * ws + (v.shear ?? 0) * y * y * .12, y - .04, (p[2] - b0[2]) * ws]; };
  const m = new Mesh(), tr = v.trunk;
  const trunkCol = f => tr === 'pine' ? mix(PAL.barkLow, PAL.barkHigh, f) : tr === 'spruce' ? PAL.spruceBark : tr === 'birch' ? mix(PAL.birchBark, PAL.birchBarkDark, f > .85 ? .6 : 0) : tr === 'grey' ? mix(PAL.greyDark, PAL.grey, f) : tr === 'char' ? mix(PAL.char, PAL.charTip, f) : PAL.barkLow;
  if (tr) {
    const rowsT = 5, pick = (path, n) => Array.from({ length: n + 1 }, (_, k) => { const t = k / n * (path.cen.length - 1), a = Math.floor(t), b = Math.min(a + 1, path.cen.length - 1), f = t - a; return { c: [0, 1, 2].map(i => path.cen[a][i] + (path.cen[b][i] - path.cen[a][i]) * f), r: path.rad[a] + (path.rad[b] - path.rad[a]) * f }; });
    const tp = pick(trunk, rowsT);
    const rmul = v.trunkThick ?? 1;
    tube(m, tp.map(q => T(q.c)), tp.map((q, k) => Math.max(.035, q.r * ws * 1.0 * rmul) * (k === 0 ? 1.15 : 1)), 6, trunkCol, true);
    // main branches: longest level-1 grids, 1-2 segments
    const br = paths.filter(p => p.level === 1).map(p => ({ p, len: Math.hypot(...sub(p.cen[p.cen.length - 1], p.cen[0])) * s })).filter(b => b.len >= (v.minBranchLen ?? .5)).sort((a, b) => b.len - a.len).slice(0, v.branches);
    for (const { p } of br) {
      const n = 2, q = pick(p, n);
      tube(m, q.map(z => T(z.c)), q.map((z, k) => Math.max(.018, z.r * ws * (1 - k * .25))), 4, f => trunkCol(Math.min(1, .35 + f * .5)), true);
    }
    if (v.crown === 'none' && v.branches) { /* bare tree: twigs from level 2 give the dead silhouette some fray */
      const tw = paths.filter(p => p.level === 2).map(p => ({ p, len: Math.hypot(...sub(p.cen[p.cen.length - 1], p.cen[0])) * s })).filter(b => b.len >= .45).sort((a, b) => b.len - a.len).slice(0, 8);
      for (const { p } of tw) { const q = pick(p, 1); tube(m, q.map(z => T(z.c)), q.map((z, k) => Math.max(.014, z.r * ws * (1 - k * .5))), 3, f => trunkCol(.8), true); }
    }
  }
  const pal = PAL[v.pal];
  if (v.crown === 'blobs' && leaves.length) {
    const tl = leaves.map(T);
    const bl = kmeans(tl, v.k, rand).sort((a, b) => a.c[1] - b.c[1]);
    for (const b of bl) {
      const r = [Math.max(.2, b.sd[0] * v.kf), Math.max(.15, b.sd[1] * v.kf * v.flat * 1.4), Math.max(.2, b.sd[2] * v.kf)];
      blob(m, b.c, r.map(q => Math.min(q, v.height * .32)), rand, pal, b.c[1] / v.height);
    }
  } else if (v.crown === 'tiers' && leaves.length) {
    const tl = leaves.map(T), ys = tl.map(p => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), n = v.tiers, step = (hi - lo) / n;
    for (let t = 0; t < n; t++) {
      const y0 = lo + t * step, mem = tl.filter(p => p[1] >= y0 && p[1] < y0 + step + (t === n - 1 ? 1 : 0));
      if (mem.length < 6) continue;
      const hr = mem.map(p => Math.hypot(p[0], p[2])).sort((a, b) => a - b), rad = hr[Math.floor(hr.length * .9)] * 1.15;
      tier(m, 0, 0, y0 - step * .2, step * 2.3, Math.max(.28, rad * 1.12), rand, pal, t / (n - 1));
    }
  }
  const bb = m.p.reduce((a, _, i) => i % 3 ? a : { x0: Math.min(a.x0, m.p[i]), x1: Math.max(a.x1, m.p[i]), y1: Math.max(a.y1, m.p[i + 1]), z0: Math.min(a.z0, m.p[i + 2]), z1: Math.max(a.z1, m.p[i + 2]) }, { x0: 1e9, x1: -1e9, y1: -1e9, z0: 1e9, z1: -1e9 });
  const crownR = Math.max(Math.abs(bb.x0), Math.abs(bb.x1), Math.abs(bb.z0), Math.abs(bb.z1));
  return { v, m, height: bb.y1, crownR, tris: m.tris, verts: m.p.length / 3, genTris: tree.stats.triangles, genLeaves: tree.stats.leaves };
}

// ---------- encode ----------
const b64 = u8 => Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength).toString('base64');
const results = VARIANTS.map(build);
const entries = results.map(r => {
  const pos = Int16Array.from(r.m.p.map(x => Math.round(x * 1000))), col = Uint8Array.from(r.m.c), idx = Uint16Array.from(r.m.i);
  return { id: r.v.id, name: r.v.name, species: r.v.species, habit: r.v.habit ?? null, height: +r.height.toFixed(2), crownR: +r.crownR.toFixed(2), tris: r.tris, verts: r.verts, pos: b64(pos), col: b64(col), idx: b64(idx) };
});
const header = '// GENERATED by tools/trees/gen-archipelago-trees.mjs from ProcThreeTree (MIT, see third_party/ProcThreeTree-LICENSE). Do not edit.\n// positions: int16 millimetres, colours: uint8 rgb, indices: uint16. Flat-shaded, no normals/uvs.\n';
writeFileSync(resolve(HERE, '../../nodspel/archipelago-generated-trees-data.mjs'), header + 'export const TREE_DATA = ' + JSON.stringify(entries) + ';\n');

// ---------- GLB (review only) ----------
function glb(list) {
  const bin = [], views = [], acc = [], meshes = [], nodes = [], pad = n => (4 - n % 4) % 4;
  let off = 0;
  const push = (buf, target) => { const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength); views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target }); bin.push(b); off += b.length; const p = pad(b.length); if (p) { bin.push(Buffer.alloc(p)); off += p; } return views.length - 1; };
  list.forEach((r, n) => {
    const pos = Float32Array.from(r.m.p), col = Uint8Array.from(r.m.c), idx = Uint16Array.from(r.m.i);
    const mn = [0, 1, 2].map(a => Math.min(...r.m.p.filter((_, i) => i % 3 === a))), mx = [0, 1, 2].map(a => Math.max(...r.m.p.filter((_, i) => i % 3 === a)));
    const a0 = acc.length; acc.push({ bufferView: push(pos, 34962), componentType: 5126, count: pos.length / 3, type: 'VEC3', min: mn, max: mx });
    acc.push({ bufferView: push(col, 34962), componentType: 5121, normalized: true, count: col.length / 3, type: 'VEC3' });
    acc.push({ bufferView: push(idx, 34963), componentType: 5123, count: idx.length, type: 'SCALAR' });
    meshes.push({ name: r.v.id, primitives: [{ attributes: { POSITION: a0, COLOR_0: a0 + 1 }, indices: a0 + 2, material: 0 }] });
    nodes.push({ name: r.v.id, mesh: n, translation: [n * 3, 0, 0] });
  });
  const json = { asset: { version: '2.0', generator: 'prb17 gen-archipelago-trees (ProcThreeTree structure)' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 } }], accessors: acc, bufferViews: views, buffers: [{ byteLength: off }] };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc(pad(js.length), 32)]);
  const body = Buffer.concat(bin), total = 12 + 8 + js.length + 8 + body.length, h = Buffer.alloc(12 + 8);
  h.writeUInt32LE(0x46546C67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(total, 8); h.writeUInt32LE(js.length, 12); h.writeUInt32LE(0x4E4F534A, 16);
  const h2 = Buffer.alloc(8); h2.writeUInt32LE(body.length, 0); h2.writeUInt32LE(0x004E4942, 4);
  return Buffer.concat([h, js, h2, body]);
}
writeFileSync(resolve(HERE, 'archipelago-trees-test.glb'), glb(results));

let total = 0;
for (const r of results) { total += r.tris; console.log(r.v.id.padEnd(13), 'h', r.height.toFixed(2), 'crownR', r.crownR.toFixed(2), 'tris', r.tris, 'verts', r.verts, '(generator full:', r.genTris, 'tris,', r.genLeaves, 'leaves)'); }
console.log('variants', results.length, 'total tris', total);
