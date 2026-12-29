// Where things move: roads as directed lanes, signals, the ground's height, and a map of where people walk.
import { atJunction, crossingClock, markCrossings, stopAt } from "./crosswalks.ts";
import { reserveStairs } from "./plazas.ts";
import { hypot } from "./hypot.ts";
import { Steps } from "./terrain.ts";
import { Promenades } from "./promenade.ts";
import { streetPosts } from "./posts.ts";
export type Lane = { edge: number; /** Height of the road at each point, where it does not lie on the ground. */ up?: Float32Array; /** 1 along the points, -1 against them. */ dir: 1 | -1; from: number; to: number; length: number; lanes: number; one: boolean; wide: boolean; speed: number; /** x, z and metres from the start, three to a point. */ line: Float32Array; next: number[]; /** The junction whose lights it ends at, or -1. */ light: number; /** Measured offset of the stop line. */ stop?: number };
export type Terrain = { x0: number; z0: number; step: number; w: number; h: number; min: number; max: number; offset?: number };
/** Match City.land, including the boundary samples between the independently gridded surveys. */
export function terrainAt(lands: Terrain[], x: number, z: number): Terrain {
  let nearest = lands[0], d = Infinity;
  for (let i = 0; i < lands.length; i++) {
    const t = lands[i], u = Math.max(0, t.x0 - x, x - t.x0 - (t.w - 1) * t.step), v = Math.max(0, t.z0 - z, z - t.z0 - (t.h - 1) * t.step);
    if (!u && !v) return t;
    const e = u * u + v * v;
    if (e < d) { d = e; nearest = t; }
  }
  return nearest;
}
type Raw = { promenades?: number[][]; streetSurvey?: number; rails?: { name: string; pts: number[] }[]; nodes: number[][]; signals: number[]; edges: { a: number; b: number; one: number; lanes: number; wide: number; speed: number; pts: number[]; up?: number }[]; terrain: Terrain; terrains?: Terrain[]; walk: { x0: number; z0: number; w: number; h: number }; tops: { x0: number; z0: number; w: number; h: number; step: number } };
export type Junction = { x: number; z: number; /** Heading of the road that has green first. */ axis: number; shift: number; nodes: Set<number>; /** Everybody on foot goes at once, whichever way. */ all?: boolean; crossing?: ReturnType<typeof crossingClock> };
export const LANE = 3.1, WALK = 1, SHARED = 2, CROSSING = 3;
const CYCLE = 52;
/** Crossings where all cars wait and people go all ways: Shibuya, Sukiyabashi, Ginza 4-chome, and those before the stations of Ueno, Ikebukuro and Akihabara. */
const SCRAMBLES = [[-3, 3338], [5745, 1960], [5924, 1948], [6905, -2590], [905, -4390], [6620, -905]];

export class Net {
  /** Upgraded street packs can share a network with a legacy web export. */
  readonly surveyed: boolean;
  deliveries?: import("./posts.ts").Posts;
  readonly lanes: Lane[] = []; readonly junctions: Junction[] = [];
  readonly walk: Uint8Array; private readonly ground: Uint16Array | Float32Array; private readonly raw: Raw;
  /** Railway lines: x, y, z of points along each. */ get rails() { return this.raw.rails ?? []; }
  /** The map reads the survey without another network request. */
  get mapData() { return this.raw; }
  time = 0; /** Roads that meet at each node. */ readonly arms: Uint8Array;
  private readonly tops: Uint8Array;
  private readonly steps?: Steps;
  readonly promenades?: Promenades;
  private constructor(raw: Raw, terrain: ArrayBuffer, walk: ArrayBuffer, tops: ArrayBuffer, streets: boolean) {
    this.surveyed = streets || raw.streetSurvey === 1;
    this.tops = new Uint8Array(tops);
    if (raw.promenades?.length) this.promenades = new Promenades(raw.promenades);
    this.raw = raw; this.walk = new Uint8Array(walk);
    const cells = raw.terrains?.reduce((n, t) => n + t.w * t.h, 0) ?? raw.terrain.w * raw.terrain.h;
    this.ground = terrain.byteLength === cells * 2 ? new Uint16Array(terrain) : new Float32Array(terrain, 0, cells);
    if (terrain.byteLength > cells * 4) this.steps = new Steps(terrain, cells);
    const near = raw.signals.map(i => ({ i, p: raw.nodes[i] })), owner = new Map<number, number>();
    // Lights less than 45 m apart are one junction's.
    const nearby = new Near(45);
    for (const { i, p } of near) {
      // A center moves as more lights join it. Filter stale bin hits by the
      // current position, retaining the first match of the original scan.
      let j = this.junctions.length;
      nearby.each(p[0], p[2], 45, k => {
        const c = this.junctions[k];
        if (k < j && hypot(c.x - p[0], c.z - p[2]) < 45) j = k;
      });
      if (j === this.junctions.length) this.junctions.push({
        x: p[0], z: p[2], axis: 0, shift: (p[0] * 0.013 + p[2] * 0.021) % 1 * CYCLE, nodes: new Set(),
      });
      const c = this.junctions[j], n = c.nodes.size;
      c.x = (c.x * n + p[0]) / (n + 1); c.z = (c.z * n + p[2]) / (n + 1);
      c.nodes.add(i); owner.set(i, j); nearby.add(j, c.x, c.z);
    }
    raw.edges.forEach((e, k) => {
      const n = e.pts.length / 3; for (const dir of e.one ? [1] as const : [1, -1] as const) {
        const line = new Float32Array(n * 3), up = e.up ? new Float32Array(n) : undefined; let s = 0; for (let i = 0; i < n; i++) { const q = dir > 0 ? i : n - 1 - i; line[i * 3] = e.pts[q * 3]; line[i * 3 + 1] = e.pts[q * 3 + 2]; if (up) up[i] = e.pts[q * 3 + 1]; if (i) s += hypot(line[i * 3] - line[i * 3 - 3], line[i * 3 + 1] - line[i * 3 - 2]); line[i * 3 + 2] = s; }
        const from = dir > 0 ? e.a : e.b, to = dir > 0 ? e.b : e.a, j = owner.get(to) ?? -1; if (s < 0.5) continue;
        this.lanes.push({ up, edge: k, dir, from, to, length: s, lanes: Math.max(1, e.one ? e.lanes : Math.round(e.lanes / 2)), one: !!e.one, wide: !!e.wide, speed: Math.min(70, e.speed) / 3.6 * 0.8, line, next: [], light: j >= 0 && owner.get(from) !== j ? j : -1 });
      }
    });
    this.arms = new Uint8Array(raw.nodes.length); for (const e of raw.edges) { this.arms[e.a]++; this.arms[e.b]++; }
    const start = new Map<number, number[]>(); this.lanes.forEach((l, i) => { const a = start.get(l.from); if (a) a.push(i); else start.set(l.from, [i]); });
    for (const l of this.lanes) l.next = (start.get(l.to) ?? []).filter(i => this.lanes[i].edge !== l.edge);
    this.junctions.forEach((c, j) => { const k = this.place3(c.x, c.z), l = this.grid.get(k); if (l) l.push(j); else this.grid.set(k, [j]); });
    for (const [x, z] of SCRAMBLES) { const j = this.junctionAt(x, z, 60); if (j >= 0) this.scramble(j); }
    if (this.surveyed) {
      markCrossings(this.walk, raw.walk, CROSSING, WALK);
      reserveStairs(this.walk, raw.walk);
    }
    // A long crossing may run closer to a neighbour's signal than to its
    // own road node. Its kerbs and all of its signal heads share one clock.
    this.junctions.forEach((c, j) => {
      if (c.crossing) this.regulated.push({ id: j, extent: atJunction(c.x, c.z)!.extent });
    });
    const widths = new Float32Array(this.junctions.length);
    for (const l of this.lanes) {
      const end = l.line.length, x = l.line[end - 3], z = l.line[end - 2];
      // Several signal nodes may belong to the same open carriageway.
      // Stop on entry. Treat the little links inside as part of the route.
      if (this.surveyed && !l.up && l.light >= 0) {
        const plan = atJunction(x, z, 3);
        if (plan) {
          const id = this.regulated.find(r => r.extent === plan.extent)?.id;
          if (id !== undefined) {
            l.stop = stopAt(plan, l.line);
            l.light = l.stop === undefined ? -1 : id;
          }
        }
      }
      if (l.light < 0) continue;
      const w = l.lanes + (l.wide ? 4 : 0), n = l.line.length;
      if (w > widths[l.light]) {
        widths[l.light] = w;
        this.junctions[l.light].axis = Math.atan2(l.line[n - 2] - l.line[n - 5], l.line[n - 3] - l.line[n - 6]);
      }
    }
  }
  static async load(base: string, streets = false,
    read: (path: string) => Promise<Pick<Response, "json" | "arrayBuffer">> = path => fetch(path)) {
    const get = (n: string) => read(`${base}/${n}`);
    const [raw, terrain, walk, tops] = await Promise.all([
      get("net.json").then(r => r.json()), get("terrain.bin").then(r => r.arrayBuffer()),
      get("walk.bin").then(r => r.arrayBuffer()), get("tops.bin").then(r => r.arrayBuffer())
    ]);
    return new Net(raw, terrain, walk, tops, streets);
  }

  private readonly regulated: { id: number; extent: number[] }[] = [];
  private readonly grid = new Map<number, number[]>(); private place3(x: number, z: number) { return (Math.floor(x / 64) + 500) * 1000 + Math.floor(z / 64) + 500; }
  /** The open ground of a crossing becomes a way for people. */
  private scramble(j: number) { const c = this.junctions[j], w = this.raw.walk, R = 17; c.all = true; const plan = this.surveyed && atJunction(c.x, c.z); if (plan) { c.crossing = crossingClock(plan); return; } for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const i = Math.floor(c.x + x - w.x0), k = Math.floor(c.z + z - w.z0); if (x * x + z * z < R * R && i >= 0 && k >= 0 && i < w.w && k < w.h && !this.walk[k * w.w + i] && !this.top(c.x + x, c.z + z)) this.walk[k * w.w + i] = CROSSING; } }
  /** A turning driver may still be leaving the far arm. Extend the all-red
   * interval, preserving the entire walk and clearance once it is free. */
  holdCrossings(dt: number, occupied: (extent: number[]) => boolean) {
    if (dt <= 0) return;
    for (const { id, extent } of this.regulated) {
      const c = this.junctions[id], { cycle, enter } = c.crossing!;
      const t = (this.time + c.shift) % cycle;
      if (t < enter && t + dt >= enter - 1e-7 && occupied(extent)) c.shift -= dt;
    }
  }
  /** Keep the clearance indication until the last person has reached
   * the kerb. Only check the crowd on the step that would end clearance. */
  clearCrossings(dt: number, walking: (id: number) => boolean) {
    if (dt <= 0) return;
    for (const { id } of this.regulated) {
      const c = this.junctions[id], { cycle } = c.crossing!;
      const t = (this.time + c.shift) % cycle;
      if (t < cycle - 1 && t + dt >= cycle - 1 - 1e-7 && walking(id)) c.shift -= dt;
    }
  }
  /** 2: green, 1: amber, 0: red, for whoever drives with this heading. */
  state(j: number, heading: number): 0 | 1 | 2 {
    const c = this.junctions[j], along = Math.abs(Math.cos(heading - c.axis)) > 0.7, t = (this.time + c.shift) % (c.crossing?.cycle ?? CYCLE);
    if (c.all) return along ? t < 13 ? 2 : t < 16 ? 1 : 0 : t >= 18 && t < 29 ? 2 : t >= 29 && t < 32 ? 1 : 0;
    return along ? t < 22 ? 2 : t < 25 ? 1 : 0 : t >= 29 && t < 45 ? 2 : t >= 45 && t < 48 ? 1 : 0;
  }
  /** The same for people: 2 as long as there is time to get across, 1 while whoever is on the way still may go on. */
  walks(j: number, heading: number): 0 | 1 | 2 {
    const c = this.junctions[j], clock = c.crossing, t = (this.time + c.shift) % (clock?.cycle ?? CYCLE);
    if (clock) return t < clock.enter ? 0 : t < clock.finish ? 2 : t < clock.cycle - 1 ? 1 : 0;
    if (c.all) return t >= 33 && t < 44 ? 2 : t >= 44 && t < 51 ? 1 : 0;
    const along = Math.abs(Math.cos(heading - c.axis)) > 0.7; return along ? t < 15 ? 2 : t < 22 ? 1 : 0 : t >= 29 && t < 39 ? 2 : t >= 39 && t < 45 ? 1 : 0;
  }
  junctionAt(x: number, z: number, reach = 48): number {
    for (const { id, extent: [x0, z0, x1, z1] } of this.regulated)
      if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return id;
    let best = -1, d = reach; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const l = this.grid.get(this.place3(x + a * 64, z + b * 64)); if (l) for (const i of l) { const c = this.junctions[i], e = hypot(c.x - x, c.z - z); if (e < d) { d = e; best = i; } } } return best; }
  /** The road's height above the sea. */
  height(x: number, z: number): number {
    const t = this.raw.terrains ? terrainAt(this.raw.terrains, x, z) : this.raw.terrain, u = Math.min(t.w - 1.001, Math.max(0, (x - t.x0) / t.step)), v = Math.min(t.h - 1.001, Math.max(0, (z - t.z0) / t.step)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = (t.offset ?? 0) + j * t.w + i, q = this.ground, s = q instanceof Uint16Array ? (t.max - t.min) / 65535 : 1, o = q instanceof Uint16Array ? t.min : 0;
    const y = o + s * ((q[k] * (1 - f) + q[k + 1] * f) * (1 - g) + (q[k + t.w] * (1 - f) + q[k + t.w + 1] * f) * g);
    const land = this.steps?.height(k,t.w,f,g,y,t.step) ?? y;
    const lift = this.promenades?.lift(x,z);
    // Walkers on a raised sidewalk already add its 15 cm step. Only
    // the lower lane between the shops has been lifted.
    return lift && this.kind(x,z)!==WALK ? land+lift : land;
  }
  /** The same as `top`, as it lies in memory. */
  get roofs() { return { data: this.tops as Uint8Array<ArrayBuffer>, ...this.raw.tops }; }
  /** Metres over the ground of what stands there. */
  top(x: number, z: number): number { const w = this.raw.tops, i = Math.floor((x - w.x0) / w.step), j = Math.floor((z - w.z0) / w.step); return i < 0 || j < 0 || i >= w.w || j >= w.h ? 0 : this.tops[j * w.w + i]; }
  /** Is a place in the light that comes from (x, y, z)? */
  sees(x: number, y: number, z: number, dx: number, dy: number, dz: number, far = 260): boolean { const f = hypot(dx, dz); if (f < 1e-3) return true; for (let d = 2; d < far; d += d < 40 ? 2 : 5) { const px = x + dx / f * d, pz = z + dz / f * d, t = this.top(px, pz); if (t && y + dy / f * d < this.height(px, pz) + t) return false; } return true; }
  kind(x: number, z: number): number {
    const w=this.raw.walk,i=Math.floor(x-w.x0),j=Math.floor(z-w.z0);
    if (i<0 || j<0 || i>=w.w || j>=w.h) return 0;
    const k=this.walk[j*w.w+i];
    if(k!==WALK && k!==SHARED)return k;
    return ((this.surveyed && streetPosts.occupied(x,z)) || this.deliveries?.occupied(x,z)) ? 0 : k;
  }
  /** A place on a lane: `lane` counts from the left kerb inwards. Writes x, z, the heading's cosine and sine, and the height of the road or NaN where it lies on the ground. */
  place(l: Lane, s: number, lane: number, out: Float32Array) {
    const p = l.line, n = p.length / 3; let i = 0; while (i + 2 < n && p[i * 3 + 5] < s) i++;
    const x0 = p[i * 3], z0 = p[i * 3 + 1], dx = p[i * 3 + 3] - x0, dz = p[i * 3 + 4] - z0, L = hypot(dx, dz) || 1, t = (s - p[i * 3 + 2]) / L, c = dx / L, d = dz / L;
    // Traffic keeps to the left. Metres to the right of the drawn line:
    const right = l.one ? (lane - (l.lanes - 1) / 2) * LANE : -(l.lanes - lane - 0.5) * LANE * (l.wide ? 1 : 0.75);
    out[0] = x0 + dx * t - d * right; out[1] = z0 + dz * t + c * right; out[2] = c; out[3] = d; out[4] = l.up ? l.up[i] + (l.up[i + 1] - l.up[i]) * Math.min(1, Math.max(0, t)) : NaN;
  }
}
/** A square grid that says who is near. */
export class Near {
  private readonly cells = new Map<number, number[]>(); private readonly size: number;
  constructor(size: number) { this.size = size; }
  clear() { this.cells.clear(); }
  private key(i: number, j: number) { return (i + 5000) * 10007 + j + 5000; }
  add(id: number, x: number, z: number) { const k = this.key(Math.floor(x / this.size), Math.floor(z / this.size)), l = this.cells.get(k); if (l) l.push(id); else this.cells.set(k, [id]); }
  each(x: number, z: number, r: number, f: (id: number) => void) { const S = this.size; for (let j = Math.floor((z - r) / S); j <= Math.floor((z + r) / S); j++) for (let i = Math.floor((x - r) / S); i <= Math.floor((x + r) / S); i++) { const l = this.cells.get(this.key(i, j)); if (l) for (let k = 0; k < l.length; k++) f(l[k]); } }
}
export const random = (seed: number) => () => { let t = seed += 0x6d2b79f5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
