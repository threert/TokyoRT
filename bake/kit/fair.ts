// Sheets that mirror a street show every flat of the few triangles they were drawn with. Here they are drawn finer, bulged as their corners'
// normals say (curved PN triangles, Vlachos et al. 2001), and their normals are evened out over a hand's breadth, but not across an edge.
export type Sheet = { p: number[]; n: number[]; t: number[] };
const at = (x: number, y: number, z: number) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
const unit = (v: number[]) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Middles of edges by both their ends: sheets that meet get the same ones. */
export type Middles = Map<string, number[]>;
export function fair(s: Sheet, mids: Middles, { size = 0.06, rounds = 300, crease = 0.9, soft = 0.012 } = {}): Sheet {
  type V = { p: number[]; n: number[]; t: number[]; k: string };
  let tris: V[][] = []; for (let i = 0; i < s.p.length / 9; i++) tris.push([0, 1, 2].map(v => { const q = i * 9 + v * 3, u = i * 6 + v * 2, p = s.p.slice(q, q + 3); return { p, n: unit(s.n.slice(q, q + 3)), t: s.t.slice(u, u + 2), k: at(p[0], p[1], p[2]) }; }));
  // A normal that has little to do with its face is a slip of whoever drew it: a dark smear on a bright door.
  for (const f of tris) { const [a, b, c] = f.map(v => v.p), e = b.map((v, i) => v - a[i]), g = c.map((v, i) => v - a[i]), n = unit([e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]); for (const v of f) if (dot(v.n, n) < 0.6) v.n = n; }
  // Normals of one corner that nearly agree are one.
  const meet = (list: V[][]) => {
    const here = new Map<string, { n: number[]; sum: number[]; of: V[] }[]>(); for (const f of list) { const a = f[0].p, e = f[1].p.map((v, i) => v - a[i]), g = f[2].p.map((v, i) => v - a[i]), area = Math.hypot(e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]) + 1e-9; for (const v of f) { let l = here.get(v.k); if (!l) here.set(v.k, l = []); let c = l.find(c => dot(c.n, v.n) > crease); if (!c) l.push(c = { n: v.n, sum: [0, 0, 0], of: [] }); for (let i = 0; i < 3; i++) c.sum[i] += v.n[i] * area; c.of.push(v); } }
    const all: { n: number[]; of: V[] }[] = []; for (const l of here.values()) for (const c of l) { c.n = unit(c.sum); for (const v of c.of) v.n = c.n; all.push(c); } return all;
  };
  meet(tris);
  /** `f`: the way the face itself looks. A corner whose normal leans on what lies behind the edge of a sheet is no sign of a bulge. */
  const mid = (a: V, b: V, f: number[]): V => {
    const d = [0, 1, 2].map(i => b.p[i] - a.p[i]), key = a.k < b.k ? `${a.k}/${b.k}` : `${b.k}/${a.k}`; let p = mids.get(key);
    if (!p) { const m = [0, 1, 2].map(i => (a.p[i] + b.p[i]) / 2), h = (dot(d, a.n) - dot(d, b.n)) / 8, n = unit([0, 1, 2].map(i => a.n[i] + b.n[i])), most = Math.hypot(d[0], d[1], d[2]) * 0.08; p = m.map((v, i) => v + n[i] * Math.max(-most, Math.min(most, dot(a.n, b.n) > 0.6 && dot(a.n, f) > 0.85 && dot(b.n, f) > 0.85 ? h : 0))); mids.set(key, p); }
    const v = 2 * (dot(d, a.n) + dot(d, b.n)) / Math.max(1e-9, dot(d, d)); return { p, n: unit([0, 1, 2].map(i => a.n[i] + b.n[i] - v * d[i] * 0.5)), t: [(a.t[0] + b.t[0]) / 2, (a.t[1] + b.t[1]) / 2], k: at(p[0], p[1], p[2]) };
  };
  for (let pass = 0; pass < 6; pass++) {
    const next: V[][] = [], long = (a: V, b: V) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]) > size; let some = false;
    for (const [x, y, z] of tris) {
      const e = [0, 1, 2].map(i => y.p[i] - x.p[i]), g = [0, 1, 2].map(i => z.p[i] - x.p[i]), f = unit([e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]), a = long(x, y) ? mid(x, y, f) : undefined, b = long(y, z) ? mid(y, z, f) : undefined, c = long(z, x) ? mid(z, x, f) : undefined, n = +!!a + +!!b + +!!c; if (n) some = true;
      if (a && b && c) next.push([x, a, c], [a, y, b], [c, b, z], [a, b, c]);
      else if (n) { const [p, q, r, m, o] = a ? b ? [y, z, x, b, a] : c ? [x, y, z, a, c] : [x, y, z, a, undefined] : b ? c ? [z, x, y, c, b] : [y, z, x, b, undefined] : [z, x, y, c!, undefined]; if (o) next.push([p, m, o], [m, q, r], [m, r, o]); else next.push([p, m, r], [m, q, r]); }
      else next.push([x, y, z]);
    }
    tris = next; if (!some) break;
  }
  const corners = meet(tris), number = new Map<V, number>(); corners.forEach((c, i) => c.of.forEach(v => number.set(v, i))); const beside = corners.map(() => new Set<number>()); for (const f of tris) for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) { const a = number.get(f[i])!, b = number.get(f[j])!; beside[a].add(b); beside[b].add(a); }
  let N = corners.map(c => c.n); for (let r = 0; r < rounds; r++) N = N.map((n, i) => { const o = [n[0], n[1], n[2]]; for (const j of beside[i]) { const w = Math.exp(-(1 - dot(n, N[j])) / soft); o[0] += N[j][0] * w; o[1] += N[j][1] * w; o[2] += N[j][2] * w; } return unit(o); });
  const out: Sheet = { p: [], n: [], t: [] }; for (const f of tris) for (const v of f) { out.p.push(...v.p); out.n.push(...N[number.get(v)!]); out.t.push(...v.t); } return out;
}
