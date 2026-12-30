// Ground road centerlines, counted once even when a road carries traffic both ways.
// Length is measured in the same local metre coordinates as the survey.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { PLACES } from "../../src/places.ts";
import { PARTS } from "../../tools/areas.ts";
import { loop, sidewalk } from "../../tools/street-stops.ts";
import { frontages, type Frontages } from "./frontages.ts";
import { key, split } from "./cache.ts";
import { json, recipeAt } from "./install.ts";

export type Point = [x: number, z: number];
export type Segment = [x0: number, z0: number, x1: number, z1: number];
type Edge = { a: number; b: number; pts: number[]; wide?: number; up?: number };
type Net = { nodes: number[][]; edges: Edge[] };
export const block = 128;
const cell = (x: number) => Math.floor(x / block);
const at = (x: number, z: number) => key(cell(x), cell(z));

/** Clip at every grid line. In particular, the diagonal of a square belongs
 *  to a single block, and a segment on the boundary to the positive side. */
export function divide([ax, az, bx, bz]: Segment, visit: (id: string, length: number) => void) {
  const dx = bx - ax, dz = bz - az, n = Math.hypot(dx, dz);
  if (!n) return;
  const cuts = [0, 1];
  const cut = (a: number, b: number) => {
    for (let k = cell(Math.min(a, b)) + 1; k * block < Math.max(a, b); k++) cuts.push((k * block - a) / (b - a));
  };
  cut(ax, bx); cut(az, bz);
  cuts.sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const t = (cuts[i - 1] + cuts[i]) * 0.5, d = cuts[i] - cuts[i - 1];
    if (d > 1e-12) visit(at(ax + t * dx, az + t * dz), d * n);
  }
}
export function footprint(x: number, z: number, r: number, accept: (id: string) => boolean, fronts?: Frontages) {
  const gap = (a: number, i: number) => Math.max(0, a - (i + 1) * block, i * block - a);
  for (let i = cell(x - r); i <= cell(x + r); i++) for (let j = cell(z - r); j <= cell(z + r); j++) {
    if (gap(x, i) ** 2 + gap(z, j) ** 2 <= r * r && !accept(key(i, j))) return false;
  }
  return fronts?.visit(x,z,r,accept) ?? true;
}
// Use the same pieces to prioritize streets and to measure the completed
// installation. The larger radius at a midpoint covers the entire piece.
export function pieces(segments: Iterable<Segment>, visit: (x: number, z: number, radius: number, metres: number, dx: number, dz: number) => void) {
  for (const [a, b, c, d] of segments) {
    const len = Math.hypot(c - a, d - b), n = Math.ceil(len / 8);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      visit(a + (c - a) * t, b + (d - b) * t, 72 + len / n / 2, len / n, (c - a) / n, (d - b) / n);
    }
  }
}
/** One reproducible street cell per streamed district. Choose from the
 *  survey before looking at the installed cache or the cost of generation. */
export function districtSamples(world: { district: number; cell: number; districts: { x: number; z: number }[] },
  segments: Iterable<Segment>, possible: Set<string>) {
  const { district: size, cell: step } = world;
  const nearest = new Map<string, { distance2: number; id: string; x: number; z: number }>();
  pieces(segments, (x, z) => {
    const a = Math.floor(x / size), b = Math.floor(z / size), district = key(a, b);
    const distance2 = (x - (a + 0.5) * size) ** 2 + (z - (b + 0.5) * size) ** 2;
    if (distance2 >= (nearest.get(district)?.distance2 ?? Infinity) || !possible.has(at(x, z))) return;
    nearest.set(district, { distance2, id: key(Math.floor(x / step), Math.floor(z / step)), x, z });
  });
  return world.districts.map(({ x, z }) => {
    const district = key(x, z), sample = nearest.get(district);
    if (!sample) throw new Error("No street sample for district " + district);
    return { district, id: sample.id, x: sample.x, z: sample.z };
  });
}
export function routeCoverage(path: Point[], ready: Set<string>, fronts?: Frontages) {
  let total = 0, interior = 0, run = 0, longest = 0;
  const segments = path.slice(1).map<Segment>((p, i) => [...path[i], ...p]);
  pieces(segments, (x, z, r, n) => {
    total += n;
    if (footprint(x, z, r, id => ready.has(id), fronts)) {
      interior += n; run += n; longest = Math.max(longest, run);
    } else run = 0;
  });
  return { km: +(total / 1000).toFixed(3), interiorKm: +(interior / 1000).toFixed(3), longestKm: +(longest / 1000).toFixed(3) };
}
/** Use the longest continuous survey line with that name. Individual ways
 *  can end at a crossing or an entrance. Never jump between fragments. */
export function footpath(dir: string, name: string): Point[] {
  let longest = 0, path: Point[] = [];
  for (const a of recipeAt(dir).areas) {
    const f = join(dir, "tiles", a, "walks.json");
    if (!existsSync(f)) continue;
    const { ways } = json<{ ways: { name?: string; pts: number[] }[] }>(f);
    for (const w of ways) if (w.name === name) {
      const p = w.pts, points: Point[] = [];
      let metres = 0;
      for (let i = 0; i + 1 < p.length; i += 2) {
        if (i) metres += Math.hypot(p[i] - p[i-2], p[i+1] - p[i-1]);
        points.push([p[i], p[i+1]]);
      }
      if (metres > longest) { longest = metres; path = points; }
    }
  }
  return path;
}
export function walkPath(dir: string, name: string) {
  if (name === "turns") return Array.from({ length: 7 }, (_, i) => sidewalk[i % 2] as Point);
  if (name === "loop") return itinerary(json(join(dir, "city/net.json"))).path;
  const path = footpath(dir, name);
  if (path.length < 2) throw new Error("No continuous path named " + name);
  return path;
}

/** Cover the swept camera circle along every segment, even for fast motion. */
export function corridor(path: Point[], blocks = new Set<string>(), fronts?: Frontages) {
  for (let i = 0; i < path.length; i++) {
    const [x, z] = path[i], [u, v] = path[i + 1] ?? path[i], steps = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / 12));
    for (let j = 0; j < steps; j++) footprint(x + (u - x) * j / steps, z + (v - z) * j / steps, 79, id => { blocks.add(id); return true; }, fronts);
  }
  return blocks;
}
export function coverage(dir: string, fronts = frontages(dir)) {
  const net = json<Net>(join(dir, "city/net.json"));
  const lengths = new Map<string, number>(), segments: Segment[] = [], seen = new Set<string>();
  const add = (p: number[], step: number) => {
    for (let i = step; i < p.length; i += step) {
      const a = p[i - step], b = p[i - 1], c = p[i], d = p[i + step - 1];
      const k = a < c || (a === c && b < d) ? [a, b, c, d].join() : [c, d, a, b].join();
      if (seen.has(k)) continue;
      seen.add(k);
      const s: Segment = [a, b, c, d];
      segments.push(s);
      divide(s, (id, n) => lengths.set(id, (lengths.get(id) ?? 0) + n));
    }
  };
  for (const e of net.edges) if (!e.up) add(e.pts, 3);
  const paths = recipeAt(dir).areas;
  for (const a of paths) {
    const f = join(dir, "tiles", a, "walks.json");
    if (!existsSync(f)) continue;
    for (const w of json<{ ways: { pts: number[] }[] }>(f).ways) add(w.pts, 2);
  }
  const measure = (ready: Set<string>) => {
    let metres = 0, total = 0, interior = 0;
    for (const [b, n] of lengths) { total += n; if (ready.has(b)) metres += n; }
    pieces(segments, (x, z, r, n) => {
      if (ready.has(at(x, z)) && footprint(x, z, r, k => ready.has(k), fronts)) interior += n;
    });
    const km = (n: number) => +(n / 1000).toFixed(3);
    return { blocks: ready.size, km2: +(ready.size * block ** 2 / 1e6).toFixed(6), km: km(metres), interiorKm: km(interior), totalKm: km(total) };
  };
  // Coverage inside the index is a geometric ceiling. Clipping each
  // segment at the boundary avoids assigning a whole road to its midpoint.
  const extent = (possible: Set<string>) => {
    const { totalKm, km, interiorKm } = measure(possible);
    const outside = [...lengths].filter(([id]) => !possible.has(id));
    return {
      totalKm, indexedKm: km, indexedInteriorKm: interiorKm, outsideBlocks: outside.length,
      outsideMetres: +outside.reduce((n, [, m]) => n + m, 0).toFixed(3),
    };
  };
  return { lengths, segments, measure, extent, net, fronts };
}

/** A connected walk along real roads between the camera locations. One-way streets
 *  may be walked in both directions. Choose the nearest vertex on the largest component. */
export function route(net: Net, stops: Point[]): Point[] {
  const n = net.nodes.length, edges: { e: Edge; cost: number }[][] = Array.from({ length: n }, () => []);
  const id = Int32Array.from(net.nodes, (_, i) => i), find = (i: number) => { while (id[i] !== i) i = id[i] = id[id[i]]; return i; };
  for (const e of net.edges) {
    if (e.up) continue;
    const p = e.pts;
    let len = 0;
    for (let i = 3; i < p.length; i += 3) len += Math.hypot(p[i] - p[i-3], p[i+2] - p[i-1]);
    const way = { e, cost: len * (e.wide ? 0.91 : 1) };
    id[find(e.a)] = find(e.b); edges[e.a].push(way); edges[e.b].push(way);
  }
  const sizes = new Uint32Array(n);
  for (let i = 0; i < n; i++) sizes[find(i)]++;
  let big = 0;
  for (let i = 1; i < n; i++) if (sizes[i] > sizes[big]) big = i;
  const targets = stops.map(([x, z]) => {
    let index = -1, d = 350 ** 2;
    for (let i = 0; i < n; i++) if (id[i] === big) {
      const p = net.nodes[i], r = (x - p[0]) ** 2 + (z - p[2]) ** 2;
      if (r < d) { index = i; d = r; }
    }
    return index;
  }).filter(i => i >= 0);
  const road: Point[] = [], dist = new Float64Array(n), prev: Edge[] = [], queue: number[] = [], queued = new Uint8Array(n);
  for (let k = 1; k < targets.length; k++) {
    const from = targets[k - 1], to = targets[k];
    dist.fill(Infinity); dist[from] = 0; queue.length = 0; queue.push(from);
    for (let i = 0; i < queue.length; i++) {
      const u = queue[i]; queued[u] = 0;
      if (dist[u] >= dist[to]) continue;
      for (const { e, cost } of edges[u]) {
        const v = e.a === u ? e.b : e.a, d = dist[u] + cost;
        if (d >= dist[v]) continue;
        prev[v] = e; dist[v] = d;
        if (!queued[v]) { queued[v] = 1; queue.push(v); }
      }
    }
    const back: Point[] = [];
    for (let i = to; i !== from;) {
      const e = prev[i], p = e.pts;
      for (let j = 0; j < p.length; j += 3) {
        const off = e.a === i ? j : p.length - 3 - j;
        back.push([p[off], p[off+2]]);
      }
      i = e.a === i ? e.b : e.a;
    }
    road.push(...back.reverse());
  }
  return road;
}
export function itinerary(net: Net, fronts?: Frontages) {
  const priority = new Set<string>(), path = route(net, loop);
  const mark = (x: number, z: number, r: number) => footprint(x, z, r, id => { priority.add(id); return true; }, fronts);
  for (const r of [0, 75]) for (const p of PLACES) if (p.up < 100) mark(p.x, p.z, r);
  for (const [x, z] of loop) mark(x, z, 74);
  for (const [x0, z0, x1, z1] of PARTS.street.boxes) for (let z = z0; z <= z1; z += 2) for (let x = x0; x <= x1; x += 2)
    priority.add(key(Math.floor(x / 2), Math.floor(z / 2)));
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i-1], [u, v] = path[i], steps = Math.ceil(Math.hypot(u - x, v - z) / 12);
    for (let j = 0; j < steps; j++) mark(x + (u - x) * j / steps, z + (v - z) * j / steps, 79);
  }
  return { priority, path };
}
export function neighbors(id: string) {
  const [x, z] = split(id);
  return [key(x - 1, z), key(x + 1, z), key(x, z - 1), key(x, z + 1)];
}
