// The stream can replace an entire city block while a camera is in front of
// the same high-rise. Give the curtain wall its own, stable set of wall axes.
// Only use surveyed vertical surfaces. Keep the original openings, terraces,
// low-level shops, street signs, and the underlying ray/collision shells.
import { readFileSync } from "node:fs";
import { towerFinish } from "../../src/tower-details.ts";
import clipping, { type Polygon } from "polygon-clipping";
import { City, type Building } from "../city/data.ts";
import { cladding, type Cladding } from "./cladding.ts";
import { lamps, type Beacon } from "./beacons.ts";
import { measuredRoofEquipment } from "../city/building.ts";
import { surveyed } from "../city/mass.ts";

export type Face = { x: number; z: number; nx: number; nz: number; width: number; panels: Polygon[] };
export type Tower = {
  x: number; z: number; base: number; top: number; floor: number; first: number;
  family: number; seed: number; name: string; faces: Face[];
  cladding?: Cladding;
  beacons?: Beacon[];
  plant?: ReturnType<typeof measuredRoofEquipment>;
};
type Landmark = {
  name: string; centre: [number, number]; family: number;
  /** Metres per course, its vertical datum, and the lower edge of the new work. */
  floor: number; first: number; limit: number;
};
export type District = { centre: [number, number]; radius: number; materials?: "survey" | "curtain"; landmarks?: Landmark[] };
export const station: District = JSON.parse(readFileSync(new URL("./shibuya.json", import.meta.url), "utf8"));

function check(district: District) {
  const point = (p: number[]) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
  if (!district || !point(district.centre) || !Number.isFinite(district.radius) || district.radius <= 0)
    throw new Error("Expected a finite tower centre and a positive radius");
  if (district.materials !== undefined && !["survey", "curtain"].includes(district.materials))
    throw new Error("Unknown tower material policy");
  if (district.landmarks !== undefined && !Array.isArray(district.landmarks)) throw new Error("Expected tower schedules");
  const seen = new Set<string>();
  for (const a of district.landmarks ?? []) {
    if (!a || typeof a.name !== "string" || !a.name || seen.has(a.name) || !point(a.centre) || !Number.isInteger(a.family) ||
        a.family < 0 || a.family > 8 || ![a.floor, a.first, a.limit].every(Number.isFinite) || a.floor < 1 || a.floor > 30)
      throw new Error("Invalid tower schedule " + a?.name);
    seen.add(a.name);
  }
}
const snap = (x: number) => Math.round(x * 1000) / 1000;
const precision = (x: number) => Math.round(x * 1e7) / 1e7;
const ring = (w: number, lo: number, hi: number): Polygon => [[[0, lo], [w, lo], [w, hi], [0, hi], [0, lo]]];

function design(q: Building, district: District): Tower | undefined {
  const top = q.base + q.height;
  if (q.height < 42 || !q.surfaces.length || Math.hypot(q.x - district.centre[0], q.z - district.centre[1]) > district.radius) return;
  const seed = (Math.imul(Math.round(q.x), 457) ^ Math.imul(Math.round(q.z), 379)) & 255;
  const entry = district.landmarks?.find(({ centre: [x, z] }) => Math.hypot(x - q.x, z - q.z) < 8);
  if (!entry && q.height < 70) return;
  const skin = !entry && district.materials !== "curtain" ? cladding(q, seed) : undefined;
  const family = entry?.family ?? skin?.family ?? (q.usage === 412 ? 7 : [8, 5, 1, 6, 2][seed % 5]);
  const module = family === 7 ? 3.68 : 4.28;
  const measured = q.height / q.storeys;
  const floor = entry?.floor ?? snap(skin && measured >= 3.1 && measured <= 4.8
    ? measured : q.height / Math.round(q.height / module));
  const first = entry?.first ?? snap(q.base + floor * 4), limit = Math.max(snap(q.base + 12), entry?.limit ?? first);
  const name = entry?.name ?? "High-" + Math.round(q.x) + "-" + Math.round(q.z);
  const faces: Face[] = [];
  // Some walls are a fan of triangles, some are L-shaped. Unite *coplanar*
  // cuts before laying out the bays so no light can leak at a diagonal seam.
  const walls: (Face & { outlines: Polygon[] })[] = [];
  for (const f of surveyed(q)) {
    if (f.y1 < limit + .25 || f.w < .25) continue;
    const { nx, nz, x, z } = f;
    let g = walls.find(a => a.nx * nx + a.nz * nz > .9999994 &&
      Math.abs((x - a.x) * a.nx + (z - a.z) * a.nz) < .045 &&
      (x-a.x) * a.nz - (z-a.z)*a.nx < a.width + 1 && (x-a.x)*a.nz - (z-a.z)*a.nx + f.w > -1);
    if (!g) { g = { nx, nz, x, z, width: f.w, panels: [], outlines: [] }; walls.push(g); }
    const u = (x - g.x) * g.nz - (z - g.z) * g.nx;
    g.width = Math.max(g.width, u + f.w);
    const outline = f.outline ?? ring(f.w, f.y0, f.y1)[0];
    g.outlines.push([outline.map(([s,y]) => [snap(u + s), snap(y)])]);
  }
  for (const g of walls) {
    const merged = clipping.intersection(clipping.union(g.outlines[0], ...g.outlines.slice(1)),
      [[[-450,limit],[450,limit],[450,top+1],[-450,top+1],[-450,limit]]]);
    if (!merged.length) continue;
    const U = merged.flat(2).map(p=>p[0]), left = Math.min(...U), width = snap(Math.max(...U) - left);
    if (width < .9) continue;
    const panels: Polygon[] = merged.map(p => p.map(r => r.slice(0,-1).map(([a,b])=>[snap(a-left),snap(b)])));
    const height = Math.max(...merged.flat(2).map(v=>v[1])) - Math.min(...merged.flat(2).map(v=>v[1]));
    if (height < 1.9 || width * height < 7) continue;
    faces.push({ x:snap(g.x + g.nz * left), z:snap(g.z - g.nx * left), nx:precision(g.nx), nz:precision(g.nz), width, panels });
  }
  if (faces.length) return { x:snap(q.x), z:snap(q.z), base:snap(q.base), top:snap(top), floor, first, family, seed, name, faces, ...(skin ? { cladding: skin } : {}) };
}
/** Overlapping districts can share buildings. Keep just one record per
 * survey object, and prefer explicit finishes over the fallback family. */
export function survey(dir: string, scope: District | District[] = station): Tower[] {
  const districts = Array.isArray(scope) ? scope : [scope];
  if (!districts.length) throw new Error("Expected at least one tower district");
  for (const district of districts) check(district);
  const city = new City(dir);
  if (districts.some(d => d.landmarks?.some(l => towerFinish(l.name).equipment))) {
    city.number(); // the same equipment seeds as the street and distant bakes
  }
  const result = new Map<Building, Tower>();
  const { minX, minZ, maxX, maxZ } = city.manifest.bounds;
  for (const district of districts) {
    const { centre: [x, z], radius: r } = district;
    const nearby = city.around(Math.max(minX, x-r), Math.max(minZ, z-r), Math.min(maxX, x+r), Math.min(maxZ, z+r));
    for (const tile of nearby) for (const q of tile.buildings) {
      const old = result.get(q);
      if (old && (!district.landmarks?.length || !old.name.startsWith("High-"))) continue;
      const t = design(q, district);
      if (!t) continue;
      if (towerFinish(t.name).equipment) t.plant = measuredRoofEquipment(city, q);
      t.beacons = lamps(q, t);
      result.set(q, t);
    }
  }
  return [...result.values()].sort((a,b) => b.top-a.top);
}
