// Pitched roofs as they are laid: courses of tiles or slates over a slope, caps on ridge and hips, a gutter under the eaves.
import { rail } from "@threert/sculpt";
import { layer } from "../layers.ts";
import { raise, type Builder, type Look, type V3 } from "./build.ts";
import type { Dice } from "./data.ts";
import { areaOf, inside, type Pt } from "./mass.ts";

export type Cover = "tile" | "slate";
/** Height of a tile's top over its slope, and its steepness, `a` of its width along: a wide trough and a roll. */
const WAVE = (a: number): Pt => a < 0.72 ? [-0.013 * Math.sin(Math.PI * a / 0.72), -0.013 * Math.PI / 0.72 * Math.cos(Math.PI * a / 0.72)] : [0.03 * Math.sin(Math.PI * (a - 0.72) / 0.28), 0.03 * Math.PI / 0.28 * Math.cos(Math.PI * (a - 0.72) / 0.28)];
const STEPS = [0, 0.2, 0.36, 0.54, 0.72, 0.79, 0.86, 0.93];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** Covers a sloping face with courses. `ring`: its outline in the plane. False if it is too flat, too steep or too large. */
export function lay(b: Builder, ring: V3[], kind: Cover, m: Look, d: Dice): boolean {
  let n: V3 = [0, 0, 0]; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; n = [n[0] + (p[1] - q[1]) * (p[2] + q[2]), n[1] + (p[2] - q[2]) * (p[0] + q[0]), n[2] + (p[0] - q[0]) * (p[1] + q[1])]; });
  const area = Math.hypot(...n) / 2; if (area < 0.6 || area > 260) return false;
  n = unit(n); if (n[1] < 0) n = [-n[0], -n[1], -n[2]]; if (n[1] > 0.985 || n[1] < 0.35) return false;
  // Along the eaves, up the slope, out of it.
  const s = unit(cross([0, 1, 0], n)), t = cross(n, s), o = ring[0], flat = ring.map((p): Pt => { const e = sub(p, o); return [e[0] * s[0] + e[1] * s[1] + e[2] * s[2], e[0] * t[0] + e[1] * t[1] + e[2] * t[2]]; });
  const lo = Math.min(...flat.map(p => p[1])), hi = Math.max(...flat.map(p => p[1])), [W, C, lift] = kind === "tile" ? [0.265, 0.235, 0.03] : [0.91, 0.182, 0.008], rows = Math.max(1, Math.round((hi - lo) / C)), c = (hi - lo) / rows;
  const cuts = (v: number): number[] => { const x: number[] = []; for (let i = 0; i < flat.length; i++) { const p = flat[i], q = flat[(i + 1) % flat.length]; if (p[1] > v !== q[1] > v) x.push(p[0] + (v - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); } return x.sort((a, e) => a - e); };
  const at = (u: number, v: number, h: number): V3 => [o[0] + s[0] * u + t[0] * v + n[0] * h, o[1] + s[1] * u + t[1] * v + n[1] * h, o[2] + s[2] * u + t[2] * v + n[2] * h], down: V3 = [-t[0], -t[1], -t[2]];
  for (let k = 0; k < rows; k++) {
    const v0 = lo + k * c, v1 = v0 + c; let below = cuts(v0 + c * 0.04), above = cuts(v1 - c * 0.04); if (below.length !== above.length) below = above = cuts((v0 + v1) / 2);
    for (let i = 0; i + 1 < below.length; i += 2) {
      const a0 = below[i], e0 = below[i + 1], a1 = above[i], e1 = above[i + 1], from = Math.min(a0, a1), to = Math.max(e0, e1); if (to - from < 0.01) continue;
      // Where the course has a point: tiles have eight each, slates an edge at each joint.
      const us: [number, number, number, number][] = [], shift = kind === "tile" ? 0 : (k % 2) * W / 2 + d.range(-0.06, 0.06);
      for (let j = Math.floor((from - shift) / W); j * W + shift < to; j++) {
        const u = j * W + shift, tone = 0.86 + 0.28 * d.next();
        if (kind === "tile") for (const p of STEPS) { const [h, g] = WAVE(p); us.push([u + p * W, h, g / W, tone]); }
        else { const h = d.range(0, 0.003); us.push([u + 0.002, h, 0, tone], [u + W - 0.002, h, 0, tone]); }
      }
      let last = -1;
      for (const [u, h, g, tone] of us) {
        const q0 = Math.min(e0, Math.max(a0, u)), q1 = Math.min(e1, Math.max(a1, u)), k2: Look = { ...m, tint: m.tint.map(x => Math.min(255, x * tone)) as [number, number, number] }, normal = unit([n[0] - s[0] * g, n[1] - s[1] * g, n[2] - s[2] * g]), base = b.pos.length / 3;
        b.vertex(...at(q0, v0 - 0.012, h + lift), ...normal, k2, 0, 60); b.vertex(...at(q1, v1, h), ...normal, k2, 120); b.vertex(...at(q0, v0 - 0.012, h - 0.012), ...down, k2, 160); b.vertex(...at(q0, v0 - 0.012, h + lift), ...down, k2, 60, 120);
        if (last >= 0) { b.idx.push(last, base, base + 1, last, base + 1, last + 1, last + 2, base + 2, base + 3, last + 2, base + 3, last + 3); }
        last = base;
      }
    }
  }
  return true;
}
/** Rounded caps along a ridge or a hip. */
export function ridge(b: Builder, a: V3, c: V3, m: Look, r = 0.085) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = Math.max(1, Math.round(L / 0.3)), at = (t: number, up = 0): V3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t + up, a[2] + (c[2] - a[2]) * t];
  if (L < 0.2) return;
  for (let i = 0; i < n; i++) { const e = 0.012 / L; b.bar([at(i / n - e), at(i / n + e), at((i + 0.9) / n), at((i + 1) / n)], r * 1.0, m, 10); b.bar([at(i / n - e * 2), at(i / n + e)], r * 1.13, m, 10); }
}
/** Gutter, fascia and soffit under the eaves of a closed outline (its outside on the left), `e` metres out from the walls. */
export function eaves(b: Builder, ring: Pt[], y: number, e: number, trim: Look, soffit: Look, gutter: Look, sides = (_: number) => true) {
  const path = rail(ring, { closed: true }), at = raise(y);
  b.sweep(path, rail([[-0.03, 0.02], [0, 0.0], [0, -0.17], [-e - 0.05, -0.17]], { radius: 0.006 }), k => k < 2 ? trim : soffit, { at });
  for (let i = 0; i < ring.length; i++) if (sides(i)) {
    const line = rail([ring[i], ring[(i + 1) % ring.length]]), cup: Pt[] = [[0.004, -0.012], [0.004, -0.05], [0.03, -0.085], [0.08, -0.085], [0.108, -0.05], [0.108, -0.006]];
    b.sweep(line, rail([...cup].reverse(), { radius: 0.03, tolerance: 0.003 }), gutter, { at }); b.sweep(line, rail(cup.map(([x, z], k): Pt => [x + (k < 3 ? 0.004 : -0.004), z + (k > 0 && k < 5 ? 0.004 : 0)]), { radius: 0.026, tolerance: 0.003 }), { ...gutter, cavity: 120 }, { at });
  }
}
/** A hipped or gabled roof with eaves over a plan of four corners. */
export function pitched(b: Builder, p: Pt[], top: number, d: Dice, m: Look, wall: Look): boolean {
  if (areaOf(p) < 0) p = [...p].reverse();
  const l = (i: number) => Math.hypot(p[(i + 1) % 4][0] - p[i][0], p[(i + 1) % 4][1] - p[i][1]);
  if (l(0) + l(2) < l(1) + l(3)) p = [p[1], p[2], p[3], p[0]];
  const long = (l(0) + l(2)) / 2, wide = (l(1) + l(3)) / 2; if (wide < 2.5 || long > 22) return false;
  const e = d.range(0.35, 0.55), y = top - 0.35, h = (wide / 2 + e) * d.range(0.36, 0.56), gable = d.chance(0.5), kind: Cover = m.layer === layer.roofTile ? "tile" : "slate", c: Pt = [(p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4];
  // The walls' outline moved out by the eaves.
  const out = p.map((q, i): Pt => { const a = p[(i + 3) % 4], n = p[(i + 1) % 4], la = Math.hypot(q[0] - a[0], q[1] - a[1]), ln = Math.hypot(n[0] - q[0], n[1] - q[1]), u: Pt = [-(q[1] - a[1]) / la, (q[0] - a[0]) / la], v: Pt = [-(n[1] - q[1]) / ln, (n[0] - q[0]) / ln], k = e / Math.max(0.4, 1 + u[0] * v[0] + u[1] * v[1]); return [q[0] + (u[0] + v[0]) * k, q[1] + (u[1] + v[1]) * k]; });
  if (!out.every((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1]) < e * 2.5) || inside(p, ...out[0])) return false;
  const dx = (p[1][0] - p[0][0] + p[2][0] - p[3][0]) / 2 / long, dz = (p[1][1] - p[0][1] + p[2][1] - p[3][1]) / 2 / long, half = gable ? long / 2 + e : Math.max(0.1, (long - wide) / 2), A: V3 = [c[0] - dx * half, y + h, c[1] - dz * half], B: V3 = [c[0] + dx * half, y + h, c[1] + dz * half], O = out.map(([x, z]): V3 => [x, y, z]);
  const face = (...v: V3[]) => { const f = v.map(q => [q[0], q[1] - 0.012, q[2]] as V3); b.sheet([Float32Array.from(f.flat())], { ...m, cavity: 90 }); lay(b, v, kind, { ...m, layer: layer.concrete, rough: kind === "tile" ? Math.min(m.rough, 120) : m.rough }, d); };
  face(O[0], O[1], B, A); face(O[2], O[3], A, B); const cap: Look = { ...m, layer: kind === "tile" ? layer.concrete : layer.metal, extra: kind === "tile" ? 0 : 80, rough: 130 }, r = kind === "tile" ? 0.095 : 0.05;
  ridge(b, [A[0], A[1] + 0.02, A[2]], [B[0], B[1] + 0.02, B[2]], cap, r);
  const trim: Look = { ...wall, layer: layer.paint, tint: d.pick([[90, 74, 60], [214, 209, 198], [58, 60, 62], [150, 140, 126]] as [number, number, number][]), rough: 150, extra: 0 }, pale: Look = { ...trim, tint: [214, 208, 196] };
  if (gable) for (const [a, q, t] of [[1, 2, B], [3, 0, A]] as const) {
    // The wall goes up under the roof; boards follow its edges.
    const w = [p[a], p[q]], f = 1 - 0.012 / h, T: V3 = [c[0] + (a === 1 ? 1 : -1) * dx * long / 2, y + h - 0.05, c[1] + (a === 1 ? 1 : -1) * dz * long / 2], P0: V3 = [w[0][0], y - 0.2, w[0][1]], P1: V3 = [w[1][0], y - 0.2, w[1][1]], n = unit(cross(sub(P1, P0), [0, 1, 0])), out2 = n[0] * (T[0] - c[0]) + n[2] * (T[2] - c[1]) < 0 ? -1 : 1, i = [P0, P1, T].map(v => b.vertex(...v, n[0] * out2, 0, n[2] * out2, wall)), g = cross(sub(P1, P0), sub(T, P0)); void f;
    if (g[0] * n[0] * out2 + g[2] * n[2] * out2 > 0) b.tri(i[0], i[1], i[2]); else b.tri(i[0], i[2], i[1]);
    for (const s of [O[a], O[q]]) b.beam([s[0], s[1] - 0.06, s[2]], [t[0], t[1] - 0.06, t[2]], 0.035, 0.17, trim);
  } else { face(O[1], O[2], B); face(O[3], O[0], A); for (const [s, t] of [[0, A], [1, B], [2, B], [3, A]] as const) ridge(b, [O[s][0], O[s][1] + 0.03, O[s][2]], [t[0], t[1] + 0.02, t[2]], cap, r * 0.9); }
  eaves(b, out, y, e, trim, pale, { ...trim, rough: 110 }, i => !gable || i % 2 === 0);
  return true;
}
