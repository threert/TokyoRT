// Street trees, grown: a skeleton that reaches for points in the crown (space colonisation, Runions et al. 2007), wood
// around it by the pipe model, and sprays of leaves on it, every leaf a folded blade of four triangles. A crown is not one body:
// each bough carries a cloud of its own, with sky between them, and how dark it is inside is what the leaves over a place take away.
import type { MeshData } from "@threert/three/virtual";
import { fractal } from "@threert/sculpt";
import sharp from "sharp";
import { layer, TINTED, type Layer } from "../layers.ts";
import type { Piece } from "./index.ts";

export type V = [number, number, number];
type Species = { height: number; trunk: number; /** Half width of the crown at a height from 0 to 1. */ crown: (t: number) => number; girth: number; leaf: number; ratio: number; leaves: number; droop: number; tint: [number, number, number]; bark: [number, number, number]; seed: number; up: number; /** Leaves to a spray. */ spray: number; fan?: boolean; /** How many clouds the crown has, and how large they are against its width. */ clouds?: [number, number]; /** How much further it reaches to one side. */ lop?: number; /** How smooth its leaves are. */ rough?: number; /** Stems that the trunk parts into, how far they lean out and how far up the crown they go, 0 to 1. */ stems: [number, number, number]; /** Wood up to this radius bears leaves. */ twig?: number; /** Leaves in the middle of a cloud and between the clouds, against those at its skin. */ inner?: [number, number]; /** Height of a cloud against its width. */ flat?: number;
  /** Boughs that fork again and again, a flat cloud of leaves at each end: how many leave the trunk, how far from upright they start (from the inmost to the outmost), how much they bend outwards on a metre, how long they go before they fork, at what angle, how often, and how large the clouds are. `leader`: the trunk goes on to the top, and boughs leave it all the way up. */
  boughs?: { n: number; lean: [number, number]; arch: number; every: number; fork: number; levels: number; cloud: [number, number]; leader?: boolean };
  /** How level its sprays lie, 0 to 1. */ level?: number; /** Its bark, scanned from such a tree, and how far its relief departs from the mean, in metres on a trunk. */ skin?: [Layer, number] };
type Cloud = { c: V; r: V; tone: number; warm: number };
export const random = (seed: number) => () => { let t = seed += 0x6d2b79f5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], len = (a: V) => Math.hypot(...a), unit = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The clouds of a crown: round about it from below to the top, each where a bough ends; the higher the smaller. */
function clouds(s: Species): Cloud[] {
  const rnd = random(s.seed * 77 + 5), H = s.height - s.trunk, [n, size] = s.clouds!, out: Cloud[] = [], to = rnd() * 6.283, lop = s.lop ?? 0.12, tilt = rnd() * 6.283;
  for (let i = 0; i < n; i++) {
    const t = Math.min(0.97, Math.max(0.04, (i + 0.5) / n + (rnd() - 0.5) * 0.9 / n)), a = i * 2.39996 + tilt + (rnd() - 0.5) * 1.2, R = s.crown(t) * (1 + lop * Math.cos(a - to)), r = Math.max(0.42, R * size * (0.62 + 0.78 * rnd())), d = Math.max(0, R - r * 0.92) * (0.6 + 0.56 * rnd());
    out.push({ c: [Math.cos(a) * d, s.trunk + t * H - r * 0.12, Math.sin(a) * d], r: [r, r * (s.flat ?? 0.73) * (0.8 + 0.4 * rnd()), r], tone: 0.88 + 0.24 * rnd(), warm: rnd() });
  }
  out.push({ c: [0.2 * (rnd() - 0.5), s.trunk + H * 0.93 - s.crown(0.9) * size * 0.5, 0.2 * (rnd() - 0.5)], r: [s.crown(0.9) * size + 0.2, s.crown(0.9) * size * 0.8 + 0.2, s.crown(0.9) * size + 0.2], tone: 1.02, warm: rnd() });
  return out;
}
/** How deep a place is in the cloud it belongs to: 0 in its middle, 1 at its skin. */
const depth = (list: Cloud[], q: V): [number, Cloud] => { let best = Infinity, of = list[0]; /* None of them is round. */ const p: V = [q[0] + 0.42 * fractal(q[0] * 1.1, q[1] * 1.1 + 7, q[2] * 1.1, 3), q[1] + 0.36 * fractal(q[0] * 1.1 + 19, q[1] * 1.1, q[2] * 1.1, 3), q[2] + 0.42 * fractal(q[0] * 1.1, q[1] * 1.1, q[2] * 1.1 + 31, 3)]; for (const o of list) { const d = Math.hypot((p[0] - o.c[0]) / o.r[0], (p[1] - o.c[1]) / o.r[1], (p[2] - o.c[2]) / o.r[2]); if (d < best) { best = d; of = o; } } return [best, of]; };

const STEP = 0.16;
type Node = { p: V; parent: number; r: number; kids: number };
/** Boughs as they fork: out of the trunk, up and outwards, each ending in a cloud of its own where the crown ends. */
function fork(s: Species, nodes: Node[], rnd: () => number): Cloud[] {
  const B = s.boughs!, H = s.height - s.trunk, lop = s.lop ?? 0.12, to = rnd() * 6.283, list: Cloud[] = [], at01 = (y: number) => Math.min(1, Math.max(0, (y - s.trunk) / H));
  const room = (p: V) => s.crown(at01(p[1])) * (1 + lop * Math.cos(Math.atan2(p[2], p[0]) - to));
  const cloud = (p: V, d: V, k: number) => { const r = (B.cloud[0] + (B.cloud[1] - B.cloud[0]) * rnd()) * k; list.push({ c: [p[0] + d[0] * r * 0.45, p[1] + r * 0.06, p[2] + d[2] * r * 0.45], r: [r, r * (s.flat ?? 0.4) * (0.75 + 0.5 * rnd()), r * (0.8 + 0.3 * rnd())], tone: 0.76 + 0.44 * rnd(), warm: rnd() }); };
  const go = (at: number, a: number, lean: number, run: number, level: number): void => {
    let p = nodes[at].p, d: V = [0, 1, 0];
    for (let left = run; left > 0; left -= STEP) {
      lean = Math.min(1.42, Math.max(0.03, lean + B.arch * STEP * (0.3 + 1.4 * rnd()) + (rnd() - 0.5) * 0.13)); a += (rnd() - 0.5) * 0.24 / Math.max(0.4, Math.sin(lean)); d = [Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean)];
      const q = add(p, d, STEP); if (q[1] > s.height - 0.2 || (Math.hypot(q[0], q[2]) > room(q) * 0.9 && Math.hypot(q[0], q[2]) > Math.hypot(p[0], p[2]))) { cloud(p, d, 1); return; }
      nodes[at].kids++; nodes.push({ p: q, parent: at, r: 0, kids: 0 }); at = nodes.length - 1; p = q;
    }
    if (level >= B.levels) { cloud(p, d, 1); return; }
    // One goes on nearly as before, the other leaves it.
    const f = B.fork * (0.65 + 0.7 * rnd()), side = rnd() < 0.5 ? 1 : -1, much = 0.2 + 0.25 * rnd(), up = (rnd() - 0.45) * f, wide = Math.max(0.42, Math.sin(lean)), next = () => B.every * 0.84 ** (level + 1) * (0.55 + 0.9 * rnd());
    go(at, a + side * f * much / wide, lean - up * 0.4, next(), level + 1); go(at, a - side * f * (1 - much) / wide, lean + up, next(), level + 1);
    if (level > 0 && rnd() < 0.8) cloud(add(p, [rnd() - 0.5, rnd() * 0.7 - 0.2, rnd() - 0.5], 0.9), d, 0.8);
  };
  if (B.leader) {
    let y = s.trunk - 0.1, a = rnd() * 6.283, at = nodes.length - 1, bend = rnd() * 6.283;
    // Boughs all along the stem, longest below; the topmost are the stem's own end.
    for (let last = nodes[at].p; last[1] < s.height - 0.5; last = nodes[at].p) {
      bend += (rnd() - 0.5) * 0.9; const q = add(last, unit([Math.cos(bend) * 0.05, 1, Math.sin(bend) * 0.05]), STEP); nodes[at].kids++; nodes.push({ p: q, parent: at, r: 0, kids: 0 }); at = nodes.length - 1;
      if (q[1] > y) { a += 2.39996 + (rnd() - 0.5) * 0.9; const t = at01(q[1]), lean = B.lean[1] + (B.lean[0] - B.lean[1]) * t; go(at, a, lean * (0.85 + 0.3 * rnd()), Math.max(0.3, s.crown(t) * (0.45 + 0.25 * rnd())), 1); y = q[1] + (H / B.n) * (0.5 + rnd()); }
    }
    cloud(nodes[at].p, [0, 1, 0], 0.9);
  } else {
    const foot = nodes.length - 1, turn = rnd() * 6.283;
    for (let k = 0; k < B.n; k++) { const outer = B.n > 1 ? k / (B.n - 1) : 1; go(foot - Math.floor(rnd() * 6), turn + k * 2.39996 + (rnd() - 0.5) * 0.5, B.lean[0] + (B.lean[1] - B.lean[0]) * outer, B.every * (0.8 + 0.6 * rnd()), 0); }
  }
  return list;
}

const grown = new Map<Species, ReturnType<typeof growing>>();
/** Wood and leaves of a tree ask for the same skeleton. */
const grow = (s: Species) => { let g = grown.get(s); if (!g) { grown.clear(); grown.set(s, g = growing(s)); } return { ...g, rnd: random(s.seed * 31 + 7) }; };
function growing(s: Species) {
  const rnd = random(s.seed), step = STEP, points: V[] = [], nodes: Node[] = [], lean = rnd() * 6.28; let list = s.clouds ? clouds(s) : undefined;
  for (let y = 0; y < s.trunk + 0.4; y += step) nodes.push({ p: [Math.cos(lean) * y * 0.02 + 0.03 * Math.sin(y * 2.1 + s.seed), y, Math.sin(lean) * y * 0.02 + 0.03 * Math.cos(y * 1.7)], parent: nodes.length - 1, r: 0, kids: 0 });
  if (s.boughs) list = fork(s, nodes, rnd);
  if (list) {
    const total = list.reduce((a, o) => a + o.r[0] * o.r[1] * o.r[2], 0);
    while (points.length < (s.boughs ? 90 * list.length : 1900)) { let q = rnd() * total, o = list[0]; for (o of list) if ((q -= o.r[0] * o.r[1] * o.r[2]) < 0) break; const y = rnd() * 2 - 1, a = rnd() * 6.283, h = Math.sqrt(1 - y * y), d = rnd() ** 0.45, p: V = [o.c[0] + Math.cos(a) * h * d * o.r[0], o.c[1] + y * d * o.r[1], o.c[2] + Math.sin(a) * h * d * o.r[2]]; if (p[1] > s.trunk - 0.25) points.push(p); }
  } else while (points.length < 1500) { const t = rnd() ** 0.85, a = rnd() * 6.283, r = s.crown(t) * Math.sqrt(rnd()) * (1 + 0.16 * Math.sin(a * 3 + s.seed + t * 5)); points.push([Math.cos(a) * r, s.trunk + t * (s.height - s.trunk), Math.sin(a) * r]); }
  // The trunk parts into its stems: they lean out and turn up again, each a little otherwise. What reaches for the light starts from them.
  if (!s.boughs) { const [n, out, high] = s.stems, foot = nodes.length - 1, H = (s.height - s.trunk) * high, turn = rnd() * 6.283;
    for (let k = 0; k < n; k++) { const a = turn + k / n * 6.283 + (rnd() - 0.5) * 0.9, l = out * (0.75 + 0.5 * rnd()), tall = H * (0.78 + 0.3 * rnd()), start = n > 1 ? foot - Math.floor(rnd() * 5) : foot; let at = start, p = nodes[start].p, bent = a; for (let u = 0; u < tall;) { const t = u / tall, tilt = l * (1 - 0.45 * t); bent += (rnd() - 0.5) * 0.3; const d = unit([Math.cos(bent) * tilt, 1, Math.sin(bent) * tilt]); p = add(p, d, step); nodes[at].kids++; nodes.push({ p, parent: at, r: 0, kids: 0 }); at = nodes.length - 1; u += step * d[1]; } } }
  let live = points;
  for (let k = 0; k < 90 && live.length; k++) {
    const pull = new Map<number, V>(), grid = new Map<string, number[]>(), G = 1.5, cell = (v: V) => `${Math.floor(v[0] / G)},${Math.floor(v[1] / G)},${Math.floor(v[2] / G)}`;
    nodes.forEach((n, i) => { const c = cell(n.p), l = grid.get(c); if (l) l.push(i); else grid.set(c, [i]); });
    live = live.filter(q => {
      let best = -1, d = 9; const [gx, gy, gz] = q.map(v => Math.floor(v / G));
      for (let x = -1; x <= 1; x++) for (let yy = -1; yy <= 1; yy++) for (let z = -1; z <= 1; z++) for (const i of grid.get(`${gx + x},${gy + yy},${gz + z}`) ?? []) { const e = len(sub(q, nodes[i].p)); if (e < d) { d = e; best = i; } }
      if (best < 0) return true;
      if (d < 0.34) return false;
      if (d < (s.boughs ? 1.6 : s.clouds ? 2.4 : 1.5) || (k < 12 && !s.boughs)) pull.set(best, add(pull.get(best) ?? [0, 0, 0], unit(sub(q, nodes[best].p))));
      return true;
    });
    let grown = 0;
    for (const [i, v] of pull) { if (nodes[i].kids > 3) continue; const n = nodes[i], /* Wood does not turn at right angles: a twig leaves its branch along it. */ own: V = s.boughs && n.parent >= 0 ? unit(sub(n.p, nodes[n.parent].p)) : [0, 0, 0], d = unit(add(add(add(unit(v), own, 0.75), [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 0.35), [0, 1, 0], s.up)), p = add(nodes[i].p, d, step); nodes[i].kids++; nodes.push({ p, parent: i, r: 0, kids: 0 }); grown++; }
    if (!grown) break;
  }
  // Every tip carries the same; the trunk carries all.
  for (let i = nodes.length - 1; i > 0; i--) { const n = nodes[i]; n.r += 0.0042 ** 2.35; nodes[n.parent].r += n.r; }
  const k = s.girth / Math.max(1e-9, nodes[0].r ** (1 / 2.35)); for (const n of nodes) { const r = n.r ** (1 / 2.35) * k, q = Math.min(1, r / s.girth); /* Boughs are slender for the leaves they bear. */ n.r = Math.max(0.0035, r * (s.boughs ? 0.8 + 0.2 * q : 0.62 + 0.38 * q * q)); }
  // Where boughs leave it a stem does not grow thin at once.
  if (s.boughs) for (const n of nodes) { const p = nodes[n.parent]; if (p && p.r > 0.018 && n.r > p.r * 0.42) n.r = Math.max(n.r, p.r * 0.87); }
  for (let i = 0; i < 6; i++) nodes[i].r *= 1 + 0.35 * Math.exp(-i * 1.1);
  return { nodes, list };
}

/** Relief of the scanned barks, as wide and as high as one repeat of their picture, in fortieths of its mean departure. */
const RELIEF = 512, relief = Object.fromEntries(await Promise.all((["bark", "barkZelkova", "barkCamphor", "barkCherry"] as const).map(async n => [n, await sharp(new URL(`./bark/${n}.png`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")).toColourspace("b-w").raw().toBuffer()]))) as Record<string, Buffer>;
const standing = (name: string, u: number, v: number): number => { const m = relief[name], x = (u - Math.floor(u)) * RELIEF, y = (v - Math.floor(v)) * RELIEF, i = Math.floor(x) % RELIEF, j = Math.floor(y) % RELIEF, a = x - Math.floor(x), b = y - Math.floor(y), i1 = (i + 1) % RELIEF, j1 = (j + 1) % RELIEF; return ((m[j * RELIEF + i] * (1 - a) + m[j * RELIEF + i1] * a) * (1 - b) + (m[j1 * RELIEF + i] * (1 - a) + m[j1 * RELIEF + i1] * a) * b - 128) / 40; };

function wood(s: Species): MeshData {
  const { nodes } = grow(s), pos: number[] = [], nor: number[] = [], uv: number[] = [], surf: number[] = [], paint: number[] = [], index: number[] = [], [skin, deep] = s.skin ?? (["bark", 0.003] as [Layer, number]), children = nodes.map(() => [] as number[]);
  nodes.forEach((n, i) => { if (n.parent >= 0) children[n.parent].push(i); });
  const start: [number, number][] = [[0, -1]];
  while (start.length) {
    // A branch goes on along its thickest child; the others start branches of their own.
    let [i, from] = start.pop()!; const line: number[] = from >= 0 ? [from] : [];
    for (;;) { line.push(i); const c = children[i].sort((a, b) => nodes[b].r - nodes[a].r); if (!c.length) break; for (const o of c.slice(1)) start.push([o, i]); i = c[0]; }
    if (line.length < 2) continue;
    // What stands before one's eyes has its bark in relief, a trunk's every centimetre; up in the crown a few faces do.
    const own = nodes[line[1]].r, trunk = from < 0, thick = own > 0.045, /* A bough that one could stand on is as rough as the trunk it leaves. */ bough = !trunk && own > 0.07, sides = trunk ? Math.min(110, Math.round(own * 6.283 / 0.0105)) : bough ? Math.max(30, Math.min(72, Math.round(own * 6.283 / 0.013))) : thick ? 26 : own > 0.022 ? 10 : own > 0.01 ? 6 : 4, at0 = pos.length / 3, many = line.length;
    const at = (j: number): V => nodes[line[Math.max(0, Math.min(many - 1, j))]].p, rad = (j: number) => j === 0 && from >= 0 ? own * 1.12 : nodes[line[Math.min(many - 1, j)]].r;
    // Its picture goes round it once, and up as wide as round. Coordinates end at 4: there the picture goes on from below.
    const around = Math.max(0.9, own * 6.283), cuts = new Set<number>(); let side: V = [1, 0, 0], rings = 0, run = 0, v = -3.9 + (s.seed * 0.37 + line[1] * 0.171) % 1, before: V | undefined;
    for (let j = 0; j < many; j++) { const low = nodes[line[j]].p[1], fine = j === many - 1 ? 1 : trunk ? (low < 3.4 ? 13 : 8) : bough ? 9 : thick ? 4 : own > 0.022 ? 2 : 1; for (let f = 0; f < fine; f++) {
      const t = f / fine, a = at(j - 1), b = at(j), c = at(j + 1), e = at(j + 2), p = [0, 1, 2].map(q => b[q] + 0.5 * t * (c[q] - a[q] + t * (2 * a[q] - 5 * b[q] + 4 * c[q] - e[q] + t * (3 * (b[q] - c[q]) + e[q] - a[q])))) as V, d = unit([0, 1, 2].map(q => 0.5 * (c[q] - a[q]) * (1 - t) + 0.5 * (e[q] - b[q]) * t + 1e-9) as V), r = rad(j) + (rad(j + 1) - rad(j)) * t;
      const dot = side[0] * d[0] + side[1] * d[1] + side[2] * d[2]; side = unit([side[0] - d[0] * dot, side[1] - d[1] * dot, side[2] - d[2] * dot]); const up = cross(d, side); if (before) { const l = len(sub(p, before)); v += l / around; run += l; } before = p;
      // Where it leaves the stem it is as wide as a foot stands on the ground, and passes into it.
      const stem = from >= 0 && thick ? nodes[from].r : 0, out = stem ? run / stem : 0, foot = stem ? 1 + 0.2 * Math.max(0, 1 - own / stem / 0.6) * (out < 1.1 ? (out / 1.1) ** 2 : Math.exp((1.1 - out) / 0.7)) : 1;
      for (let twice = v > 3.8 && thick ? 2 : 1; twice > 0; twice--) { if (twice === 1 && v > 3.8 && thick) { v -= 7; cuts.add(rings); } rings++;
      for (let k = 0; k <= sides; k++) {
        const an = (k % sides) / sides * 2 * Math.PI, cs = Math.cos(an), q = Math.sin(an), n: V = [side[0] * cs + up[0] * q, side[1] * cs + up[1] * q, side[2] * cs + up[2] * q];
        // An old stem is not round: it swells where boughs come out of it and along its ribs. It stands on its roots: they come out of the trunk and go down into the soil, some of them far out.
        const rib = thick ? fractal(cs * 1.5 + s.seed, p[1] * 0.55, q * 1.5, 3) * r * 0.26 : 0, root = trunk && p[1] < 0.75 ? r * Math.exp(-Math.max(0, p[1]) / 0.13) * (0.16 + 1.25 * Math.max(0, fractal(cs * 1.7 + s.seed * 3.1, 0.5, q * 1.7, 3) + 0.22)) : 0;
        const stands = thick ? standing(skin, k / sides, v) : 0, crack = thick ? Math.max(0, Math.min(1, -stands * 0.42)) : 0.2, h = r * foot + rib + root + stands * deep * Math.min(1, r / 0.14), tone = 1 + 0.16 * (thick ? fractal(cs * 1.2 + s.seed, p[1] * 0.8, q * 1.2, 3) : 0);
        pos.push(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h); nor.push(...n);
        // Green grows on it near the ground, where the wet stays.
        const moss = trunk ? Math.max(0, Math.min(1, (fractal(cs * 2 + s.seed, p[1] * 1.4, q * 2, 3) + 0.12 - p[1] * 0.16) * 2.6)) * (1 - crack * 0.6) : 0, c = [s.bark[0] * tone, s.bark[1] * tone, s.bark[2] * tone].map((x, i) => Math.max(0, Math.min(255, Math.round(x + ([92, 104, 66][i] - x) * moss * 0.3)))); uv.push(thick ? k / sides : 0, thick ? Math.max(-4, Math.min(4, v)) : 0);
        surf.push(c[0], c[1], c[2], layer[skin]); paint.push(235, Math.round(crack * 170), 0, 0);
      } }
    } }
    // Its relief is in its normals as well.
    if (thick) for (let j = 0; j < rings; j++) for (let k = 0; k <= sides; k++) { const v = (jj: number, kk: number): V => { const w = (at0 + Math.max(0, Math.min(rings - 1, jj)) * (sides + 1) + (kk % sides + sides) % sides) * 3; return [pos[w], pos[w + 1], pos[w + 2]]; }, n = unit(cross(sub(v(j + 1, k), v(j - 1, k)), sub(v(j, k + 1), v(j, k - 1)))), w = (at0 + j * (sides + 1) + k) * 3, turned = n[0] * nor[w] + n[1] * nor[w + 1] + n[2] * nor[w + 2] < 0 ? -1 : 1; if (n[0] || n[1] || n[2]) { nor[w] = n[0] * turned; nor[w + 1] = n[1] * turned; nor[w + 2] = n[2] * turned; } }
    for (let j = 1; j < rings; j++) { if (cuts.has(j)) continue; const last = at0 + (j - 1) * (sides + 1), here = last + sides + 1; for (let k = 0; k < sides; k++) index.push(last + k, here + k + 1, here + k, last + k, last + k + 1, here + k + 1); }
  }
  return { position: Float32Array.from(pos), normal: Float32Array.from(nor), uv: Float32Array.from(uv), surf: Uint8Array.from(surf), paint: Uint8Array.from(paint), index: Uint32Array.from(index) };
}

/** Along and across a leaf, from its stalk: two points of its outline, and its tip. A ginkgo's is a fan with a notch. */
export const OVATE = [[0.24, 0.8], [0.62, 0.86], [1, -0.06]], FAN = [[0.42, 0.5], [0.96, 0.92], [0.84, 0.05]], LEAF = [0, 5, 2, 0, 2, 1, 0, 4, 5, 0, 3, 4];
/** A leaf folded along its middle: `w` half its width, `face` what its normals lean to. */
export function leaf(o: { pos: number[]; nor: number[]; index: number[] }, base: V, d: V, across: V, up: V, L: number, w: number, [a, b, c]: number[][], face: V, much: number) {
  const at = o.pos.length / 3, flip = up[1] < 0 ? -1 : 1, v = (l: number, x: number, h: number, e: number) => { o.pos.push(...add(add(add(base, d, l * L), across, x * w), up, h * L)); o.nor.push(...unit(add(add([up[0] * flip, up[1] * flip, up[2] * flip], across, e * -0.35 * flip), face, much))); };
  v(0, 0, 0, 0); v(a[0], -a[1], 0.07, -1); v(b[0], -b[1], 0.07, -1); v(a[0], a[1], 0.07, 1); v(b[0], b[1], 0.07, 1); v(c[0], 0, c[1], 0); for (const i of LEAF) o.index.push(at + i);
}
/** Leaves grow in sprays: a thin twig that hangs a little, and leaves to its left and right in one plane, each at its own tilt. */
function leaves(s: Species): MeshData {
  const { nodes, rnd, list } = grow(s), pos: number[] = [], nor: number[] = [], surf: number[] = [], paint: number[] = [], index: number[] = [], o = { pos, nor, index }, twigs = nodes.filter(n => n.parent >= 0 && n.r < (s.twig ?? 0.016) && n.p[1] > s.trunk), per = s.leaves / s.spray / twigs.length, mid: V = [0, s.trunk + (s.height - s.trunk) * 0.45, 0], shape = s.fan ? FAN : OVATE;
  // Leaves are where there is light: many at the skin of a cloud, few in it, hardly any between them.
  const share = twigs.map(n => { if (!list) return 1; const [d] = depth(list, n.p); const [mid, gap] = s.inner ?? [0.22, 0.42]; return (d < 0.45 ? mid : d < 0.7 ? (mid + 1) / 2 : d < 1.3 ? 1 : gap) * (n.r > 0.016 ? 1.5 : 1); }), even = share.reduce((x, y) => x + y, 0) / twigs.length;
  // What each place gets of the sky: the leaves on the way there take their part of it.
  const G = 0.32, thick = new Map<string, number>(), key = (x: number, y: number, z: number) => `${Math.floor(x / G)},${Math.floor(y / G)},${Math.floor(z / G)}`, area = s.leaf * s.leaf * s.ratio * 0.62 * s.spray * per / even;
  twigs.forEach((n, i) => { const o = unit(sub(n.p, mid)); for (const w of [0, 0.22, 0.44]) { const q = add(n.p, o, w), k = key(...q); thick.set(k, (thick.get(k) ?? 0) + area * share[i] / 3 / G ** 3); } });
  const WAYS: [V, number][] = Array.from({ length: 22 }, (_, i) => { const y = 1 - (i + 0.5) / 22 * 1.45, a = i * 2.39996, h = Math.sqrt(Math.max(0, 1 - y * y)); return [[Math.cos(a) * h, y, Math.sin(a) * h], Math.max(0.12, 0.45 + 0.55 * y)]; }), all = WAYS.reduce((x, w) => x + w[1], 0);
  const open = (p: V): number => { let sum = 0; for (const [d, w] of WAYS) { let through = 0; for (let l = G * 0.8; l < 4.5; l += G) through += (thick.get(key(p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l)) ?? 0) * G * 0.5; sum += w * Math.exp(-through); } return sum / all; };
  twigs.forEach((n, which) => { const many = per * share[which] / even; for (let k = 0; k < many && (k + 1 <= many || rnd() < many - k); k++) {
    const a = nodes[n.parent].p, along = unit(sub(n.p, a)), root = add(a, sub(n.p, a), rnd()), own = list && depth(list, root)[1], away = own ? unit(add(unit(sub(root, own.c)), unit(sub(root, mid)), 0.45)) : unit(sub(root, mid));
    const lie = s.level ?? 0, go = unit(add(add(along, away, 0.7), [rnd() - 0.5, rnd() * 0.9 - 0.4 - s.droop, rnd() - 0.5], 2.1)), dir = unit([go[0], go[1] * (1 - 0.72 * lie), go[2]]), flat = unit(cross(dir, unit([(rnd() - 0.5) * (1 - 0.6 * lie), 1.2, (rnd() - 0.5) * (1 - 0.6 * lie)]))), over = cross(flat, dir), long = s.leaf * s.spray * (s.fan ? 0.95 : 0.72) * (0.7 + 0.6 * rnd()), P = (t: number): V => { const p = add(root, dir, t * long); p[1] -= t * t * long * (0.12 + s.droop); return p; };
    if (P(1)[1] < s.trunk - 0.3) continue;
    const shade = own ? open(P(0.6)) : Math.min(1, len(sub(root, mid)) / (s.height * 0.4)), dark = own ? Math.round((1 - shade) * 255) : Math.round((1 - shade) * 200), tuft = (0.84 + 0.3 * rnd()) * (own?.tone ?? 1), old = own && rnd() < 0.012 ? 0.5 + 0.5 * rnd() : 0;
    { const at = pos.length / 3, tip = P(1); for (let i = 0; i < 3; i++) { const q = i * 2.094, m = add(add([0, 0, 0], flat, Math.cos(q)), over, Math.sin(q)); pos.push(...add(root, m, 0.0022)); nor.push(...m); } pos.push(...tip); nor.push(...dir); for (let i = 0; i < 4; i++) { surf.push(...s.bark, layer.bark); paint.push(235, dark, 0, 0); } for (let i = 0; i < 3; i++) index.push(at + i, at + (i + 1) % 3, at + 3); }
    for (let j = 0; j < s.spray; j++) {
      const t = (j + 0.6 + 0.4 * rnd()) / s.spray, last = j === s.spray - 1, e = last ? 0.15 * (rnd() - 0.5) : j % 2 ? 1 : -1, base = P(Math.min(1, t)), d = unit(add(add(add(dir, flat, e * (1.1 - 0.4 * t)), over, (rnd() - 0.6) * 0.7), [0, -1, 0], s.droop * 0.8 + 0.1)), across = unit(cross(d, unit(add(over, flat, (rnd() - 0.5) * 0.9)))), up = cross(across, d), L = s.leaf * (0.7 + 0.6 * rnd()) * (0.8 + 0.2 * Math.sin(Math.PI * Math.min(1, t + 0.2)));
      const tone = tuft * (0.84 + 0.32 * rnd()) * (own ? 0.78 + 0.3 * shade : 0.62 + 0.38 * shade), /* Young leaves at the skin are yellower; in the shade they are blue-green; one in a hundred is dying. */ warm = own ? 0.02 + 0.16 * rnd() * shade + 0.2 * own.warm * shade : rnd() * 0.12, gone = old || (own && rnd() < 0.006 ? 0.8 : 0), c = [s.tint[0] * (tone + warm * 1.1) + gone * 72, s.tint[1] * (tone + warm * 0.35) + gone * 12, s.tint[2] * tone * (1 - warm)].map(x => Math.min(255, Math.round(x)));
      leaf(o, base, d, across, up, L, L * s.ratio * 0.56, shape, away, own ? 0.9 - 0.5 * lie : 1.25); for (let i = 0; i < 6; i++) { surf.push(...c, layer.leaf + TINTED); paint.push(s.rough ?? 150, dark, 0, 0); }
    }
  } });
  return { position: Float32Array.from(pos), normal: Float32Array.from(nor), surf: Uint8Array.from(surf), paint: Uint8Array.from(paint), index: Uint32Array.from(index) };
}

const species: Record<string, Species> = {
  // Zelkova: a vase of arching boughs that part low, its leaves in level sprays with sky between them. Ginkgo: a stem to the top, short boughs,
  // each a tuft. Camphor: a dense round head on heavy crooked boughs. Cherry: low and wide, dark limbs that hang.
  zelkova: { height: 11.6, trunk: 2.5, crown: t => 1.1 + 3.6 * Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.6) * (t > 0.84 ? Math.sqrt(Math.max(0, (1.03 - t) / 0.19)) : 1), girth: 0.19, leaf: 0.074, ratio: 0.5, leaves: 175000, droop: 0.2, tint: [92, 110, 42], bark: [104, 98, 89], seed: 11, up: 0.12, spray: 8, clouds: [30, 0.44], flat: 0.3, lop: 0.16, rough: 160, stems: [5, 0.62, 0.66], twig: 0.012, inner: [0.8, 0.22], boughs: { n: 5, lean: [0.14, 0.62], arch: 0.085, every: 1.55, fork: 0.72, levels: 4, cloud: [0.7, 1.2] }, level: 0.8, skin: ["barkZelkova", 0.0013] },
  ginkgo: { height: 11.2, trunk: 2.6, crown: t => (2.35 * Math.sin(Math.PI * Math.min(1, 0.24 + t * 0.78)) ** 0.8 * (1 - 0.34 * t) + 0.25), girth: 0.16, leaf: 0.071, ratio: 0.94, leaves: 134000, droop: 0.12, tint: [66, 90, 42], bark: [98, 92, 82], seed: 23, up: 0.2, spray: 5, fan: true, clouds: [34, 0.58], flat: 0.62, lop: 0.1, rough: 150, stems: [1, 0.05, 0.9], twig: 0.016, inner: [0.95, 0.5], boughs: { n: 46, lean: [0.5, 1.05], arch: -0.13, every: 0.8, fork: 0.7, levels: 2, cloud: [0.55, 0.92], leader: true }, level: 0.25, skin: ["bark", 0.0048] },
  camphor: { height: 9.6, trunk: 2.5, crown: t => 3.7 * Math.sqrt(Math.max(0, 1 - (t * 2 - 0.95) ** 2 / 1.12)) + 0.2, girth: 0.23, leaf: 0.086, ratio: 0.46, leaves: 128000, droop: 0.1, tint: [64, 84, 38], bark: [98, 88, 76], seed: 37, up: 0.12, spray: 7, clouds: [22, 0.52], flat: 0.6, lop: 0.14, rough: 105, stems: [4, 0.7, 0.6], twig: 0.014, inner: [0.6, 0.3], boughs: { n: 5, lean: [0.12, 0.92], arch: 0.07, every: 1.3, fork: 0.85, levels: 4, cloud: [0.62, 1.05] }, level: 0.35, skin: ["barkCamphor", 0.003] },
  // The two that stand in most streets of Tokyo, where there is no room for a crown. A ginkgo that is cut back to its stem every other winter: tufts along a mast, and between
  // them the mast. An evergreen oak: a dark, close head that no sky comes through, kept off the houses with shears.
  mast: { height: 10.2, trunk: 2.5, crown: t => (0.8 + 0.42 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) ** 0.7) * (1 + 0.16 * Math.sin(t * 17 + 1) * Math.cos(t * 7.3)), girth: 0.13, leaf: 0.07, ratio: 0.94, leaves: 88000, droop: 0.2, tint: [64, 88, 40], bark: [96, 91, 82], seed: 61, up: 0.3, spray: 5, fan: true, clouds: [30, 0.58], flat: 1.05, lop: 0.2, rough: 150, stems: [1, 0.05, 0.9], twig: 0.016, inner: [1, 0.62], boughs: { n: 74, lean: [0.3, 0.85], arch: -0.35, every: 0.42, fork: 0.6, levels: 1, cloud: [0.3, 0.52], leader: true }, level: 0.1, skin: ["bark", 0.0048] },
  oak: { height: 8.8, trunk: 2.1, crown: t => 2.05 * Math.sqrt(Math.max(0, 1 - (t * 2 - 0.86) ** 2 / 1.36)) * (1 + 0.07 * Math.sin(t * 11)) + 0.2, girth: 0.15, leaf: 0.088, ratio: 0.36, leaves: 150000, droop: 0.16, tint: [50, 68, 33], bark: [92, 88, 80], seed: 83, up: 0.16, spray: 7, clouds: [30, 0.55], flat: 0.75, lop: 0.1, rough: 100, stems: [2, 0.3, 0.8], twig: 0.014, inner: [0.85, 0.7], boughs: { n: 38, lean: [0.35, 0.95], arch: 0.02, every: 0.85, fork: 0.75, levels: 3, cloud: [0.5, 0.86], leader: true }, level: 0.15, skin: ["barkCamphor", 0.0022] },
  cherry: { height: 7.2, trunk: 2.2, crown: t => 3.6 * Math.sqrt(Math.max(0, 1 - (t * 1.7 - 0.6) ** 2 / 1.5)) + 0.2, girth: 0.17, leaf: 0.086, ratio: 0.54, leaves: 92000, droop: 0.34, tint: [86, 98, 44], bark: [86, 76, 70], seed: 51, up: 0, spray: 6, clouds: [20, 0.5], flat: 0.42, lop: 0.22, rough: 150, stems: [3, 1.05, 0.6], twig: 0.013, inner: [0.7, 0.25], boughs: { n: 4, lean: [0.3, 0.86], arch: 0.09, every: 1.3, fork: 0.8, levels: 4, cloud: [0.55, 0.95] }, level: 0.55, skin: ["barkCherry", 0.0016] },
};
/** No two trees of a street are one: each kind is there three times. The second leans over to one side, as the houses made it; the third
 *  is thinner, cut back some years ago, and has gaps. */
export const EACH = 3;
const grove: Record<string, Species> = Object.fromEntries(Object.entries(species).flatMap(([n, s]): [string, Species][] => [
  [n, s],
  [`${n}2`, { ...s, seed: s.seed + 100, height: s.height * 1.05, trunk: s.trunk * 1.08, lop: (s.lop ?? 0.1) + 0.2, boughs: { ...s.boughs!, n: s.boughs!.leader ? s.boughs!.n - 4 : s.boughs!.n - 1, every: s.boughs!.every * 1.12 }, crown: t => s.crown(t) * (0.95 + 0.1 * Math.sin(t * 9)), girth: s.girth * 1.08 }],
  [`${n}3`, { ...s, seed: s.seed + 200, height: s.height * 0.93, trunk: s.trunk * 0.94, boughs: { ...s.boughs!, every: s.boughs!.every * 0.9, fork: s.boughs!.fork * 0.88 }, leaves: Math.round(s.leaves * 0.74), crown: t => s.crown(t) * (0.86 + 0.16 * Math.cos(t * 11 + 1)) }],
]));
export type Out = { pos: number[]; nor: number[]; surf: number[]; paint: number[]; index: number[] };
export const mesh = (o: Out): MeshData => ({ position: Float32Array.from(o.pos), normal: Float32Array.from(o.nor), surf: Uint8Array.from(o.surf), paint: Uint8Array.from(o.paint), index: Uint32Array.from(o.index) });
export const out = (): Out => ({ pos: [], nor: [], surf: [], paint: [], index: [] });
/** A flower of nine petals round a tuft of stamens, open towards `n`. */
function flower(o: Out, rnd: () => number, p: V, n: V, r: number, tint: V) {
  const x = unit(cross(n, [0.3, 0.9, 0.2])), y = cross(n, x);
  for (let k = 0; k < 9; k++) { const inner = k > 4, a = k * (inner ? 1.571 : 1.257) + (inner ? 0.4 : 0), w = add(add([0, 0, 0], x, Math.cos(a)), y, Math.sin(a)), d = unit(add(w, n, inner ? 1.1 : 0.42)), across = unit(cross(n, w)), up = cross(across, d), s = 0.86 + 0.24 * rnd(); leaf(o, p, d, across, up, r * (inner ? 0.75 : 1), r * 0.42, [[0.42, 0.8], [0.86, 0.72], [0.94, 0.02]], n, 0.9); for (let i = 0; i < 6; i++) { o.surf.push(...tint.map(c => Math.min(255, Math.round(c * s))), layer.leaf); o.paint.push(150, inner ? 60 : 20, 0, 0); } }
  for (let k = 0; k < 5; k++) { const d = unit(add(n, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 0.9)), across = unit(cross(d, x)), up = cross(across, d); leaf(o, p, d, across, up, r * 0.5, r * 0.07, OVATE, n, 0.5); for (let i = 0; i < 6; i++) { o.surf.push(222, 176, 62, layer.leaf); o.paint.push(170, 0, 0, 0); } }
}
/** A camellia of 1.7 m, in flower as in December. Grown three times as large, since a tree's skeleton is measured for a tree. */
const camellia: Species = { height: 5.1, trunk: 0.55, crown: t => 0.35 + 1.25 * Math.sin(Math.min(1, t * 1.08 + 0.1) * Math.PI) ** 0.7, girth: 0.1, leaf: 0.17, ratio: 0.55, leaves: 11000, droop: 0.05, tint: [62, 88, 44], bark: [132, 124, 112], seed: 77, up: 0.25, spray: 6, stems: [3, 0.4, 0.6] };
const third = (m: MeshData): MeshData => ({ ...m, position: m.position.map(x => x / 3) });
function blooming(): MeshData {
  const m = third(leaves(camellia)), rnd = random(5), o = out(), n = m.position.length / 3;
  for (let k = 0, tries = 0; k < 34 && tries < 4000; tries++) { const i = Math.floor(rnd() * n) * 3, p: V = [m.position[i], m.position[i + 1], m.position[i + 2]], w = unit([p[0], (p[1] - 0.95) * 0.5, p[2]]); if (Math.hypot(p[0], p[2]) < 0.3 || p[1] < 0.35) continue; flower(o, rnd, add(p, w, 0.025), unit(add(w, [rnd() - 0.5, rnd() - 0.3, rnd() - 0.5], 0.7)), 0.042, [226, 74, 118]); k++; }
  const f = mesh(o); return { position: Float32Array.from([...m.position, ...f.position]), normal: Float32Array.from([...m.normal!, ...f.normal!]), surf: Uint8Array.from([...m.surf!, ...f.surf!]), paint: Uint8Array.from([...m.paint!, ...f.paint!]), index: Uint32Array.from([...m.index, ...f.index.map(i => i + n)]) };
}
export const trees: Record<string, Piece> = {
  ...Object.fromEntries(Object.entries(grove).flatMap(([n, s]): [string, Piece][] => [[`tree.${n}`, { mesh: () => wood(s), uv: 0.35 }], [`leaf.${n}`, { mesh: () => leaves(s), aggregate: 0.3 }]])),
  "tree.camellia": { mesh: () => third(wood(camellia)) }, "leaf.camellia": { mesh: blooming, aggregate: 0.3 },
};
export const treeHeight = Object.fromEntries(Object.entries(grove).map(([n, s]) => [n, s.height]));
