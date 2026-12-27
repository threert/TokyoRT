// The strip of green between the carriageway and those who walk: along most wide streets of Tokyo a clipped hedge stands behind the
// kerb, in a bed of its own, from one tree to the next. It ends before crossings and lets people through every dozen metres.
import { fractal } from "@threert/sculpt";
import { layer } from "../layers.ts";
import { look, type Builder, type V3 } from "./build.ts";
import { Dice, WALK, type City } from "./data.ts";
import { green, hedgeOf, low } from "./greens.ts";
import { zebra, type Kerb, type Side } from "./lanes.ts";
import { overhead } from "./room.ts";
import { floor } from "./street.ts";

const SOIL = look(0x43362a, layer.soil, 1), STONES = [0x8f8c85, 0xa8a49b, 0x7b7974] as const;
/** From the kerb: where the bed begins, and how wide it is. */
const OFF = 0.24, WIDE = 0.86, STEP = 0.5;
type Free = (x: number, z: number) => boolean;

export function strip(b: Builder, city: City, s: Side, here: (x: number, z: number) => boolean, free: Free, fenced: (x: number, z: number) => boolean, take: (x: number, z: number, r: number) => void, depth: (k: Kerb) => number) {
  const { pts } = s.edge, first = s.at(6.5) ?? s.at(s.length / 2), d = new Dice(Math.round(pts[0]), Math.round(pts[2]), Math.round(s.length), first && first.dx * (pts[pts.length - 3] - pts[0]) + first.dz * (pts[pts.length - 1] - pts[2]) > 0 ? 341 : 343, s.right ? 1 : 0), deep: number[] = []; if (s.busy < 0.5 || s.length < 24 || !d.chance(s.busy >= 0.8 ? 0.62 : 0.34)) return;
  for (let at = 6; at < s.length - 6; at += 4) { const k = s.at(at); if (k) deep.push(depth(k)); } deep.sort((a, c) => a - c); if (deep.length < 3 || deep[deep.length >> 1] < 3.1) return;
  const sort = hedgeOf(d), high = d.range(0.72, 1.12), stone = look(d.pick(STONES), layer.granite, 0.8), tint = green(d), bare = d.chance(0.22), N = Math.floor((s.length - 13) / STEP), mid = OFF + WIDE / 2;
  // Where it can be, then the gaps that people need.
  const posts = Array.from({ length: Math.max(0, N) + 1 }, (_, i) => { const k = s.at(6.5 + i * STEP); if (!k || depth(k) < 2.9 || fenced(k.x, k.z) || zebra(city, k.x, k.z, 2.4)) return undefined; const x = k.x + k.ox * mid, z = k.z + k.oz * mid; return city.kindAt(x, z) === WALK && free(x, z) && overhead(city, x, z) > city.ground(x, z) + 3 ? k : undefined; });
  for (let i = 14 + d.int(12); i < posts.length; i += 18 + d.int(22)) for (let q = 0; q < 3; q++) posts[i + q] = undefined;
  for (let i = 0; i < posts.length;) {
    let e = i; while (e < posts.length && posts[e] && (e === i || (Math.hypot(posts[e]!.x - posts[e - 1]!.x, posts[e]!.z - posts[e - 1]!.z) < STEP * 1.3 && posts[e]!.ox * posts[e - 1]!.ox + posts[e]!.oz * posts[e - 1]!.oz > 0.97))) e++;
    if (e - i >= 5) bed(posts.slice(i, e) as Kerb[]); i = Math.max(e, i + 1);
  }
  function bed(run: Kerb[]) {
    const P = (k: Kerb, w: number, up = 0): V3 => { const x = k.x + k.ox * w, z = k.z + k.oz * w; return [x, floor(city, x, z) + up, z]; };
    for (const k of run) take(k.x + k.ox * mid, k.z + k.oz * mid, WIDE / 2);
    // Its stones, a metre each.
    for (let i = 0; i + 1 < run.length; i += 2) { const j = Math.min(run.length - 1, i + 2); if (j === i) break; const m = P(run[i], mid); if (!here(m[0], m[2])) continue; b.stone(P(run[j], OFF + 0.05, 0.075), P(run[i], OFF + 0.05, 0.075), 0.1, 0.2, stone); b.stone(P(run[i], OFF + WIDE - 0.05, 0.075), P(run[j], OFF + WIDE - 0.05, 0.075), 0.1, 0.2, stone); }
    for (const [k, w] of [[run[0], 1], [run[run.length - 1], -1]] as const) { const m = P(k, mid); if (here(m[0], m[2])) { const [a, c] = w > 0 ? [P(k, OFF + 0.1, 0.075), P(k, OFF + WIDE - 0.1, 0.075)] : [P(k, OFF + WIDE - 0.1, 0.075), P(k, OFF + 0.1, 0.075)]; b.stone(a, c, 0.1, 0.2, stone); } }
    // Earth, heaped a little along its middle.
    const M = 4, row = (k: Kerb) => { const base = b.pos.length / 3; for (let j = 0; j <= M; j++) { const f = j / M, p = P(k, OFF + 0.08 + (WIDE - 0.16) * f), up = 0.035 + 0.05 * Math.sin(Math.PI * f) + 0.03 * fractal(p[0] * 2.7, 0.7, p[2] * 2.7, 2), t = 0.92 + 0.4 * fractal(p[0] * 1.6, 2.3, p[2] * 1.6, 2); b.vertex(p[0], p[1] + up, p[2], k.ox * (f - 0.5) * 0.3, 0.98, k.oz * (f - 0.5) * 0.3, { ...SOIL, tint: SOIL.tint.map(c => Math.max(0, Math.min(255, c * t))) as [number, number, number] }, 120); } return base; };
    for (let i = 0; i + 1 < run.length; i++) { const m = P(run[i], mid); if (!here(m[0], m[2])) continue; const p = row(run[i]), q = row(run[i + 1]), A = run[i], turn = A.dx * A.oz - A.dz * A.ox; for (let j = 0; j < M; j++) { const [a, c, e, g] = [p + j, p + j + 1, q + j + 1, q + j]; if (turn > 0) { b.tri(a, c, e); b.tri(a, e, g); } else { b.tri(a, e, c); b.tri(a, g, e); } } }
    // The hedge: plants of one kind, one or two of which have died, or low ones where nobody has money for shears.
    for (let i = 0; i + 1 < run.length; i += 2) {
      const j = Math.min(run.length - 1, i + 2), a = P(run[i], mid), c = P(run[j], mid), x = (a[0] + c[0]) / 2, z = (a[2] + c[2]) / 2, L = Math.hypot(c[0] - a[0], c[2] - a[2]); if (!here(x, z)) continue; const e = new Dice(x, z, 345), y = (a[1] + c[1]) / 2 + 0.05, way = Math.atan2(-(c[2] - a[2]), c[0] - a[0]);
      if (e.chance(0.045)) { if (e.chance(0.6)) b.put("leaf.litter1", x, y + 0.02, z, e.range(0, 6.28), { s: 0.7 }); if (e.chance(0.5)) b.put("leaf.weed2", x, y, z, e.range(0, 6.28), { s: e.range(0.8, 1.4) }); continue; }
      if (bare) { for (const u of [-0.25, 0.25]) if (e.chance(0.86)) b.put(low(e, 0.3), x + run[i].dx * u, y, z + run[i].dz * u, e.range(0, 6.28), { s: e.range(0.7, 1.02), tint }); continue; }
      b.put(sort, x + e.range(-0.03, 0.03), y, z + e.range(-0.03, 0.03), way + e.int(2) * Math.PI, { sx: L * 1.1, sy: high * e.range(0.9, 1.12), sz: e.range(0.98, 1.16), tint: e.chance(0.12) ? green(e) : tint });
    }
  }
}
