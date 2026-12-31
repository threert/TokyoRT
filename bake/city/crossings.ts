// Which crossings have lights. The map marks them at some of a crossing's nodes only, and leaves out some crossings of
// main roads: those get lights as well, and a post at the kerb of every road that comes in.
import { ISLAND, WALK, type City, type Prop } from "./data.ts";

export type Edge = { a: number; b: number; one: number; lanes: number; wide: number; speed: number; pts: number[] };
const DRIVE = new Set(["primary", "secondary", "tertiary", "trunk", "primary_link", "secondary_link", "tertiary_link", "trunk_link", "unclassified", "residential"]), WIDE = new Set(["primary", "secondary", "tertiary", "trunk", "primary_link", "secondary_link", "trunk_link", "motorway", "motorway_link"]);
type Arm = { to: number; length: number; wide: boolean; lanes: number; h: number };

type Road = { a: number; b: number; highway: string; layer?: number; tunnel?: number; oneway: number; lanes: number; maxspeed: number; pts: number[] };
type Roads = { nodes: number[][]; edges: Road[]; signals: number[] };
/** Adjacent surveys use local node numbers. Their boundary junctions share
 * horizontal survey coordinates, even when the ground samples differ. */
export function joinRoads(parts: Roads[]): Roads {
  if (!parts.length) throw new Error("Survey has no road network");
  if (parts.length === 1) return parts[0];
  const nodes: number[][] = [], edges: Road[] = [], signals = new Set<number>();
  const indices = new Map<string, number>(), seen = new Set<string>();
  for (const part of parts) {
    const ids = part.nodes.map(p => {
      const key = p[0] + "," + p[2];
      let i = indices.get(key);
      if (i === undefined) indices.set(key, i = nodes.push(p) - 1);
      return i;
    });
    for (const s of part.signals) signals.add(ids[s]);
    for (const e of part.edges) {
      const a = ids[e.a], b = ids[e.b];
      const key = [a, b, e.highway, e.layer, e.tunnel, e.oneway, ...e.pts.filter((_, i) => i % 3 !== 1)].join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ ...e, a, b });
    }
  }
  return { nodes, edges, signals: [...signals] };
}

/** Needs the raster. */
export function crossings(city: City): { nodes: number[][]; edges: Edge[]; lit: number[]; posts: Prop[] } {
  const roads = joinRoads(city.read("roads.json")), nodes = roads.nodes;
  const edges: Edge[] = roads.edges.filter((e: any) => DRIVE.has(e.highway) && !e.tunnel && !e.layer).map((e: any) => ({ a: e.a, b: e.b, one: e.oneway, lanes: e.lanes || 1, wide: WIDE.has(e.highway) ? 1 : 0, speed: e.maxspeed || 30, pts: e.pts.map((v: number) => Math.round(v * 100) / 100) }));
  const arms = new Map<number, Arm[]>(), arm = (a: number, l: Arm) => { const q = arms.get(a); if (q) q.push(l); else arms.set(a, [l]); }, length = (p: number[]) => { let s = 0; for (let i = 3; i < p.length; i += 3) s += Math.hypot(p[i] - p[i - 3], p[i + 2] - p[i - 1]); return s; };
  for (const e of edges) { const p = e.pts, n = p.length, s = length(p), o = { length: s, wide: !!e.wide, lanes: e.lanes }; arm(e.a, { ...o, to: e.b, h: Math.atan2(p[5] - p[2], p[3] - p[0]) }); arm(e.b, { ...o, to: e.a, h: Math.atan2(p[n - 4] - p[n - 1], p[n - 6] - p[n - 3]) }); }
  const lights = new Map<string, [number, number][]>();
  const add = (x: number, z: number) => {
    const k = Math.floor(x / 32) + "," + Math.floor(z / 32);
    const bucket = lights.get(k);
    if (bucket) bucket.push([x, z]); else lights.set(k, [[x, z]]);
  };
  const nearby = (x: number, z: number, radius: number) => {
    let n = 0;
    for (let j = Math.floor((z - radius) / 32); j <= Math.floor((z + radius) / 32); j++)
      for (let i = Math.floor((x - radius) / 32); i <= Math.floor((x + radius) / 32); i++)
        for (const [a, b] of lights.get(i + "," + j) ?? []) if (Math.hypot(a - x, b - z) < radius) n++;
    return n;
  };
  for (const t of city.manifest.tiles) for (const p of city.tile(t.x, t.z)!.props) if (p.kind === 4) add(p.x, p.z);
  const lit = new Set<number>(roads.signals);
  for (const [i, l] of arms) {
    const w = l.filter(a => a.wide); if (l.length < 3 || lit.has(i) || !w.length) continue; const [x, , z] = nodes[i], n = nearby(x, z, 26);
    if (n >= 2 || (w.length > 2 && w.reduce((s, a) => s + a.lanes, 0) >= 8 && w.some(a => w.some(b => Math.abs(Math.sin(a.h - b.h)) > 0.6)))) lit.add(i);
  }
  // Whatever else of a crossing lies between has them too.
  for (const s of [...lit]) { const open: [number, number][] = [[s, 0]], seen = new Set([s]); for (const [i, d] of open) for (const a of arms.get(i) ?? []) if (a.wide && d + a.length < 26 && !seen.has(a.to)) { seen.add(a.to); if (arms.get(a.to)!.length > 2) lit.add(a.to); open.push([a.to, d + a.length]); } }
  const posts: Prop[] = [];
  for (const e of edges) if (e.wide) for (const dir of e.one ? [1] : [1, -1]) {
    const to = dir > 0 ? e.b : e.a, from = dir > 0 ? e.a : e.b, p = e.pts, n = p.length, s = length(p); if (!lit.has(to) || s < 10 || (lit.has(from) && s < 45)) continue;
    const [x1, z1, x0, z0] = dir > 0 ? [p[n - 3], p[n - 1], p[n - 6], p[n - 4]] : [p[0], p[2], p[3], p[5]], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.5) continue; const dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    // From the stop line to the left, up to the pavement.
    let best: [number, number] | undefined; for (const back of [9, 11, 7, 13]) { for (let o = 2; o < 16 && !best; o += 0.4) { const x = x1 - dx * back + dz * o, z = z1 - dz * back - dx * o, k = city.kindAt(x, z); if ((k === WALK || (k === ISLAND && o > 4)) && !city.buildingAt(x, z)) best = [x + dz * 0.35, z - dx * 0.35]; } if (best) break; }
    if (!best || nearby(best[0], best[1], 15)) continue;
    add(best[0], best[1]);
    posts.push({ kind: 4, variant: 0, rot: Math.atan2(-dz, dx), x: best[0], z: best[1], scale: 1 });
  }
  return { nodes, edges, lit: [...lit], posts };
}
const known = new WeakMap<City, Prop[]>();
/** The posts that the map leaves out. */
export function missingPosts(city: City): Prop[] { if (city.posts) return city.posts; let p = known.get(city); if (!p) known.set(city, p = crossings(city).posts); return p; }
