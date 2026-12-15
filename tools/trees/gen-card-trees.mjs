// Bakes the two LEAF-CARD trees (Scots pine, silver birch) from ProcThreeTree structure.
//   PROC_THREE_TREE=/path/to/ProcThreeTree node tools/trees/gen-card-trees.mjs
// Writes nodspel/archipelago-card-trees-data.mjs. The trunk/branch skeleton and leaf-cluster positions come from ProcThreeTree (MIT).
// The crown is NOT its leaf geometry: it is many small intersecting quads (cards) placed at the leaf clusters. The runtime paints
// them with a procedural alpha-cutout leaf texture. Each card vertex carries a SPHERIZED normal (pointing out of its crown blob),
// a dark-inside to sunlit-tips colour, and a sway weight.
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hex, mix, rng, Mesh, sub, cross, norm, tube, kmeans } from './lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(process.env.PROC_THREE_TREE ?? '/workspace/ProcThreeTree');
const { createTree } = await import(pathToFileURL(resolve(SRC, 'src/index.js')).href);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ramp = (stops, t) => { const n = stops.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)); return lerp3(stops[i], stops[i + 1], f - i).map(Math.round); };
// rotate v around unit axis k by angle a (Rodrigues)
const rot = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = v[0] * k[0] + v[1] * k[1] + v[2] * k[2], x = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]]; return [0, 1, 2].map(i => v[i] * c + x[i] * s + k[i] * d * (1 - c)); };

const PAL = {
  barkLow: hex('#6e4a33'), barkHigh: hex('#a8653a'),
  birchWhite: hex('#d8d3c4'), birchGrey: hex('#b9b4a6'), birchDark: hex('#2e2a27'),
  // dark interior -> sunlit tips. The texture multiplies these by ~0.8, so they run a little brighter than the painted crowns.
  pine: [hex('#2f4d26'), hex('#4d7233'), hex('#76a03d'), hex('#a4c35a')],
  // v3 Scots pine: deeper, slightly bluish dark green
  pineDark: [hex('#16291f'), hex('#22392a'), hex('#31503a'), hex('#45684a')],
  // v5 (v3.1): about a third of the way from the v3 dark crown toward the v4 mid-dark crown
  pineV5: [hex('#1a3023'), hex('#28442f'), hex('#3a5d3e'), hex('#53794e')],
  barkGrey: hex('#8a7563'), barkGreyDark: hex('#5e4d40'), barkOrange: hex('#d9854a'), barkOrangeLight: hex('#f0aa70'), barkCrack: hex('#46352a'),
  birch: [hex('#3f5f2e'), hex('#6a9238'), hex('#9ec046'), hex('#cddb6a')],
};

const TREES = [
  { id: 'card-pine', name: 'Scots pine (cards)', species: 'Scots Pine', seed: 98, height: 5.4, wScale: .8, kind: 'pine', K: 40, minY: .3, blobs: 3, cards: 3, size: 1.1, branches: 7, rows: 5, trunkThick: 1.8 },
  { id: 'card-birch', name: 'Silver birch (cards)', species: 'Silver Birch', seed: 17, height: 4.8, wScale: 1.2, kind: 'birch', K: 30, minY: .36, blobs: 2, cards: 3, size: 1.0, branches: 10, rows: 14, trunkThick: 1.3 },
];

// Scots pine trunk: 6-sided, several rings, flaky mottled bark. Every quad gets its OWN vertices so flat shading shows each
// flake as a patch: lower trunk grey-brown with dark cracks, higher up warm orange plates with darker gaps between them
// (real Scots pine bark turns orange and papery toward the crown).
function mottledTrunk(w, pts, radii, seed) {
  const sides = 6, rings = [];
  for (let k = 0; k < pts.length; k++) {
    const tg = norm(sub(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)]));
    let u = norm(cross(tg, Math.abs(tg[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), ww = cross(tg, u);
    const ring = [];
    for (let sd = 0; sd <= sides; sd++) {
      const a = (sd / sides) * Math.PI * 2 + k * .2, cs = Math.cos(a) * radii[k], sn = Math.sin(a) * radii[k];
      ring.push([pts[k][0] + u[0] * cs + ww[0] * sn, pts[k][1] + u[1] * cs + ww[1] * sn, pts[k][2] + u[2] * cs + ww[2] * sn]);
    }
    rings.push(ring);
  }
  const flake = (k, sd) => {
    const f = k / (pts.length - 2), band = Math.floor(k / 1), h = hash(band * 7.3 + sd * 3.1 + seed), h2 = hash(band * 2.9 - sd * 5.7 + seed * .37);
    const orange = clamp((f - .22) / .32, 0, 1);
    if (h < .18) return mix(PAL.barkCrack, PAL.barkGreyDark, orange * .6);                          // cracks / gaps between plates
    if (orange > .45) return h2 > .4 ? mix(PAL.barkOrange, PAL.barkOrangeLight, h2) : mix(PAL.barkOrange, PAL.barkGrey, .5);
    return h2 > .5 ? mix(PAL.barkGrey, PAL.barkOrange, .2 + orange * .6) : mix(PAL.barkGrey, PAL.barkGreyDark, h2 * .8);
  };
  const V = (p, col) => w.v(p[0], p[1], p[2], col);
  for (let k = 0; k < rings.length - 1; k++)
    for (let sd = 0; sd < sides; sd++) {
      const col = flake(k, sd);
      const a = V(rings[k][sd], col), b = V(rings[k][sd + 1], col), c = V(rings[k + 1][sd], col), d = V(rings[k + 1][sd + 1], col);
      w.tri(a, b, c); w.tri(b, d, c);
    }
  const top = pts[pts.length - 1], tip = V(top, PAL.barkOrange);
  for (let sd = 0; sd < sides; sd++) w.tri(V(rings[rings.length - 1][sd], PAL.barkOrange), V(rings[rings.length - 1][sd + 1], PAL.barkOrange), tip);
}

const PINE = { rows: 8, limbs: 8, secondaries: 8, merge: .62, cards: 2, size: 1.3, minTipY: .5, plateScale: .78 };

function build(t) {
  const tree = createTree({ species: t.species, seed: t.seed, resolution: 128 });
  const wood = tree.children[0].geometry, foliage = tree.children[1].geometry;
  const P = wood.attributes.position.array, grids = wood.lodGrids;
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
  const trunk = paths.find(p => p.level === 0), b0 = trunk.cen[0], top = Math.max(...paths.map(p => Math.max(...p.cen.map(c => c[1]))));
  const s = t.height / (top - b0[1]), ws = s * t.wScale;
  const T = p => [(p[0] - b0[0]) * ws, (p[1] - b0[1]) * s - .04, (p[2] - b0[2]) * ws];
  const stride = foliage.attributes.position.count / Math.max(1, tree.stats.leaves), F = foliage.attributes.position.array, leaves = [];
  for (let l = 0; l < tree.stats.leaves; l += Math.max(1, Math.floor(tree.stats.leaves / 4000))) {
    let x = 0, y = 0, z = 0; for (let k = 0; k < stride; k++) { x += F[(l * stride + k) * 3]; y += F[(l * stride + k) * 3 + 1]; z += F[(l * stride + k) * 3 + 2]; }
    leaves.push(T([x / stride, y / stride, z / stride]));
  }
  const rand = rng(t.seed * 7919 + 29);

  // ---- wood ----
  const w = new Mesh(), birch = t.kind === 'birch';
  const pick = (path, n) => Array.from({ length: n + 1 }, (_, k) => { const u = k / n * (path.cen.length - 1), a = Math.floor(u), b = Math.min(a + 1, path.cen.length - 1), f = u - a; return { c: [0, 1, 2].map(i => path.cen[a][i] + (path.cen[b][i] - path.cen[a][i]) * f), r: path.rad[a] + (path.rad[b] - path.rad[a]) * f }; });
  const tp = pick(trunk, birch ? t.rows : PINE.rows);
  const trunkCol = f => {
    if (!birch) return mix(PAL.barkLow, PAL.barkHigh, f);
    const k = Math.round(f * t.rows), h = hash(k * 3.7 + t.seed), up = f > .8;
    return h > .6 || up && h > .35 ? PAL.birchDark : mix(PAL.birchWhite, PAL.birchGrey, hash(k + 9));
  };
  const trunkR = tp.map((q, k) => Math.max(.035, q.r * ws * t.trunkThick) * (k === 0 ? 1.15 : 1));
  // Scots pine: the generator's root flare (x1.15 base) read as a thick foot, so the base ring is only slightly wider than the ring above it.
  if (!birch) trunkR[0] = Math.min(trunkR[0], trunkR[1] * 1.2);
  if (birch) tube(w, tp.map(q => T(q.c)), trunkR, 6, trunkCol, true);
  else mottledTrunk(w, tp.map(q => T(q.c)), trunkR, t.seed);
  const pineTips = [];
  if (birch) {
    const br = paths.filter(p => p.level === 1).map(p => ({ p, len: Math.hypot(...sub(p.cen[p.cen.length - 1], p.cen[0])) * s })).filter(b => b.len >= .5).sort((a, b) => b.len - a.len).slice(0, t.branches);
    for (const { p } of br) { const q = pick(p, 2); tube(w, q.map(z => T(z.c)), q.map((z, k) => Math.max(.018, z.r * ws * (1 - k * .25))), 4, f => mix(PAL.birchGrey, PAL.birchDark, f), true); }
  } else {
    // Scots pine: draw the bare branch structure (primary limbs + the longer secondary branches) so the inner crown stays open
    const limb = paths.filter(p => p.level === 1 && p.cen[0][1] > 1 && T(p.cen[p.cen.length - 1])[1] >= PINE.minTipY * t.height).map(p => ({ p, len: Math.hypot(...sub(p.cen[p.cen.length - 1], p.cen[0])) })).sort((a, b) => a.p.cen[0][1] - b.p.cen[0][1]).filter((_, i, all) => i % Math.max(1, Math.ceil(all.length / PINE.limbs)) === 0 || i === all.length - 1).map(x => x.p);
    const second = paths.filter(p => p.level === 2 && T(p.cen[p.cen.length - 1])[1] >= PINE.minTipY * t.height).map(p => ({ p, len: Math.hypot(...sub(p.cen[p.cen.length - 1], p.cen[0])) })).sort((a, b) => b.len - a.len).slice(0, PINE.secondaries).map(x => x.p);
    const bcol = f => mix(PAL.barkGrey, PAL.barkOrange, .35 + f * .55);
    for (const p of limb) { const q = pick(p, 2); tube(w, q.map(z => T(z.c)), q.map((z, k) => Math.max(.016, z.r * ws * 1.25 * (1 - k * .18))), 3, bcol, true); }
    for (const p of second) { const q = pick(p, 1); tube(w, q.map(z => T(z.c)), q.map((z, k) => Math.max(.011, z.r * ws * 1.1 * (1 - k * .3))), 3, bcol, true); }
    // needle tufts sit at the branch tips: outer ends of the secondary branches (and primary tips that carry no secondary)
    for (const p of second) { const e = p.cen[p.cen.length - 1], m = p.cen[Math.max(0, p.cen.length - 3)]; pineTips.push({ c: T(e), d: norm(sub(T(e), T(m))) }); }
    for (const p of limb) { const e = p.cen[p.cen.length - 1]; if (!second.some(q => Math.hypot(...sub(q.cen[0], e)) < 1.2)) { const m = p.cen[p.cen.length - 3]; pineTips.push({ c: T(e), d: norm(sub(T(e), T(m))) }); } }
  }

  // ---- crown cards ----
  const lows = leaves.filter(p => p[1] >= t.minY * t.height);
  let clusters = kmeans(lows.length > 200 ? lows : leaves, t.K, rand);                       // leaf clusters -> where tufts/sprigs go
  if (!birch) {
    // pine: one tuft per branch tip, duplicates merged, spread out so the clumps stay separate
    const tips = [];
    for (const tp2 of pineTips) if (!tips.some(q => Math.hypot(...sub(q.c, tp2.c)) < PINE.merge)) tips.push(tp2);
    clusters = tips.map(q => ({ c: q.c, d: q.d }));
  }
  // pine: one crown blob, so the spherized normals light the whole crown as one soft volume
  const blobs = birch ? kmeans(clusters.map(c => c.c), t.blobs, rand).map(b => ({ c: b.c })) : [{ c: [0, 1, 2].map(i => clusters.reduce((s, c) => s + c.c[i], 0) / clusters.length) }];
  // blob radius: farthest assigned cluster
  const nearest = p => { let bi = 0, bd = 1e9; blobs.forEach((b, i) => { const d = Math.hypot(p[0] - b.c[0], (p[1] - b.c[1]) * 1.25, p[2] - b.c[2]); if (d < bd) { bd = d; bi = i; } }); return bi; };
  blobs.forEach(b => b.R = .01);
  for (const c of clusters) { const b = blobs[nearest(c.c)]; b.R = Math.max(b.R, Math.hypot(c.c[0] - b.c[0], (c.c[1] - b.c[1]) * 1.25, c.c[2] - b.c[2]) + t.size * .55); }
  const ys = clusters.map(c => c.c[1]), yLo = Math.min(...ys), yHi = Math.max(...ys);
  const L = { p: [], n: [], uv: [], c: [], w: [], i: [] };
  let quads = 0;
  for (const cl of clusters) {
    const bi = nearest(cl.c), blob = blobs[bi];
    const nCards = birch ? t.cards : PINE.cards;
    for (let ci = 0; ci < nCards; ci++) {
      const size = (birch ? t.size : PINE.size * PINE.plateScale) * (.82 + rand() * .4), yaw = ci * (Math.PI * 2 / nCards) + rand() * .9;
      let r = [Math.cos(yaw), 0, Math.sin(yaw)], u, center = cl.c.slice(), hw = size / 2, hh = size / 2;
      if (birch) {
        // hanging sprig: top near the cluster centre, hangs down, slight outward swing
        hw = size * .42; hh = size * .62;
        const sw = .15 + rand() * .3; u = rot([0, 1, 0], r, sw * (rand() < .5 ? -1 : 1));
        center = [cl.c[0] - u[0] * hh * .55, cl.c[1] - u[1] * hh * .55 + hh * .15, cl.c[2] - u[2] * hh * .55];
      } else {
        // pine tuft at a branch tip: flat, wide needle pads (layered look), the pad pushed outward along the branch so the needles sit far out
        const d = cl.d, horiz = norm([d[0], 0, d[2]]);
        // v5: both cards are near-horizontal plates (the second one turned and slightly tilted), so the clump reads as a flat plate from the raid camera
        if (ci === 0) { r = [-horiz[2], 0, horiz[0]]; u = rot(horiz, r, (rand() - .5) * .3); hw = size * .66; hh = size * .56; }
        else { const h2 = rot(horiz, [0, 1, 0], 1.1 + (rand() - .5) * .5); r = [-h2[2], 0, h2[0]]; u = rot(h2, r, (rand() - .5) * .35); hw = size * .6; hh = size * .52; }
        center = [cl.c[0] + horiz[0] * size * .22, cl.c[1] + .04, cl.c[2] + horiz[2] * size * .22];
      }
      const cell = Math.floor(rand() * 4), cu = (cell % 2) * 127, cv = Math.floor(cell / 2) * 127;
      const corners = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
      const base = L.p.length / 3, jitter = (rand() - .5) * .12, tone = (rand() - .5) * .14;
      for (const [sx, sy, uu, vv] of corners) {
        const p = [center[0] + r[0] * hw * sx + u[0] * hh * sy, center[1] + r[1] * hw * sx + u[1] * hh * sy, center[2] + r[2] * hw * sx + u[2] * hh * sy];
        // spherized normal: from the crown blob centre through this vertex, lifted a little so the crown reads as a lit dome
        const d = norm([p[0] - blob.c[0], (p[1] - blob.c[1]) * 1.2 + .45 * blob.R, p[2] - blob.c[2]]);
        const outer = clamp(Math.hypot(p[0] - blob.c[0], (p[1] - blob.c[1]) * 1.25, p[2] - blob.c[2]) / blob.R, 0, 1.2);
        const th = clamp((p[1] - yLo) / Math.max(.01, yHi - yLo), 0, 1);
        const tt = clamp(.5 * outer ** 1.3 + .5 * th + tone + jitter * .3, 0, 1);
        // v5 pine: subtle top-light on each plate (underside a touch darker, top a touch lighter), within the same palette
        const tl = birch ? 0 : clamp((p[1] - cl.c[1]) / .45, -1, 1) * .14;
        const col = ramp(birch ? PAL.birch : PAL.pineV5, clamp(tt + tl, 0, 1));
        L.p.push(p[0], p[1], p[2]); L.n.push(d[0], d[1], d[2]);
        L.uv.push(cu + (uu ? 125 : 2), cv + (vv ? 125 : 2)); L.c.push(col[0], col[1], col[2]);
        // sway weight: strongest at the free end of a card / the crown top
        const free = birch ? 1 - vv : .35 + .65 * Math.hypot(sx, sy) / Math.SQRT2 * .8;
        L.w.push(Math.round(clamp((birch ? .12 + .88 * free : free * .7) * (.45 + .55 * th), 0, 1) * 255));
      }
      L.i.push(base, base + 1, base + 2, base, base + 2, base + 3); quads++;
    }
  }
  const mn = L.p.reduce((a, v, i) => { a[i % 3] = Math.min(a[i % 3], v); return a; }, [1e9, 1e9, 1e9]), mx = L.p.reduce((a, v, i) => { a[i % 3] = Math.max(a[i % 3], v); return a; }, [-1e9, -1e9, -1e9]);
  const crownR = Math.max(Math.abs(mn[0]), Math.abs(mx[0]), Math.abs(mn[2]), Math.abs(mx[2]));
  return { t, w, L, quads, height: mx[1], crownR, crownLo: mn[1], genTris: tree.stats.triangles };
}

const b64 = u8 => Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength).toString('base64');
const res = TREES.map(build);
const entries = res.map(r => ({
  id: r.t.id, name: r.t.name, species: r.t.species, kind: r.t.kind, height: +r.height.toFixed(2), crownR: +r.crownR.toFixed(2), crownLo: +r.crownLo.toFixed(2),
  wood: { tris: r.w.tris, verts: r.w.p.length / 3, pos: b64(Int16Array.from(r.w.p.map(x => Math.round(x * 1000)))), col: b64(Uint8Array.from(r.w.c)), idx: b64(Uint16Array.from(r.w.i)) },
  leaf: { quads: r.quads, tris: r.quads * 2, verts: r.L.p.length / 3, pos: b64(Int16Array.from(r.L.p.map(x => Math.round(x * 1000)))), nrm: b64(Int8Array.from(r.L.n.map(x => Math.round(x * 127)))), uv: b64(Uint8Array.from(r.L.uv)), col: b64(Uint8Array.from(r.L.c)), wind: b64(Uint8Array.from(r.L.w)), idx: b64(Uint16Array.from(r.L.i)) },
}));
writeFileSync(resolve(HERE, '../../nodspel/archipelago-card-trees-data.mjs'),
  '// GENERATED by tools/trees/gen-card-trees.mjs from ProcThreeTree structure (MIT, see third_party/ProcThreeTree-LICENSE). Do not edit.\n// pos: int16 mm; nrm: int8/127; uv: uint8/254 (2x2 atlas, cells of 127); col/wind: uint8; idx: uint16.\nexport const CARD_TREE_DATA = ' + JSON.stringify(entries) + ';\n');
for (const r of res) console.log(r.t.id.padEnd(11), 'h', r.height.toFixed(2), 'crownR', r.crownR.toFixed(2), 'wood tris', r.w.tris, 'leaf quads', r.quads, 'leaf tris', r.quads * 2, 'total', r.w.tris + r.quads * 2, '(generator full', r.genTris, ')');
