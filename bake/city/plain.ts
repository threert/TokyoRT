// The ground of a block as the outlines of the map have it: roads with their lines and crossings, kerbs, pavements, lots and
// green. The cells have all of that stone by stone (ground.ts); this is what is left of it from across a street.
import { layer, MARKING } from "../layers.ts";
import { Builder, look, type Look, type V3 } from "./build.ts";
import { GREEN, LOT, RAIL, ROAD, TIDE, type City } from "./data.ts";
import { clip, cut, snap, turns, type Grid, type Multi, type Pt } from "./cut.ts";
import { lines } from "./lanes.ts";
import { painted } from "./street.ts";

const KERB = 0.15, YARD = 0.1, ROAD_LOOK = look(0x515152, layer.asphalt, 0.95), WALKS = [look(0xa19c92, layer.paverSlab, 0.95), look(0x98928a, layer.paverBlock, 0.95), look(0x8b8c8b, layer.paverBlock, 0.95), look(0xaaa59c, layer.stonePave, 0.9), look(0x958b82, layer.paverBlock, 0.95)], KERBSTONE = look(0x96928a, layer.concrete, 0.9);
const LOTS = look(0x7e7a72, layer.concreteWorn, 0.95), GRASS = look(0x55613a, layer.soil, 1), COURT = look(0x9a8867, layer.soil, 1), BED = look(0x5a5048, 61, 0.95), WATERS = look(0x23322f, 60, 0.05), QUAY = look(0x8f8b81, layer.concreteWorn, 0.95), WHITE = { ...look(0xdedcd4, MARKING, 0.6), cavity: 70 }, YELLOW = { ...look(0xb98c40, MARKING, 0.6), cavity: 90 };
const rings = (p: Float32Array[]): Pt[][] => p.map(r => { const o: Pt[] = []; for (let i = 0; i < r.length; i += 2) { const q: Pt = [snap(r[i]), snap(r[i + 1])], l = o[o.length - 1]; if (!l || l[0] !== q[0] || l[1] !== q[1]) o.push(q); } return o; }).filter(r => r.length > 2);
const union = (l: Multi): Multi => l.length ? clip("union", [l[0]], ...l.slice(1).map(p => [p])) : [], minus = (a: Multi, ...b: Multi[]): Multi => clip("difference", a, ...b);

/** `pave`: which stones the pavements of a place have. */
export function plain(b: Builder, city: City, size: number, pave: (x: number, z: number) => Look = (x, z) => WALKS[Math.abs(Math.floor(x / 256) * 7 + Math.floor(z / 256) * 3) % WALKS.length]) {
  const x0 = b.ox, z0 = b.oz, x1 = x0 + size, z1 = z0 + size, box: Pt[][] = [[[x0, z0], [x1, z0], [x1, z1], [x0, z1]]], take: Record<string, Multi> = {}, add = (k: string, p: Pt[][]) => (take[k] ??= []).push(p);
  const near = (r: ArrayLike<number>) => { let lx = Infinity, lz = Infinity, hx = -Infinity, hz = -Infinity; for (let i = 0; i < r.length; i += 2) { lx = Math.min(lx, r[i]); hx = Math.max(hx, r[i]); lz = Math.min(lz, r[i + 1]); hz = Math.max(hz, r[i + 1]); } return lx < x1 && hx > x0 && lz < z1 && hz > z0; };
  for (const t of city.around(x0, z0, x1, z1, 20)) for (const { kind, code, polygons } of t.areas) for (const p of polygons) {
    const k = kind <= 1 ? "road" : kind === 2 || kind === 3 ? "walk" : kind === 5 || kind === 6 ? "green" : kind === 7 ? code === 1 ? "sea" : "water" : kind === 8 ? "court" : kind === 9 ? "white" : kind === 10 ? "yellow" : kind === 11 || kind === 16 ? "plaza" : undefined;
    if (!k || !near(p[0]) || (kind === 9 && p.length === 1 && p[0].length === 8)) continue; const r = rings(p); if (r.length) add(k, r);
  }
  const round = (q: Pt[][]) => q.map(r => r.map(([x, z]): Pt => [snap(x), snap(z)]));
  for (const q of lines(city, x0, z0, x1, z1)) if (near(q.flat())) add("white", round([q]));
  for (const t of city.around(x0, z0, x1, z1, 4)) for (const p of t.props) if (p.kind === 5 && p.x > x0 - 4 && p.x < x1 + 4 && p.z > z0 - 4 && p.z < z1 + 4) { const { white, yellow } = painted(p); for (const q of white) if (near(q[0].flat())) add("white", round(q)); for (const q of yellow) if (near(q[0].flat())) add("yellow", round(q)); }
  const get = (k: string): Multi => take[k] ? clip("intersection", union(take[k]), [box]) : [];
  const walk = get("walk"), way = minus(get("road"), walk), white = get("white"), yellow = minus(get("yellow"), white), road = minus(way, white, yellow), plaza = minus(get("plaza"), walk, way), water = minus(get("water"), walk, way), green = minus(get("green"), walk, way, plaza, water), court = minus(get("court"), walk, way, plaza, water, green), sea = minus(get("sea"), walk, way, plaza, green, court, water), lot = minus([box], walk, way, plaza, water, green, court, sea);
  const land = city.manifest.terrain, grid: Grid = [land.step * 2, land.x0, land.z0], height = (x: number, z: number) => city.ground(x, z);
  const lay = (area: Multi, up: number | ((x: number, z: number) => number), m: Look | ((x: number, z: number) => Look), g = grid) => {
    const ids = new Map<string, number>(), y = typeof up === "number" ? (x: number, z: number) => height(x, z) + up : up, [G, ox, oz] = g;
    cut(area, g, (p, gx, gz) => {
      const k = typeof m === "function" ? m(ox + (gx + 0.5) * G, oz + (gz + 0.5) * G) : m, v = p.map(([x, z]) => { const key = `${x},${z},${k.layer},${k.tint}`; let id = ids.get(key); if (id === undefined) { const nx = y(x - 1, z) - y(x + 1, z), nz = y(x, z - 1) - y(x, z + 1), l = Math.hypot(nx, 2, nz); ids.set(key, id = b.vertex(x, y(x, z), z, nx / l, 2 / l, nz / l, k)); } return id; });
      const up = turns(p) > 0; for (let j = 1; j + 1 < v.length; j++) if (up) b.tri(v[0], v[j], v[j + 1]); else b.tri(v[0], v[j + 1], v[j]);
    });
  };
  const paving = pave(x0, z0);
  lay(road, 0, ROAD_LOOK); lay(white, 0.004, WHITE); lay(yellow, 0.004, YELLOW); lay(walk, KERB, paving); lay(plaza, YARD, paving); lay(green, YARD, GRASS); lay(court, YARD, COURT);
  // Where trains run there is ballast, and no yard.
  lay(lot, YARD, (x, z) => city.kindAt(x, z) === RAIL ? BED : LOTS); lay(water, (x, z) => city.water(x, z), WATERS); lay(sea, () => TIDE, WATERS);
  /** Along the edge of what stands higher than what is beside it: a face down. */
  const skirt = (area: Multi, top: number, m: Look, deep: (x: number, z: number) => number | undefined) => {
    for (const poly of area) for (const ring of poly) for (let i = 0; i + 1 < ring.length; i++) {
      const p = ring[i], q = ring[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.05) continue; const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; if (mx < x0 + 0.01 || mx > x1 - 0.01 || mz < z0 + 0.01 || mz > z1 - 0.01) continue;
      // Outlines go one way round and holes the other, so that the solid is always on the same side: the left, as x and z are seen.
      const ox = (q[1] - p[1]) / l, oz = -(q[0] - p[0]) / l, d = deep(mx + ox * 0.6, mz + oz * 0.6); if (d === undefined) continue; const n = Math.max(1, Math.round(l / (land.step * 2)));
      for (let k = 0; k < n; k++) { const at = (t: number, y: number, down = false): V3 => { const x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; return [x, down ? Math.min(d, height(x, z)) - 0.05 : height(x, z) + y, z]; }, A = at(k / n, top), B = at((k + 1) / n, top), C = at((k + 1) / n, 0, true), D = at(k / n, 0, true); b.quad(D, C, B, A, m); }
    }
  };
  const drop = (x: number, z: number) => city.kindAt(x, z) === ROAD ? 1e9 : undefined, bank = (x: number, z: number) => { const k = city.kindAt(x, z); return k === 7 ? TIDE - 0.4 : k === 5 ? city.water(x, z) - 0.4 : undefined; };
  skirt(walk, KERB, KERBSTONE, drop); for (const a of [plaza, green, court, lot]) skirt(a, YARD, KERBSTONE, drop); if (water.length || sea.length) { skirt(walk, KERB, QUAY, bank); skirt(way, 0, QUAY, bank); for (const a of [plaza, green, court, lot]) skirt(a, YARD, QUAY, bank); }
  void GREEN; void LOT;
}
