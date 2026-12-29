import { inSplay } from "../../src/crosswalks.ts";
import { stepHeight } from "../../src/terrain.ts";
import { pedestrianPaths, Promenades } from "../../src/promenade.ts";
import { sample } from "./survey.ts";
// The surveyed city: compiled tiles, terrain, and a raster of what is where, shared by all threads.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Park } from "./open.ts";
import { grade } from "./grade.ts";
import { decodeTile } from "./tileformat.js";
import { applyRegister,type Register,type Tenant } from "./tenants.ts";
import { seatFascia } from "./shop-signs.ts";

export const CELL = 64;
export type Ring = Float32Array;
export type Building = { usage: number; storeys: number; flags: number; base: number; height: number; hint: number; polygons: Ring[][]; surfaces: { roof: boolean; rings: Float32Array[] }[]; id: number; x: number; z: number };
export type Area = { kind: number; code: number; polygons: Ring[][] };
export type Prop = { kind: number; variant: number; rot: number; x: number; z: number; scale: number };
export type Sign = { tenant?:Tenant; caption?:string; style: number; color: number; x: number; y: number; z: number; nx: number; nz: number; w: number; h: number; text: string };
export type Tile = { tx: number; tz: number; buildings: Building[]; areas: Area[]; props: Prop[]; wires: Float32Array; walls: Float32Array; signs: Sign[] };
export type Rail = { railway: string; name: string; layer: number; bridge: number; tracks: number; pts: number[] };
export type Manifest = { tileSize: number; bounds: { minX: number; maxX: number; minZ: number; maxZ: number }; terrain: { file: string; x0: number; z0: number; step: number; w: number; h: number; min: number; max: number }; tiles: { x: number; z: number; file: string }[]; decks: { pts: number[]; half: number }[]; attribution: string[] };

/** What the raster says about half a metre of ground. */
export const LOT = 0, ROAD = 1, WALK = 2, ISLAND = 3, GREEN = 4, WATER = 5, RAIL = 6, SEA = 7, /** A lot that is let as a car park. */ PARK = 8;
/** How high the sea stands: between the tides. */
export const TIDE = 0.35;
export type Raster = { rows?: Uint32Array; ends?: Uint16Array | Uint32Array; x0: number; z0: number; w: number; h: number; ground: Uint8Array; /** Number of the building that stands there, 0 for none. */ building: Uint32Array; /** Its top, in decimetres. */ top: Uint16Array; /** Metres to a place. */ step: number; /** The ground of each area as `grade.ts` leaves it, and the level of its waters. */ lands?: { heights: Float32Array; water: Float32Array; steps: Float32Array }[] };
export const STEP = 0.5;
/** What the threads need of the whole city, so that each only reads the tiles it works on. */
export type Shared = { /** What the first buildings look out on, four numbers each, as the bake of the cells sees it. */ views?: Float32Array; raster: Raster; /** The number of the first building of each tile. */ firsts: Record<string, number>; /** Posts of traffic lights that the map leaves out. */ posts: Prop[]; /** See `open.ts`. */ parks?: Park[] };

/** How far up a building goes: the highest of its roofs that is more than a lift's. The register's height is often that of the
 *  lower part only, 21 m for a tower of 212, or of what stood there before. It holds where the two agree. */
export function storeyed(q: Building): number {
  const roofs = q.surfaces.filter(s => s.roof).map(({ rings: [r] }) => { let area = 0, low = Infinity, high = -Infinity; for (let i = 0; i < r.length; i += 3) { const j = (i + 3) % r.length; area += (r[i] * r[j + 2] - r[j] * r[i + 2]) / 2; low = Math.min(low, r[i + 1]); high = Math.max(high, r[i + 1]); } return { area: Math.abs(area), low: low - q.base, high: high - q.base }; }), all = roofs.reduce((n, r) => n + r.area, 0);
  let sum = 0; for (const r of roofs.sort((a, b) => b.low - a.low)) if ((sum += r.area) > all * 0.05) return r.low > q.height + 4 ? r.low : r.high > 2 && r.high < q.height - 4 ? r.high : q.height;
  return q.height;
}

/** How high the building goes over a place in it, above the sea: the highest of its roofs there. A tower's podium is lower than the tower. */
export function roofAt(q: Building, x: number, z: number): number {
  let y = -Infinity; for (const { roof, rings } of q.surfaces) if (roof) {
    const r = rings[0]; let c = false, top = 0; for (let i = 0, j = r.length - 3; i < r.length; j = i, i += 3) { top += r[i + 1]; if (r[i + 2] > z !== r[j + 2] > z && x < (r[j] - r[i]) * (z - r[i + 2]) / (r[j + 2] - r[i + 2]) + r[i]) c = !c; } if (c) y = Math.max(y, top / (r.length / 3));
  }
  return y === -Infinity ? q.surfaces.some(s => s.roof) ? q.base : q.base + q.height : y;
}

export class City {
  /** The directory of its tiles. The first of them, where it was compiled in several areas (`a+b+c`). */
  readonly dir: string;
  readonly dirs: string[];
  readonly manifest: Manifest;
  private readonly lands: { t: Manifest["terrain"]; heights: Float32Array; water?: Float32Array; steps?: Float32Array }[] = [];
  private readonly tiles = new Map<string, Tile | null>();
  private readonly occupants=new Map<number,Register["tiles"]>();
  private tenantTile(k:number,dir:string,key:string,q:Tile) {
    if(!q.signs.length)return;
    let tiles=this.occupants.get(k);
    if(!tiles){
      const file=join(dir,"tenants.json");
      const reg:Register|undefined=existsSync(file)?JSON.parse(readFileSync(file,"utf8")):undefined;
      tiles=reg?.version===1?reg.tiles:{};
      this.occupants.set(k,tiles);
    }
    applyRegister(q.signs,tiles[key]);
  }
  private readonly shared?: Shared; /** The tiles of each area, and how many buildings of a tile are of which. */ private readonly own: { x: number; z: number }[][]; private readonly counts = new Map<string, number[]>();
  raster!: Raster; /** The sea in each tile, by its key. */ private readonly sea = new Map<string, Ring[][]>();

  constructor(dir: string, shared?: Shared) {
    this.dirs = dir.split("+"); this.dir = this.dirs[0]; this.shared = shared; if (shared) this.raster = shared.raster;
    const all = this.dirs.map(d => JSON.parse(readFileSync(join(d, "manifest.json"), "utf8")) as Manifest), seen = new Set<string>(), B = all.map(m => m.bounds); this.own = all.map(m => [...m.tiles]);
    for (const c of this.read("coast.json") as { tiles: Record<string, number[][][]> }[]) for (const [k, l] of Object.entries(c.tiles)) if (!this.sea.has(k)) this.sea.set(k, l.map(p => p.map(r => Float32Array.from(r))));
    this.manifest = all.length === 1 ? all[0] : { ...all[0], tiles: all.flatMap(m => m.tiles).filter(t => !seen.has(`${t.x}_${t.z}`) && seen.add(`${t.x}_${t.z}`)), decks: all.flatMap(m => m.decks), bounds: { minX: Math.min(...B.map(b => b.minX)), maxX: Math.max(...B.map(b => b.maxX)), minZ: Math.min(...B.map(b => b.minZ)), maxZ: Math.max(...B.map(b => b.maxZ)) } };
    // Tiles that are nothing but sea have no file; those count that are next to one that has.
    { const have = new Set(this.manifest.tiles.map(t => `${t.x}_${t.z}`)), more: Manifest["tiles"] = []; for (const k of this.sea.keys()) { if (have.has(k)) continue; const [x, z] = k.split("_").map(Number); let near = false; for (let j = -4; j <= 4 && !near; j++) for (let i = -4; i <= 4 && !near; i++) near = have.has(`${x + i}_${z + j}`); if (near) more.push({ x, z, file: "" }); } this.manifest = { ...this.manifest, tiles: [...this.manifest.tiles, ...more] }; }
    if (shared?.raster.lands) { all.forEach((m, k) => this.lands.push({ t: m.terrain, ...shared.raster.lands![k] })); return; }
    all.forEach((m, k) => {
      const t = m.terrain, raw = readFileSync(join(this.dirs[k], t.file)), n = t.w * t.h; let heights: Float32Array;
      if (raw.length === n * 4) heights = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + n * 4));
      else { const u = new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + n * 2)); heights = new Float32Array(n); for (let i = 0; i < n; i++) heights[i] = t.min + u[i] / 65535 * (t.max - t.min); }
      this.lands.push({ t, heights });
    });
    this.level();
  }
  /** The survey's ground runs up over the banks that carry railways, and with it the streets that pass below. Near tracks that lie
   *  well over the streets round them the ground is that of the streets, from one side to the other: what holds the tracks are walls. */
  private paths?: Promenades;
  get promenades() { return this.paths ??= new Promenades(pedestrianPaths(this.read("walks.json"))); }

  private level() {
    const lines = this.read("rails.json").flat() as Rail[], NEAR = 14;
    for (const { t, heights } of this.lands) {
      const { w, h, step, x0, z0 } = t, up = new Float32Array(w * h).fill(-Infinity), list: number[] = [], n = Math.ceil(NEAR / step);
      for (const l of lines) for (let k = 3; k < l.pts.length; k += 3) {
        const [ax, ay, az, bx, by, bz] = l.pts.slice(k - 3, k + 3); if (Math.max(ax, bx) < x0 - NEAR || Math.min(ax, bx) > x0 + w * step + NEAR || Math.max(az, bz) < z0 - NEAR || Math.min(az, bz) > z0 + h * step + NEAR) continue;
        const m = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2.5)); for (let s = 0; s <= m; s++) {
          const x = (ax + (bx - ax) * s / m - x0) / step, z = (az + (bz - az) * s / m - z0) / step, y = ay + (by - ay) * s / m;
          for (let j = Math.max(1, Math.floor(z) - n); j <= Math.min(h - 2, Math.ceil(z) + n); j++) for (let i = Math.max(1, Math.floor(x) - n); i <= Math.min(w - 2, Math.ceil(x) + n); i++) if (Math.hypot(i - x, j - z) * step < NEAR) { const o = j * w + i; if (up[o] === -Infinity) list.push(o); up[o] = Math.max(up[o], y); }
        }
      }
      if (!list.length) continue; const flat = heights.slice(), is = (o: number) => up[o] !== -Infinity;
      // A first guess from the sides, row by row; then what a sheet stretched between them would do.
      list.sort((a, b) => a - b); for (const o of list) { let a = o, b = o; while (is(a) && a % w) a--; while (is(b) && b % w < w - 1) b++; flat[o] = heights[a] + (heights[b] - heights[a]) * (o - a) / Math.max(1, b - a); }
      const settle = (cells: number[], times: number) => { const back = cells.toReversed(); for (let k = 0; k < times; k++) for (const o of k % 2 ? cells : back) flat[o] += 1.75 * ((flat[o - 1] + flat[o + 1] + flat[o - w] + flat[o + w]) / 4 - flat[o]); };
      settle(list, 160);
      // Where a street dips to pass below, it is lower than that: there the survey is right.
      const dips = new Set(list.filter(o => heights[o] < flat[o] - 0.05)); for (const o of dips) flat[o] = heights[o]; settle(list.filter(o => !dips.has(o)), 120);
      for (const o of list) { const f = Math.min(1, Math.max(0, (up[o] - flat[o] - 1.6) / 1.8)); heights[o] += (flat[o] - heights[o]) * f; }
    }
  }
  /** A file that lies beside the tiles, of every area that has it. */
  read(name: string): any[] { return this.dirs.flatMap(d => { const f = join(d, name); return existsSync(f) ? [JSON.parse(readFileSync(f, "utf8"))] : []; }); }

  get terrains() { return this.lands.map(l => ({ ...l.t, heights: l.heights })); }

  /** The first area's terrain, as the streets are laid on it. */
  get heights(): Float32Array { return this.lands[0].heights; }

  private land(x: number, z: number) { return this.lands.length > 1 ? this.lands.find(({ t }) => x >= t.x0 && z >= t.z0 && x <= t.x0 + (t.w - 1) * t.step && z <= t.z0 + (t.h - 1) * t.step) ?? this.nearest(x, z) : this.lands[0]; }
  /** How high the water stands, in or beside it: the ground there is that of the banks. */
  water(x: number, z: number): number {
    const { t, water: d } = this.land(x, z), fx = Math.min(Math.max((x - t.x0) / t.step, 0), t.w - 1.001), fz = Math.min(Math.max((z - t.z0) / t.step, 0), t.h - 1.001), i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j; let s = 0, m = 0;
    if (d) for (const [o, g] of [[j * t.w + i, (1 - a) * (1 - b)], [j * t.w + i + 1, a * (1 - b)], [(j + 1) * t.w + i, (1 - a) * b], [(j + 1) * t.w + i + 1, a * b]]) if (!Number.isNaN(d[o])) { s += d[o] * (g + 1e-6); m += g + 1e-6; }
    return m ? s / m : this.ground(x, z) - 0.6;
  }
  ground(x: number, z: number): number {
    const l = this.land(x, z), { t, steps: q } = l, fx = Math.min(Math.max((x - t.x0) / t.step, 0), t.w - 1.001), fz = Math.min(Math.max((z - t.z0) / t.step, 0), t.h - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, d = l.heights, o = j * t.w + i, y = (d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + t.w] * (1 - a) + d[o + t.w + 1] * a) * b;
    if (!q) return y; let m = 0, lo = 0, hi = 0;
    for (const [k, g] of [[o, (1 - a) * (1 - b)], [o + 1, a * (1 - b)], [o + t.w, (1 - a) * b], [o + t.w + 1, a * b]]) { const v = q[k * 2]; if (v === v) { m += g; lo += v * g; hi += q[k * 2 + 1] * g; } } if (m < 1e-6) return y;
    // A step: flat below, flat above, and between them a face that leans back a little.
    return stepHeight(y, t.step, m, lo, hi);
  }
  /** Whether the ground of a square of the survey, given by a place in it, has a step in it. */
  stepped(x: number, z: number): boolean {
    const { t, steps: q } = this.land(x, z); if (!q) return false; const i = Math.min(Math.max(Math.floor((x - t.x0) / t.step), 0), t.w - 2), j = Math.min(Math.max(Math.floor((z - t.z0) / t.step), 0), t.h - 2), o = j * t.w + i; return [o, o + 1, o + t.w, o + t.w + 1].some(k => q[k * 2] === q[k * 2]);
  }

  private nearest(x: number, z: number) { let best = this.lands[0], d = Infinity; for (const l of this.lands) { const { t } = l, e = Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - (t.w - 1) * t.step), Math.max(t.z0 - z, 0, z - t.z0 - (t.h - 1) * t.step)); if (e < d) { d = e; best = l; } } return best; }

  tile(tx: number, tz: number): Tile | null {
    const key = `${tx}_${tz}`;
    let t = this.tiles.get(key);
    if (t !== undefined) { if (this.shared) { this.tiles.delete(key); this.tiles.set(key, t); } return t; }
    const counts = this.dirs.map(() => 0); this.counts.set(key, counts);
    for (const [k, dir] of this.dirs.entries()) {
      const file = join(dir, `t_${key}.bin`); if (!existsSync(file)) continue;
      const b = readFileSync(file), q = decodeTile(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) as unknown as Tile; counts[k] = q.buildings.length;
      this.tenantTile(k,dir,key,q);
      if (!t) t = q; else { t.buildings.push(...q.buildings); t.areas.push(...q.areas); t.props.push(...q.props); t.signs.push(...q.signs); t.wires = Float32Array.from([...t.wires, ...q.wires]); t.walls = Float32Array.from([...t.walls, ...q.walls]); }
    }
    const sea = this.sea.get(key); if (!t && sea) t = { tx, tz, buildings: [], areas: [], props: [], wires: new Float32Array(0), walls: new Float32Array(0), signs: [] };
    if (!t) { this.tiles.set(key, null); return null; } if (sea) t.areas.push({ kind: 7, code: 1, polygons: sea });
    // Use the same mounting height for the board, wall cutouts and tenant.
    if (this.shared) t.signs = t.signs.map(s => seatFascia(s, (x, z) => this.ground(x, z)));
    // Scraps of paving that the roads cut off: what they lie on is the houses' own ground, and paved as such.
    for (const a of t.areas) if (a.kind === 11) a.polygons = a.polygons.filter(p => surface(p[0]) > 25);
    t.buildings.forEach((q, i) => {
      let x = 0, z = 0, n = 0;
      for (const p of q.polygons) for (let k = 0; k < p[0].length; k += 2) { x += p[0][k]; z += p[0][k + 1]; n++; }
      q.x = x / n; q.z = z / n;
      // Unique over the city and small enough for the raster.
      let k = 0, j = i; while (j >= counts[k]) j -= counts[k++]; q.id = this.shared ? this.shared.firsts[`${key}@${k}`] + j : 0; q.height = storeyed(q);
    });
    this.tiles.set(key, t); if (this.shared && this.tiles.size > 60) this.tiles.delete(this.tiles.keys().next().value!);
    return t;
  }
  /** Every tile that a rectangle touches, with a margin. */
  around(x0: number, z0: number, x1: number, z1: number, margin = 0): Tile[] {
    const out: Tile[] = [], s = this.manifest.tileSize;
    for (let j = Math.floor((z0 - margin) / s); j <= Math.floor((z1 + margin) / s); j++) for (let i = Math.floor((x0 - margin) / s); i <= Math.floor((x1 + margin) / s); i++) { const t = this.tile(i, j); if (t) out.push(t); }
    return out;
  }

  /** Numbers the buildings, one area after the other: those of the first have the same numbers with others beside it or without,
   *  and look the same, as their numbers say how. Threads get the numbers with `Shared`. */
  number() {
    let id = 1; const firsts: Record<string, number> = {};
    this.own.forEach((tiles, k) => { for (const { x, z } of tiles) { const key = `${x}_${z}`, t = this.tile(x, z)!, counts = this.counts.get(key)!; let from = 0; for (let q = 0; q < k; q++) from += counts[q]; firsts[`${key}@${k}`] = id; for (let i = 0; i < counts[k]; i++) t.buildings[from + i].id = id++; } });
    return firsts;
  }
  /** See `Shared`. */
  get views() { return this.shared?.views; }
  /** Posts of traffic lights that the map leaves out, as a thread was told of them. */
  get posts() { return this.shared?.posts; }
  get parks() { return this.shared?.parks; }

  /** Fills the raster. Once; the threads share its memory. */
  rasterize(step = STEP): Raster {
    const { bounds: b } = this.manifest, STEP = step, x0 = Math.floor(b.minX) - 8, z0 = Math.floor(b.minZ) - 8, w = Math.ceil((b.maxX - x0 + 8) / STEP), h = Math.ceil((b.maxZ - z0 + 8) / STEP);
    const r: Raster = this.raster = { x0, z0, w, h, step, ground: new Uint8Array(new SharedArrayBuffer(w * h)), building: new Uint32Array(new SharedArrayBuffer(w * h * 4)), top: new Uint16Array(new SharedArrayBuffer(w * h * 2)) };
    const kinds: Record<number, number> = { 0: ROAD, 1: ROAD, 2: WALK, 3: ISLAND, 5: GREEN, 6: GREEN, 7: WATER, 8: GREEN, 11: WALK, 16: WALK };
    const all = this.manifest.tiles.map(t => this.tile(t.x, t.z)!);
    for (const pass of [[7, 5, 6, 8], [0, 1], [11, 16], [3], [2]]) for (const t of all) for (const a of t.areas) if (pass.includes(a.kind)) for (const p of a.polygons) fill(r, p, i => { r.ground[i] = a.kind === 7 && a.code === 1 ? SEA : kinds[a.kind]; });
    for (const t of all) for (const q of t.buildings) { const top = Math.round(Math.max(0, (q.base + q.height)) * 10); for (const p of q.polygons) fill(r, p, i => { if (r.top[i] < top) { r.building[i] = q.id; r.top[i] = top; } }); }
    // The strip that trains need.
    for (const l of this.read("rails.json").flat() as Rail[]) for (let k = 3; k < l.pts.length; k += 3) {
      const [ax, , az, bx, , bz] = l.pts.slice(k - 3, k + 3), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
      for (let s = 0; s < n; s++) { const cx = ax + (bx - ax) * s / n, cz = az + (bz - az) * s / n; for (let v = -3; v <= 3; v += STEP) for (let u = -3; u <= 3; u += STEP) { if (u * u + v * v > 9) continue; const i = this.index(cx + u, cz + v); if (i >= 0 && r.ground[i] === LOT) r.ground[i] = RAIL; } }
    }
    const ways = [...(this.read("roads.json") as { edges: { flyover: number; tunnel: number; pts: number[] }[] }[]).flatMap(n => n.edges).filter(e => !e.flyover && !e.tunnel).map(e => ({ pts: e.pts, size: 3 as const })), ...(this.read("walks.json") as { ways: { pts: number[] }[] }[]).flatMap(n => n.ways).map(e => ({ pts: e.pts, size: 2 as const }))];
    const own = (v: Float32Array) => { const o = new Float32Array(new SharedArrayBuffer(v.byteLength)); o.set(v); return o; };
    r.lands = this.lands.map(l => { const { water, steps } = grade(l, r, ways); l.heights = own(l.heights); l.water = own(water); l.steps = own(steps); return { heights: l.heights, water: l.water, steps: l.steps }; });
    return r;
  }
  private index(x: number, z: number) { return sample(this.raster, x, z); }
  kindAt(x: number, z: number) { if (inSplay(x, z)) return ROAD; const i = this.index(x, z); return i < 0 ? LOT : this.raster.ground[i]; }
  /** Whether a point is on a carriageway, to the centimetre: the raster is half a metre wide. */
  onRoad(x: number, z: number) {
    if (inSplay(x, z)) return true;
    let road = false;
    for (const t of this.around(x, z, x, z, 1)) {
      let boxes = this.boxes.get(t);
      if (!boxes) {
        boxes = new Map(); this.boxes.set(t, boxes);
        for (const a of t.areas) if ([0, 1, 2, 3, 11, 16].includes(a.kind)) for (const p of a.polygons) {
          const o = [Infinity, Infinity, -Infinity, -Infinity];
          for (let k = 0; k < p[0].length; k += 2) {
            o[0] = Math.min(o[0], p[0][k]); o[1] = Math.min(o[1], p[0][k+1]);
            o[2] = Math.max(o[2], p[0][k]); o[3] = Math.max(o[3], p[0][k+1]);
          }
          // Only the one-metre overlap of the adjacent tiles is queried.
          const n = this.manifest.tileSize, box = { o, p, road: a.kind <= 1 };
          const x0 = Math.floor(Math.max(o[0], t.tx * n - 1) / 16), x1 = Math.floor(Math.min(o[2], (t.tx + 1) * n + 1) / 16);
          const z0 = Math.floor(Math.max(o[1], t.tz * n - 1) / 16), z1 = Math.floor(Math.min(o[3], (t.tz + 1) * n + 1) / 16);
          for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
            const key = i * 65536 + j, list = boxes.get(key);
            if (list) list.push(box); else boxes.set(key, [box]);
          }
        }
      }
      const local = boxes.get(Math.floor(x / 16) * 65536 + Math.floor(z / 16));
      if (!local) continue;
      for (const { o, p, road: r } of local) if (x >= o[0] && x <= o[2] && z >= o[1] && z <= o[3] && !(r && road)) {
        let is = false; for (const ring of p) for (let k = 0, n = ring.length; k < n; k += 2) { const l = (k + 2) % n, a = ring[k + 1], b = ring[l + 1]; if (a <= z !== b <= z && ring[k] + (z - a) / (b - a) * (ring[l] - ring[k]) > x) is = !is; }
        if (is) { if (!r) return false; road = true; }
      }
    }
    return road;
  }
  private readonly boxes = new WeakMap<Tile, Map<number, { o: number[]; p: Ring[]; road: boolean }[]>>();
  buildingAt(x: number, z: number) { const i = this.index(x, z); return i < 0 ? 0 : this.raster.building[i]; }
  /** Height above the sea of whatever building is there, 0 if none. */
  topAt(x: number, z: number) { const i = this.index(x, z); return i < 0 ? 0 : this.raster.top[i] / 10; }
}

const surface = (r: Ring) => { let s = 0; for (let i = 0; i < r.length; i += 2) { const k = (i + 2) % r.length; s += r[i] * r[k + 1] - r[k] * r[i + 1]; } return Math.abs(s / 2); };
function fill(r: Raster, rings: Ring[], set: (i: number) => void) {
  const STEP = r.step; let lo = Infinity, hi = -Infinity;
  for (let k = 1; k < rings[0].length; k += 2) { lo = Math.min(lo, rings[0][k]); hi = Math.max(hi, rings[0][k]); }
  const xs: number[] = [];
  for (let j = Math.max(0, Math.floor((lo - r.z0) / STEP)); j <= Math.min(r.h - 1, Math.ceil((hi - r.z0) / STEP)); j++) {
    const z = r.z0 + (j + 0.5) * STEP;
    xs.length = 0;
    for (const ring of rings) for (let k = 0, n = ring.length; k < n; k += 2) { const l = (k + 2) % n, a = ring[k + 1], b = ring[l + 1]; if (a <= z !== b <= z) xs.push(ring[k] + (z - a) / (b - a) * (ring[l] - ring[k])); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - r.x0) / STEP - 0.5)); i <= Math.min(r.w - 1, Math.floor((xs[k + 1] - r.x0) / STEP - 0.5)); i++) set(j * r.w + i);
  }
}

/** Numbers that depend only on what they are for. */
export class Dice {
  private s: number;
  constructor(...seed: number[]) { let h = 0x9e3779b9; for (const v of seed) { h = Math.imul(h ^ Math.round(v * 16), 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); } this.s = h ^ h >>> 16; }
  next(): number { let t = this.s += 0x6d2b79f5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(n: number) { return Math.floor(this.next() * n); }
  chance(p: number) { return this.next() < p; }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.next() * list.length)]; }
  /** From [weight, value] pairs. */
  weigh<T>(list: readonly (readonly [number, T])[]): T { let t = this.next() * list.reduce((s, l) => s + l[0], 0); for (const [w, v] of list) if ((t -= w) <= 0) return v; return list[list.length - 1][1]; }
}
