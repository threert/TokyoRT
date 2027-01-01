// Where things move: roads as directed lanes, signals, the ground's height, and a map of where people walk.
import { readParts, type FileParts } from "./atlas.ts";
import type { BlockCache } from "@threert/three/content";
import { Grades, terrainAt, terrainSamples, type Terrain } from "./survey.ts";
import { hypot } from "./hypot.ts";
export type Lane = { edge: number; /** Height of the road at each point, where it does not lie on the ground. */ up?: Float32Array; /** 1 along the points, -1 against them. */ dir: 1 | -1; from: number; to: number; length: number; lanes: number; one: boolean; wide: boolean; speed: number; /** x, z and metres from the start, three to a point. */ line: Float32Array; next: number[]; /** The junction whose lights it ends at, or -1. */ light: number; /** Lies between the lights of one junction. */ inner: boolean };
type Raw = { rails?: { name: string; pts: number[] }[]; nodes: number[][]; signals: number[]; edges: { a: number; b: number; one: number; lanes: number; wide: number; speed: number; pts: number[]; up?: number }[]; terrain: Terrain; terrains?: Terrain[]; grades?: number; parts?: FileParts; walkBits?: 2; walk: { x0: number; z0: number; w: number; h: number }; tops: { x0: number; z0: number; w: number; h: number; step: number } };
export type Junction = { x: number; z: number; /** Heading of the road that has green first. */ axis: number; shift: number; nodes: Set<number>; /** Everybody on foot goes at once, whichever way. */ all?: boolean };
export const LANE = 3.1, WALK = 1, SHARED = 2, CROSSING = 3;
const CYCLE = 52, /** Where everybody on foot goes at once the way over is long, and takes a round twice as long. */ ALL = 2 * CYCLE;
/** Crossings where all cars wait and people go all ways: Shibuya, Sukiyabashi, Ginza 4-chome, and those before the stations of Ueno, Ikebukuro and Akihabara. */
const SCRAMBLES = [[-3, 3338], [5745, 1960], [5924, 1948], [6905, -2590], [905, -4390], [6620, -905]];
/** The ring round a set of points that has no dent, and whether a place is within one. */
function hull(points: [number, number][]): [number, number][] {
  const p = points.sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list: [number, number][]) => { const r: [number, number][] = []; for (const c of list) { while (r.length > 1 && (r[r.length - 1][0] - r[r.length - 2][0]) * (c[1] - r[r.length - 2][1]) <= (r[r.length - 1][1] - r[r.length - 2][1]) * (c[0] - r[r.length - 2][0])) r.pop(); r.push(c); } return r.slice(0, -1); };
  return [...half(p), ...half([...p].reverse())];
}
const within = (ring: [number, number][], x: number, z: number) => ring.length > 2 && ring.every(([a, b], i) => { const [c, d] = ring[(i + 1) % ring.length]; return (c - a) * (z - b) - (d - b) * (x - a) >= 0; });

export class Net {
  /** The same simulation with a bounded survey already in memory. */
  static from(raw: Raw, terrain: ArrayBuffer, walk: ArrayBuffer, tops: ArrayBuffer, grades?: ArrayBuffer) {
    return new Net(raw, terrain, walk, tops, grades);
  }
  readonly lanes: Lane[] = []; readonly junctions: Junction[] = [];
  readonly walk: Uint8Array; private readonly ground: Uint16Array | Float32Array; private readonly raw: Pick<Raw, "terrain" | "terrains" | "walk" | "walkBits" | "tops" | "rails">;
  /** Railway lines: x, y, z of points along each. */ get rails() { return this.raw.rails ?? []; }
  time = 0; /** Roads that meet at each node. */ readonly arms: Uint8Array;
  private readonly grades?: Grades;
  private readonly tops: Uint8Array;
  private constructor(raw: Raw, terrain: ArrayBuffer, walk: ArrayBuffer, tops: ArrayBuffer, grades?: ArrayBuffer) {
    this.tops = new Uint8Array(tops);
    // The lane arrays replace the parsed graph. Only the grids and rail paths
    // are still needed after construction.
    const { rails, walkBits } = raw;
    this.raw = { terrain: raw.terrain, terrains: raw.terrains, tops: raw.tops, walk: raw.walk, rails, walkBits };
    this.walk = new Uint8Array(walk);
    const cells = terrainSamples(raw), metres = raw.walk.w * raw.walk.h;
    if (terrain.byteLength !== cells * 4 && terrain.byteLength !== cells * 2) throw new Error("Invalid terrain size");
    if (tops.byteLength !== raw.tops.w * raw.tops.h || walk.byteLength !== (walkBits === 2 ? Math.ceil(metres / 4) : metres))
      throw new Error("Invalid survey grid size");
    if ((grades?.byteLength ?? 0) !== (raw.grades ?? 0) * 12) throw new Error("Missing terrain grades");
    if (grades) this.grades = new Grades(grades, cells);
    this.ground = terrain.byteLength === cells * 4 ? new Float32Array(terrain) : new Uint16Array(terrain);
    const owner = new Map<number, number>();
    // Keep the earliest matching junction, updating its bucket as its centre moves.
    for (const i of raw.signals) {
      const [x, , z] = raw.nodes[i];
      let j = Infinity;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const list = this.grid.get(this.place3(x + a * 64, z + b * 64));
        if (list) for (const k of list) {
          const c = this.junctions[k];
          if (k < j && hypot(c.x - x, c.z - z) < 45) j = k;
        }
      }
      if (j === Infinity) j = this.junctions.push({ x, z, axis: 0, shift: (x * 0.013 + z * 0.021) % 1 * CYCLE, nodes: new Set() }) - 1;
      const c = this.junctions[j], n = c.nodes.size, old = this.place3(c.x, c.z);
      c.x = (c.x * n + x) / (n + 1); c.z = (c.z * n + z) / (n + 1);
      c.nodes.add(i); owner.set(i, j);
      const key = this.place3(c.x, c.z);
      if (n && old !== key) {
        const bucket = this.grid.get(old)!;
        bucket.splice(bucket.indexOf(j), 1);
      }
      if (!n || old !== key) {
        const bucket = this.grid.get(key);
        if (bucket) bucket.push(j); else this.grid.set(key, [j]);
      }
    }
    // Roads also meet between the lights of a wide junction. Who has come as far as that has passed them.
    const rings = this.junctions.map(c => c.nodes.size > 2 ? hull([...c.nodes].map(i => [raw.nodes[i][0], raw.nodes[i][2]] as [number, number])) : []), among = (i: number): number => { const own = owner.get(i); if (own !== undefined) return own; const [x, , z] = raw.nodes[i], j = this.junctionAt(x, z); return j >= 0 && within(rings[j], x, z) ? j : -1; };
    raw.edges.forEach((e, k) => {
      const n = e.pts.length / 3; for (const dir of e.one ? [1] as const : [1, -1] as const) {
        const line = new Float32Array(n * 3), up = e.up ? new Float32Array(n) : undefined; let s = 0; for (let i = 0; i < n; i++) { const q = dir > 0 ? i : n - 1 - i; line[i * 3] = e.pts[q * 3]; line[i * 3 + 1] = e.pts[q * 3 + 2]; if (up) up[i] = e.pts[q * 3 + 1]; if (i) s += hypot(line[i * 3] - line[i * 3 - 3], line[i * 3 + 1] - line[i * 3 - 2]); line[i * 3 + 2] = s; }
        const from = dir > 0 ? e.a : e.b, to = dir > 0 ? e.b : e.a, j = owner.get(to) ?? -1; if (s < 0.5) continue;
        this.lanes.push({ up, edge: k, dir, from, to, length: s, lanes: Math.max(1, e.one ? e.lanes : Math.round(e.lanes / 2)), one: !!e.one, wide: !!e.wide, speed: Math.min(70, e.speed) / 3.6 * 0.8, line, next: [], light: j >= 0 && (e.up ? owner.get(from) ?? -1 : among(from)) !== j ? j : -1, inner: !e.up && among(from) >= 0 && among(from) === among(to) });
      }
    });
    this.arms = new Uint8Array(raw.nodes.length); for (const e of raw.edges) { this.arms[e.a]++; this.arms[e.b]++; }
    const start = new Map<number, number[]>(); this.lanes.forEach((l, i) => { const a = start.get(l.from); if (a) a.push(i); else start.set(l.from, [i]); });
    for (const l of this.lanes) l.next = (start.get(l.to) ?? []).filter(i => this.lanes[i].edge !== l.edge);
    for (const [x, z] of SCRAMBLES) { const j = this.junctionAt(x, z, 60); if (j >= 0) this.scramble(j, x, z); }
    // One pass over the lanes instead of rescanning every lane for every light.
    const best = new Float64Array(this.junctions.length);
    for (const l of this.lanes) if (l.light >= 0) {
      const n = l.line.length, w = l.lanes + (l.wide ? 4 : 0);
      if (w > best[l.light]) {
        best[l.light] = w;
        this.junctions[l.light].axis = Math.atan2(l.line[n - 2] - l.line[n - 5], l.line[n - 3] - l.line[n - 6]);
      }
    }
  }
  static async load(base: string, get = fetch, cache?: BlockCache) {
    const read = async (name: string) => {
      const response = await get(base + "/" + name);
      if (!response.ok) throw new Error("Cannot read " + name + " (" + response.status + ")");
      return response;
    };
    const raw = await (await read("net.json")).json() as Raw;
    const data = async (name: string, bytes: number) => raw.parts
      ? (await readParts(base + "/" + name, raw.parts, bytes, get, cache)).buffer
      : (await read(name)).arrayBuffer();
    const metres = raw.walk.w * raw.walk.h;
    const [terrain, walk, tops, grades] = await Promise.all([
      data("terrain.bin", terrainSamples(raw) * 4),
      data("walk.bin", raw.walkBits === 2 ? Math.ceil(metres / 4) : metres),
      data("tops.bin", raw.tops.w * raw.tops.h),
      raw.grades ? data("grades.bin", raw.grades * 12) : undefined,
    ]);
    return new Net(raw, terrain, walk, tops, grades);
  }

  private readonly grid = new Map<number, number[]>(); private place3(x: number, z: number) { return (Math.floor(x / 64) + 500) * 1000 + Math.floor(z / 64) + 500; }
  /** Square metres of road where everybody walks at once, and by which junction's lights. */
  private readonly rounds = new Map<number, number>();
  /** Crossings for everybody at once on which a car still stands. */
  readonly taken = new Set<number>();
  /** Whether a car here stands on such a crossing. */
  takes(x: number, z: number) { const w = this.raw.walk, j = this.rounds.get(Math.floor(z - w.z0) * w.w + Math.floor(x - w.x0)); if (j !== undefined) this.taken.add(j); }
  /** The junction whose lights hold for whoever walks here, or waits a few steps from the road. The next one may be nearer to the edge of a wide one. */
  lights(x: number, z: number): number {
    const w = this.raw.walk; for (const r of [0, 3, 6]) for (let q = 0; q < (r ? 8 : 1); q++) { const j = this.rounds.get(Math.floor(z + r * Math.sin(q * Math.PI / 4) - w.z0) * w.w + Math.floor(x + r * Math.cos(q * Math.PI / 4) - w.x0)); if (j !== undefined) return j; }
    return this.junctionAt(x, z);
  }
  /** Where people go all ways at once, the whole of the junction is a way for them: the ground between its crossings. */
  private scramble(j: number, x: number, z: number) {
    const w = this.raw.walk, R = 40, marks: [number, number][] = [], at = (x: number, z: number) => (Math.floor(z - w.z0)) * w.w + Math.floor(x - w.x0);
    this.junctions[j].all = true;
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (a * a + b * b < R * R && this.kind(x + a, z + b) === CROSSING) marks.push([x + a, z + b]);
    const ring = hull(marks);
    for (const [u, v] of marks) this.rounds.set(at(u, v), j);
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (this.inside(x + a, z + b) && within(ring, x + a, z + b) && !this.kind(x + a, z + b) && !this.top(x + a, z + b)) {
      const k = at(x + a, z + b); if (this.raw.walkBits === 2) this.walk[k >> 2] |= CROSSING << ((k & 3) * 2); else this.walk[k] = CROSSING; this.rounds.set(k, j);
    }
  }
  private inside(x: number, z: number) { const w = this.raw.walk; return x >= w.x0 && z >= w.z0 && x < w.x0 + w.w && z < w.z0 + w.h; }
  private pavement(at: number) {
    return this.raw.walkBits === 2 ? (this.walk[at >> 2] >> ((at & 3) * 2)) & 3 : this.walk[at];
  }
  private round(j: number) { return this.junctions[j].all ? ALL : CYCLE; }
  /** Seconds into the round of these lights. */
  phase(j: number): number { return (this.time + this.junctions[j].shift) % this.round(j); }
  /** Sets the time so that these lights are `t` seconds into their round. */
  rewind(j: number, t: number) { const n = this.round(j); this.time = ((t - this.junctions[j].shift) % n + n) % n; }
  /** 2: green, 1: amber, 0: red, for whoever drives with this heading. */
  state(j: number, heading: number): 0 | 1 | 2 {
    const c = this.junctions[j], along = Math.abs(Math.cos(heading - c.axis)) > 0.7, t = this.phase(j);
    if (c.all) return along ? t < 26 ? 2 : t < 29 ? 1 : 0 : t >= 32 && t < 50 ? 2 : t >= 50 && t < 53 ? 1 : 0;
    return along ? t < 22 ? 2 : t < 25 ? 1 : 0 : t >= 29 && t < 45 ? 2 : t >= 45 && t < 48 ? 1 : 0;
  }
  /** The same for people: 2 as long as there is time to get across, 1 while whoever is on the way still may go on. */
  walks(j: number, heading: number): 0 | 1 | 2 {
    const c = this.junctions[j], t = this.phase(j); /* Nobody walks into the cars that have not got away yet, for a while. */ if (c.all) return t >= (this.taken.has(j) ? 64 : 57) && t < 80 ? 2 : t >= 80 && t < 98 ? 1 : 0;
    const along = Math.abs(Math.cos(heading - c.axis)) > 0.7; return along ? t < 15 ? 2 : t < 22 ? 1 : 0 : t >= 29 && t < 39 ? 2 : t >= 39 && t < 45 ? 1 : 0;
  }
  junctionAt(x: number, z: number, reach = 48): number { let best = -1, d = reach; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const l = this.grid.get(this.place3(x + a * 64, z + b * 64)); if (l) for (const i of l) { const c = this.junctions[i], e = hypot(c.x - x, c.z - z); if (e < d) { d = e; best = i; } } } return best; }
  /** The road's height above the sea. */
  height(x: number, z: number): number {
    const t = this.raw.terrains ? terrainAt(this.raw.terrains, x, z) : this.raw.terrain, u = Math.min(t.w - 1.001, Math.max(0, (x - t.x0) / t.step)), v = Math.min(t.h - 1.001, Math.max(0, (z - t.z0) / t.step)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = (t.offset ?? 0) + j * t.w + i, q = this.ground, s = q instanceof Uint16Array ? (t.max - t.min) / 65535 : 1, o = q instanceof Uint16Array ? t.min : 0;
    const y = o + s * ((q[k] * (1 - f) + q[k + 1] * f) * (1 - g) + (q[k + t.w] * (1 - f) + q[k + t.w + 1] * f) * g);
    return this.grades ? this.grades.height(y, t, k, f, g) : y;
  }
  /** The same as `top`, as it lies in memory. */
  get roofs() { return { data: this.tops as Uint8Array<ArrayBuffer>, ...this.raw.tops }; }
  /** Metres over the ground of what stands there. */
  top(x: number, z: number): number { const w = this.raw.tops, i = Math.floor((x - w.x0) / w.step), j = Math.floor((z - w.z0) / w.step); return i < 0 || j < 0 || i >= w.w || j >= w.h ? 0 : this.tops[j * w.w + i]; }
  /** Is a place in the light that comes from (x, y, z)? */
  sees(x: number, y: number, z: number, dx: number, dy: number, dz: number, far = 260): boolean { const f = hypot(dx, dz); if (f < 1e-3) return true; for (let d = 2; d < far; d += d < 40 ? 2 : 5) { const px = x + dx / f * d, pz = z + dz / f * d, t = this.top(px, pz); if (t && y + dy / f * d < this.height(px, pz) + t) return false; } return true; }
  kind(x: number, z: number): number { const w = this.raw.walk, i = Math.floor(x - w.x0), j = Math.floor(z - w.z0); return i < 0 || j < 0 || i >= w.w || j >= w.h ? 0 : this.pavement(j * w.w + i); }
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
