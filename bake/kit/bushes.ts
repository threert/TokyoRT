// What grows low along streets: clipped azaleas and hedges, lilyturf, fatsia. Leaves sit in whorls at the ends of twigs, twigs on stems
// that come out of the ground; shears leave no surface smooth, some shoots have grown out since, some of it is bare, and it lies in its own litter.
import { fractal } from "@threert/sculpt";
import { layer, TINTED } from "../layers.ts";
import type { Piece } from "./index.ts";
import { OVATE, add, cross, leaf, mesh, out, random, unit, type Out, type V } from "./trees.ts";

type Rgb = [number, number, number];
type Kind = { /** Metres. */ leaf: number; ratio: number; /** Leaves to a whorl. */ whorl: [number, number]; tint: Rgb; /** The colour of young leaves, and the share of shoots that have some. */ young: Rgb; fresh: number; /** Bronze in winter, or dying. */ old: Rgb; aged: number; bark: Rgb; rough: number; /** How far from the ground its leaves begin. */ skirt: number; /** Metres the shears missed by. */ rugged: number };
const AZALEA: Kind = { leaf: 0.031, ratio: 0.4, whorl: [5, 8], tint: [46, 60, 27], young: [70, 86, 34], fresh: 0.14, old: [122, 84, 54], aged: 0.1, bark: [116, 104, 92], rough: 175, skirt: 0.075, rugged: 0.075 };
const HOLLY: Kind = { leaf: 0.03, ratio: 0.5, whorl: [5, 9], tint: [38, 53, 25], young: [66, 86, 33], fresh: 0.2, old: [138, 118, 58], aged: 0.03, bark: [128, 122, 112], rough: 120, skirt: 0.09, rugged: 0.06 };
const PHOTINIA: Kind = { leaf: 0.066, ratio: 0.42, whorl: [4, 7], tint: [41, 56, 26], young: [116, 50, 34], fresh: 0.2, old: [142, 84, 50], aged: 0.03, bark: [122, 110, 98], rough: 110, skirt: 0.1, rugged: 0.09 };

const DARK: Rgb = [46, 55, 33], many = (o: Out, n: number, c: readonly number[], what: number, rough: number, deep: number) => { const q = c.map(x => Math.max(0, Math.min(255, Math.round(x)))); for (let i = 0; i < n; i++) { o.surf.push(q[0], q[1], q[2], what); o.paint.push(rough, Math.max(0, Math.min(255, Math.round(deep))), 0, 0); } };
/** A twig or a stem through these points, thinner and thinner. */
function stem(o: Out, line: V[], r0: number, r1: number, sides: number, c: Rgb, deep: (t: number) => number) {
  const at = o.pos.length / 3, d = unit(add(line[line.length - 1], line[0], -1)), a = unit(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), b = cross(d, a);
  line.forEach((p, k) => { const t = k / (line.length - 1), r = r0 + (r1 - r0) * t; for (let i = 0; i < sides; i++) { const q = i / sides * 6.2832, m = add(add([0, 0, 0], a, Math.cos(q)), b, Math.sin(q)); o.pos.push(...add(p, m, r)); o.nor.push(...m); many(o, 1, c.map(x => x * (0.85 + 0.3 * (i % 2))), layer.bark, 225, deep(t)); } });
  for (let k = 0; k + 1 < line.length; k++) for (let i = 0; i < sides; i++) { const p = at + k * sides + i, q = at + k * sides + (i + 1) % sides; o.index.push(p, q, q + sides, p, q + sides, p + sides); }
}
/** `at`: a point of the body, the way out there. `feet`: where stems leave the ground, `reach` how far from there leaves have fallen. */
function shrub(k: Kind, seed: number, leaves: number, stems: number, at: (rnd: () => number) => [V, V], feet: (rnd: () => number, to: V) => V, reach: (rnd: () => number) => [number, number]) {
  const o = out(), rnd = random(seed), S = seed * 7.13, thin = (p: V) => fractal(p[0] * 2.9 + S, p[1] * 2.9, p[2] * 2.9 - S), rough = (p: V) => k.rugged * (0.9 * fractal(p[0] * 3.1 - S, p[1] * 3.1 + 5, p[2] * 3.1) + 0.55 * fractal(p[0] * 9 + S, p[1] * 9, p[2] * 9 + 3)), skirt = (p: V) => k.skirt * (0.75 + 1.1 * Math.max(-0.5, fractal(p[0] * 5 + 2, S, p[2] * 5)));
  let made = 0;
  for (let tries = 0; made < leaves && tries < leaves * 2; tries++) {
    const [p, n] = at(rnd), bare = thin(p); if (p[1] < skirt(p) || (bare > 0.34 && rnd() < 0.6) || (p[1] < 0.16 && rnd() < 0.3)) continue;
    const deep = rnd() ** 1.5 * 0.09, wild = rnd() < 0.045 && n[1] > -0.1, base = add(p, n, rough(p) - deep), d = unit(add(add(n, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 1.5), [0, 1, 0], 0.35 + (wild ? 0.5 : 0))), long = (wild ? 0.05 + 0.09 * rnd() : 0.008 + 0.03 * rnd()), tip = add(base, d, long), shade = Math.min(1, deep / 0.085), under = Math.max(0, -n[1]) * 0.6 + Math.max(0, 0.22 - p[1]) * 2.2, dark = Math.min(225, (0.08 + 0.66 * shade + under) * 255);
    stem(o, [add(base, d, -0.05 - 0.05 * rnd()), tip], 0.0019, 0.0011, 3, k.bark, () => Math.min(235, dark + 40));
    const age = rnd() < k.aged * (1 + 2.4 * Math.max(0, bare)) ? 0.35 + 0.65 * rnd() : 0, fresh = !age && shade < 0.45 && rnd() < k.fresh * (wild ? 3 : 1) ? 0.4 + 0.6 * rnd() : 0, tone = (0.8 + 0.34 * rnd()) * (1 + 0.22 * fractal(p[0] * 2 + 9, p[1] * 2, p[2] * 2 + S)) * (1 - 0.3 * shade), side = unit(cross(d, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5])), other = cross(d, side), many_ = Math.round(k.whorl[0] + rnd() * (k.whorl[1] - k.whorl[0]) + (wild ? 4 : 0)), turn = rnd() * 6.283;
    for (let j = 0; j < many_; j++, made++) {
      const a = turn + j * 2.39996, up = j / many_, w = add(add([0, 0, 0], side, Math.cos(a)), other, Math.sin(a)), open = 1.25 - 0.75 * up, dir = unit(add(add(add([0, 0, 0], d, Math.cos(open)), w, Math.sin(open)), [rnd() - 0.5, rnd() - 0.75, rnd() - 0.5], 0.45)), across = unit(cross(dir, add(d, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 0.5))), over = cross(across, dir), L = k.leaf * (0.65 + 0.55 * rnd()) * (1 - 0.35 * up * +(fresh > 0));
      const mix = (c: Rgb, to: Rgb, f: number) => c.map((x, i) => x + (to[i] - x) * f) as Rgb, col = mix(mix(k.tint, k.young, fresh * (0.35 + 0.65 * up)), k.old, age * (0.6 + 0.4 * rnd())).map(x => x * tone * (0.9 + 0.2 * rnd()));
      leaf(o, add(tip, d, -long * 0.75 * (1 - up)), dir, across, over, L, L * k.ratio * 0.56, OVATE, n, 0.75); many(o, 6, col, layer.leaf + TINTED, k.rough, dark);
    }
  }
  // Stems, seen where it is thin and from below; and what is dark in the middle.
  for (let i = 0; i < stems; i++) { const [p, n] = at(rnd); if (p[1] < 0.12) { i -= 0.8; continue; } const to = add(p, n, -0.05 + rough(p)), from = feet(rnd, to), bend: V = [from[0] + (to[0] - from[0]) * 0.32 + 0.03 * (rnd() - 0.5), from[1] + (to[1] - from[1]) * 0.55, from[2] + (to[2] - from[2]) * 0.32 + 0.03 * (rnd() - 0.5)]; stem(o, [from, bend, to], 0.0045 + 0.005 * rnd(), 0.002, 4, k.bark, t => 190 - 70 * t); }
  for (let i = Math.round(leaves / 9); i > 0; i--) { const [p, n] = at(rnd), base = add(p, n, -0.1 - 0.05 * rnd() + rough(p) * 0.6); if (base[1] < skirt(p) + 0.05 || thin(p) > 0.45) continue; const d = unit(cross(n, unit([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]))), L = 0.09 * (0.7 + 0.5 * rnd()), t = 0.75 + 0.5 * rnd(); leaf(o, add(base, d, -L / 2), d, cross(n, d), n, L, L * 0.34, OVATE, n, 1); many(o, 6, DARK.map(x => x * t), layer.leaf, 250, 190); }
  for (let i = Math.round(leaves / 60); i > 0; i--) { const [x, z] = reach(rnd), a = rnd() * 6.283, d: V = [Math.cos(a), 0.12 * (rnd() - 0.3), Math.sin(a)], across = unit(cross([0.3 * (rnd() - 0.5), 1, 0.3 * (rnd() - 0.5)], d)), t = 0.6 + 0.6 * rnd(), L = k.leaf * (0.8 + 0.4 * rnd()); leaf(o, [x, 0.006 + 0.01 * rnd(), z], d, across, cross(d, across), L, L * k.ratio * 0.5, OVATE, [0, 1, 0], 1.2); many(o, 6, [120 * t, 92 * t, 60 * t], layer.leaf, 230, 90); }
  return mesh(o);
}
/** Clipped to low mounds that grow into each other. Each lobe: middle, half width, height. */
const mound = (k: Kind, seed: number, lobes: [number, number, number, number][], leaves: number) => {
  const whole = lobes.reduce((a, l) => a + l[2] * l[2], 0), pick = (rnd: () => number) => { let q = rnd() * whole; for (const l of lobes) if ((q -= l[2] * l[2]) < 0) return l; return lobes[0]; };
  return shrub(k, seed, leaves, 14 * lobes.length, rnd => {
    for (;;) {
      const l = pick(rnd), up = 1 - rnd() * 1.3, a = rnd() * 6.283, h = Math.sqrt(1 - up * up), u: V = [Math.cos(a) * h, up, Math.sin(a) * h], /* Flatter on top than a ball. */ q = up > 0.55 ? 0.55 + (up - 0.55) * 0.72 : up, r = 1 + 0.24 * fractal(u[0] * 1.7 + seed, u[1] * 1.7, u[2] * 1.7 + l[0] * 5), p: V = [l[0] + u[0] * l[2] * r, l[3] * (0.27 + 0.84 * q * r), l[1] + u[2] * l[2] * r];
      if (p[1] > 0.01 && !lobes.some(m => m !== l && Math.hypot((p[0] - m[0]) / m[2], (p[2] - m[1]) / m[2], (p[1] / m[3] - 0.27) / 0.8) < 0.86)) return [p, unit([u[0] / l[2], u[1] / l[3], u[2] / l[2]])];
    }
  }, (rnd, to) => { const l = lobes.reduce((a, b) => Math.hypot(to[0] - a[0], to[2] - a[1]) < Math.hypot(to[0] - b[0], to[2] - b[1]) ? a : b); return [l[0] + 0.09 * (rnd() - 0.5) * 2, 0, l[1] + 0.09 * (rnd() - 0.5) * 2]; }, rnd => { const l = pick(rnd), a = rnd() * 6.283, r = Math.sqrt(rnd()) * l[2] * 0.92; return [l[0] + Math.cos(a) * r, l[1] + Math.sin(a) * r]; });
};
/** A metre of a hedge, 60 cm high and 50 deep. */
const row = (k: Kind, seed: number, leaves: number) => {
  const R = 0.09, feet = Array.from({ length: 3 }, (_, i) => (i - 1) * 0.33);
  return shrub(k, seed, leaves, 26, rnd => {
    const f = rnd() * 1.95, a = rnd() - 0.5, c = rnd() - 0.5; let p: V = f < 0.6 ? [a, 0.6, c * 0.5] : f < 0.75 ? [f < 0.675 ? 0.5 : -0.5, (a + 0.5) * 0.6, c * 0.5] : [a, (c + 0.5) * 0.6, f < 1.35 ? 0.25 : -0.25], n: V = f < 0.6 ? [0, 1, 0] : f < 0.75 ? [Math.sign(p[0]), 0, 0] : [0, 0, Math.sign(p[2])];
    const y = Math.min(p[1], 0.6 - R), z = Math.max(-0.25 + R, Math.min(0.25 - R, p[2])); if (Math.abs(n[0]) < 0.5) { const l = Math.hypot(p[1] - y, p[2] - z); if (l > 1e-6) { n = [0, (p[1] - y) / l, (p[2] - z) / l]; p = [p[0], y + n[1] * R, z + n[2] * R]; } }
    return [p, n];
  }, (rnd, to) => [feet.reduce((a, b) => Math.abs(to[0] - a) < Math.abs(to[0] - b) ? a : b) + 0.05 * (rnd() - 0.5), 0, 0.08 * (rnd() - 0.5)], rnd => [rnd() - 0.5, (rnd() - 0.5) * 0.52]);
};
/** Lilyturf: a tuft of blades that hang over, dark green, some of them dry at their tips. */
function lily(seed: number, blades: number) {
  const o = out(), rnd = random(seed), N = 5;
  for (let i = 0; i < blades; i++) {
    const a = rnd() * 6.283, out_: V = [Math.cos(a), 0, Math.sin(a)], r = 0.09 * Math.sqrt(rnd()), L = 0.2 + 0.2 * rnd(), lean = 0.35 + 0.95 * rnd(), w = 0.0038 + 0.002 * rnd(), across: V = [-Math.sin(a), 0, Math.cos(a)], at = o.pos.length / 3, tone = 0.72 + 0.5 * rnd(), dry = rnd() < 0.09 ? 0.7 : 0; let p: V = [Math.cos(a) * r, 0, Math.sin(a) * r];
    for (let k = 0; k <= N; k++) { const t = k / N, b = lean * (0.35 + 1.35 * t), d: V = [out_[0] * Math.sin(b), Math.cos(b), out_[2] * Math.sin(b)], n = unit(add(cross(d, across), [0, 1, 0], 0.5)), W = w * Math.min(1, 2.6 * (1.03 - t)); for (const e of [-1, 1]) { o.pos.push(...add(p, across, e * W)); o.nor.push(...unit(add(n, across, e * 0.3))); } const q = Math.min(1, dry + Math.max(0, t - 0.86) * 4 * +(tone > 1)); many(o, 2, [58 * tone * (1 - q) + 150 * q, 78 * tone * (1 - q) + 126 * q, 42 * tone * (1 - q) + 78 * q], layer.leaf + TINTED, 120, 215 * (1 - t) ** 1.4); p = add(p, d, L / N); if (p[1] < 0.012) p[1] = 0.012; }
    for (let k = 0; k < N; k++) { const q = at + k * 2; o.index.push(q, q + 1, q + 3, q, q + 3, q + 2); }
  }
  return mesh(o);
}
/** Fatsia: a few stems, and large leaves like hands on long stalks. It stands in corners without sun. */
function fatsia(seed: number) {
  const o = out(), rnd = random(seed), bark: Rgb = [134, 126, 104];
  for (let s = 0; s < 4; s++) {
    const a0 = s * 1.6 + rnd(), H = 0.42 + 0.5 * rnd(), foot: V = [0.06 * Math.cos(a0), 0, 0.06 * Math.sin(a0)], head: V = [foot[0] + (0.08 + 0.16 * rnd()) * Math.cos(a0), H, foot[2] + (0.08 + 0.16 * rnd()) * Math.sin(a0)]; stem(o, [foot, add(add([0, 0, 0], foot, 0.55), head, 0.45), head], 0.011, 0.008, 5, bark, t => 170 - 60 * t);
    for (let j = 0; j < 13; j++) {
      const a = a0 + j * 2.4, t = j / 13, open = 1.5 - 1.05 * t, at = add(head, [0, 1, 0], -0.24 * (1 - t)), d: V = [Math.cos(a) * Math.sin(open), Math.cos(open), Math.sin(a) * Math.sin(open)], P = 0.12 + 0.14 * (1 - t) + 0.05 * rnd(), end = add(add(at, d, P), [0, -1, 0], 0.03 * (1 - t)), n = unit(add(add([0, 0, 0], d, 0.35), [0.4 * (rnd() - 0.5), 1, 0.4 * (rnd() - 0.5)], 1)), f = unit(cross(cross(n, d), n)), side = cross(n, f), size = 0.115 * (0.75 + 0.5 * rnd()) * (1 - 0.35 * t), tone = 0.8 + 0.35 * rnd(), old = rnd() < 0.05;
      stem(o, [at, end], 0.0034, 0.0026, 3, [104, 118, 66], () => 120);
      for (let q = -4; q <= 4; q++) { const b = q * 0.52, e = unit(add(add(add([0, 0, 0], f, Math.cos(b)), side, Math.sin(b)), n, -0.16 - 0.1 * rnd())), across = unit(cross(n, e)), L = size * (1.12 - 0.075 * Math.abs(q)); leaf(o, end, e, across, cross(e, across), L, L * 0.2, [[0.42, 0.72], [0.74, 1], [1, -0.02]], n, 0.7); many(o, 6, old ? [168, 146, 62] : [60 * tone, 88 * tone, 42 * tone], layer.leaf + TINTED, 78, 130 * (1 - t) + 20); }
    }
  }
  return mesh(o);
}
const loose = 0.3;
/** Leaves that have come down: they lie where the wind stops, most of them together, curled as they dried. */
function litter(seed: number, n: number, /** Half its length and width in metres. */ [lx, lz]: [number, number], /** Along an edge at z = 0. */ drift = false): ReturnType<typeof mesh> {
  const o = out(), rnd = random(seed), tints: Rgb[] = [[128, 92, 54], [150, 116, 60], [104, 74, 48], [94, 84, 52], [140, 82, 46], [118, 104, 76]], heaps = Array.from({ length: 3 + Math.floor(rnd() * 3) }, () => [(rnd() * 2 - 1) * lx * 0.75, rnd() * lz * 0.5, 0.25 + rnd() * 0.5]);
  for (let i = 0; i < n; i++) {
    const h = heaps[Math.floor(rnd() * heaps.length)], loose = rnd() < 0.35, a = rnd() * 6.283, q = Math.sqrt(-Math.log(1 - rnd() * 0.98)) * 0.45, x = loose ? (rnd() * 2 - 1) * lx : h[0] + Math.cos(a) * q * lx * h[2], z = drift ? (loose ? rnd() ** 2 : rnd() ** 3) * lz : loose ? (rnd() * 2 - 1) * lz : (h[1] - lz * 0.25) * 1.6 + Math.sin(a) * q * lz * h[2]; if (Math.abs(x) > lx || Math.abs(z) > lz) continue;
    const L = 0.03 + 0.035 * rnd(), w = L * (0.24 + 0.16 * rnd()), t = rnd() * 6.283, tip = (rnd() - 0.35) * 0.5, roll = (rnd() - 0.5) * 0.9, d = unit([Math.cos(t), tip, Math.sin(t)]), side = unit(cross([0, 1, 0], d)), across = unit(add(side, cross(d, side), roll)), up = cross(across, d), k = 0.7 + 0.5 * rnd(), c = tints[Math.floor(rnd() * tints.length)];
    leaf(o, [x, 0.003 + Math.abs(tip) * L * 0.5 + Math.abs(roll) * w * 0.7 + rnd() * 0.006, z], d, across, up, L, w, OVATE, [0, 1, 0], 0.5); many(o, 6, c.map(v => v * k), layer.leaf + TINTED, 225, 60 * rnd());
  }
  return mesh(o);
}
export const bushes: Record<string, Piece> = {
  "leaf.litter1": { mesh: () => litter(5, 74, [0.62, 0.62]), aggregate: loose }, "leaf.litter2": { mesh: () => litter(17, 46, [0.6, 0.6]), aggregate: loose }, "leaf.drift1": { mesh: () => litter(29, 70, [1.1, 0.24], true), aggregate: loose }, "leaf.drift2": { mesh: () => litter(43, 38, [0.8, 0.3], true), aggregate: loose },
  "leaf.mound1": { mesh: () => mound(AZALEA, 3, [[0, 0, 0.42, 0.46]], 8200), aggregate: loose }, "leaf.mound2": { mesh: () => mound(AZALEA, 19, [[-0.24, 0.05, 0.36, 0.5], [0.27, -0.06, 0.33, 0.38], [0.08, 0.26, 0.24, 0.3]], 11500), aggregate: loose },
  "leaf.mound3": { mesh: () => mound(AZALEA, 41, [[-0.2, -0.1, 0.34, 0.38], [0.2, 0.12, 0.38, 0.52]], 10500), aggregate: loose }, "leaf.mound4": { mesh: () => mound(HOLLY, 67, [[0.02, 0, 0.36, 0.56], [-0.27, 0.12, 0.24, 0.34]], 9800), aggregate: loose },
  "leaf.shrub": { mesh: () => row(HOLLY, 7, 13000), aggregate: loose }, "leaf.shrub2": { mesh: () => row(PHOTINIA, 29, 4600), aggregate: loose }, "leaf.shrub3": { mesh: () => row(AZALEA, 53, 12500), aggregate: loose },
  "leaf.lily": { mesh: () => lily(5, 130), aggregate: loose }, "leaf.fatsia": { mesh: () => fatsia(11), aggregate: loose },
};
