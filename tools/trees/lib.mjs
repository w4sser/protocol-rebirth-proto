// Shared helpers for the ProcThreeTree tree bakers (see gen-archipelago-trees.mjs, gen-card-trees.mjs).
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export class Mesh {
  constructor() { this.p = []; this.c = []; this.i = []; }
  v(x, y, z, col) { this.p.push(x, y, z); this.c.push(...col); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  get tris() { return this.i.length / 3; }
}
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// tapered tube along points[] with radii[] (sides-gon), open at the bottom, closed at the tip
export function tube(m, pts, radii, sides, colAt, tipCap = true) {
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
export function kmeans(pts, k, rand) {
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

