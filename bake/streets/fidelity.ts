// Same-place comparisons. Geometry, disk availability and placement
// candidates are separate observations. None is a realism rating.
import { join } from "node:path";
import { floorFixture, inAisle, type Fixture } from "../city/thresholds.ts";
import { focusAt, inFilm, zoneAt } from "../../src/zones.ts";
import { cellsOf, key, split, type StreetCache } from "./cache.ts";
import { block, type coverage, footprint, pieces } from "./coverage.ts";
import { json } from "./install.ts";
import { blocks } from "./package.ts";

export function band(x: number, z: number) {
  return inFilm(x,z) ? "film" : focusAt(x,z) ? "focusOutsideFilm" : zoneAt(x,z) ? "gridOutsideFocus" : "outsideGrid";
}
export function finestTriangles(steps: number[]) {
  const n = steps.at(-3);
  if (steps.length % 7 || n === undefined || !Number.isSafeInteger(n) || n < 0) throw new Error("Invalid virtual mesh steps");
  return n;
}

type Item = { name: string; x: number; y: number; z: number; turn: number };
/** Centre of a similarly oriented A-board, close to the door axis. An
 *  artist must still check the usable opening and the route around it. */
export function acrossDoor(door: Item, board: Item) {
  const dx = board.x - door.x, dz = board.z - door.z, c = Math.cos(door.turn), s = Math.sin(door.turn);
  const front = dx * s + dz * c, side = dx * c - dz * s;
  return front >= 0.30 && front <= 1.20 && Math.abs(side) <= 0.25 &&
    Math.abs(board.y - door.y) <= 0.30 && Math.cos(door.turn - board.turn) >= 0.996;
}

type Entrance = Item & { width: number };
/** Two nearly parallel door frames can belong to a shop and the lift
 *  behind it. Look for at least 10 cm of shared opening width within
 *  30 cm in depth, and count each affected doorway once. */
export function overlapping(a: Entrance, b: Entrance) {
  if (a === b || Math.abs(a.y-b.y) > 0.35 || Math.cos(a.turn-b.turn) < 0.996) return false;
  const dx = a.x-b.x, dz = a.z-b.z, t = a.turn + Math.atan2(Math.sin(b.turn-a.turn), Math.cos(b.turn-a.turn))/2;
  const s = Math.sin(t), c = Math.cos(t);
  return Math.abs(dx*s+dz*c) <= 0.30 && Math.abs(dx*c-dz*s) <= (a.width+b.width)/2 - 0.10;
}

/** Count the standing origins of portable displays, deliveries, parking
 *  and planting. Mats belong on the axis. An elevated lamp or a hanging
 *  sign does not occupy floor space. These bands do not test mesh overlap. */
export function pavementItem(name: string) {
  return /^(?:prop\.(?:aboard|standsign|nobori|crates|cartons|bags|planter|pot|trolley|pails|cone|bicycle|scooter|rack|bench|vending|recycling)|in\.(?:stand|wagon|cartons|covers)|foot\.(?:pots|bin|bottles|umbrellas)|shop\.case)\d*$/.test(name);
}
export function atDoor(door: Item, item: Item) {
  if (Math.abs(door.y - item.y) > 0.35) return;
  const dx = item.x - door.x, dz = item.z - door.z, c = Math.cos(door.turn), s = Math.sin(door.turn);
  const front = dx*s + dz*c, side = Math.abs(dx*c - dz*s);
  if (front < 0.22 || front > 1.5 || side > 2.5) return;
  return side <= 0.45 ? "path" : "side";
}

type Bounds = { center: number[]; size: number[] };
type Standing = Item & { sx: number; sz: number; bounds: Bounds };

/** Clip the kit's scaled, rotated bounds to a 90 cm strip in front of
 *  the entrance. A stand is placed at the back of the shelves. Its
 *  nearest edge can be half a metre closer than the placement point.
 *  The bounds include the whole kit, even overhanging parts. */
export function approachDepth(door: Item, item: Standing) {
  if (Math.abs(door.y-item.y) > 0.35) return;
  const c = Math.cos(door.turn), s = Math.sin(door.turn), dx = item.x-door.x, dz = item.z-door.z;
  const side = dx*c - dz*s, front = dx*s + dz*c;
  const { center, size } = item.bounds;
  const u = Math.cos(item.turn-door.turn), v = Math.sin(item.turn-door.turn);
  const midX = center[0]*item.sx, midZ = center[2]*item.sz;
  const x = side + midX*u + midZ*v, z = front - midX*v + midZ*u;
  const w = size[0]*Math.abs(item.sx)/2, d = size[2]*Math.abs(item.sz)/2;
  const width = 0.45, tolerance = 0.00001; // Ignore touching edges after float32 placement.
  if (Math.abs(x) >= width + w*Math.abs(u) + d*Math.abs(v) - tolerance) return;
  // The extrema of the clipped rectangle lie at a corner or where an
  // edge crosses the side of the strip.
  const corners = [[-w,-d],[w,-d],[w,d],[-w,d]].map(([a,b]) => [x+a*u+b*v, z-a*v+b*u]);
  let near = Infinity, far = -Infinity;
  const visit = (depth: number) => { near = Math.min(near,depth); far = Math.max(far,depth); };
  for (let i=0; i<4; i++) {
    const [a,b] = corners[i], [e,f] = corners[(i+1)%4];
    if (Math.abs(a) <= width) visit(b);
    for (const side of [-width,width]) {
      if ((e-side)*(a-side) < 0) visit(b + (f-b)*(side-a)/(e-a));
    }
  }
  if (far > tolerance) return Math.max(near,0);
}

// A second, independent screen for the center of a fixture. This test
// uses a measured band and no knowledge of the generator's dimensions.
export function insideDoor(p: Item, q: Fixture) {
  if (Math.abs(p.y-q.y)>0.35) return false;
  const c = Math.cos(p.turn), s = Math.sin(p.turn), dx = q.x-p.x, dz = q.z-p.z;
  const depth = -(dx*s + dz*c);
  return depth >= 0.05 && depth <= 1.05 && Math.abs(dx*c - dz*s) <= 0.45;
}

function results() {
  return {
    indexed: 0, permanent: 0, paired: 0, sampledM: 0, permanent72M: 0, ready72M: 0,
    baseTriangles: 0, nearTriangles: 0, baseRayTriangles: 0, nearRayTriangles: 0, instances: 0,
    stored: 0, doors: 0, overlappingDoors: 0, boards: 0, reviewDoors: 0,
    floorFixtures: 0, insideDoors: 0, aisleDoors: 0,
    pavementItems: 0, pathDoors: 0, sideDoors: 0, pathOrigins: {} as Record<string, number>,
    approachDoors: 0, approachOrigins: {} as Record<string, number>,
  };
}
const ratio = (a: number, b: number) => b ? +(a / b).toFixed(5) : null;
export async function fidelity(cache: StreetCache, city: Pick<ReturnType<typeof coverage>, "segments"> & Partial<Pick<ReturnType<typeof coverage>, "fronts">>, permanent: Set<string>, ready: Set<string>) {
  const rows = { film: results(), focusOutsideFilm: results(), gridOutsideFocus: results(), outsideGrid: results() };
  const rowAt = (x: number, z: number) => rows[band(x, z)];
  pieces(city.segments, (x, z, r, metres) => {
    const g = rowAt(x,z);
    g.sampledM += metres;
    if (footprint(x,z,r,k => permanent.has(k),city.fronts)) { g.permanent72M += metres; g.ready72M += metres; }
    else if (footprint(x,z,r,k => ready.has(k),city.fronts)) g.ready72M += metres;
  });
  const paired = new Map<string, ReturnType<typeof results>>();
  blocks(cache.dir, (id, base) => {
    const [x,z] = split(id), g = rowAt((x+0.5)*block, (z+0.5)*block);
    g.indexed++;
    if (permanent.has(id)) g.permanent++;
    if (!ready.has(id)) return;
    g.paired++;
    g.baseTriangles += finestTriangles(base.mesh.steps);
    g.baseRayTriangles += base.rays.indices / 3;
    paired.set(id, g);
  });
  const { pieces: kit } = json<{ pieces: string[] }>(join(cache.dir,"city/world.json"));
  const { meshes } = json<{ meshes: (Bounds & { name: string })[] }>(join(cache.dir,"city/kit.json"));
  const doors: Entrance[] = [], entries = new Map<string, Entrance[]>(), items = new Map<string, Standing[]>();
  let search = 1;
  const fixtures = new Map<string, Fixture[]>();
  const onPavement = kit.map(pavementItem), furniture = kit.map(floorFixture);
  for (const [id,g] of paired) for (const cell of cellsOf(id)) {
    const d = await cache.header(cell), { x,z,near,side } = d.cell;
    g.nearTriangles += finestTriangles(near.steps);
    g.nearRayTriangles += side.shells.reduce((n,s) => n + s.indices / 3, 0);
    g.instances += side.parts;
    g.stored += d.size;
    if (!side.parts) continue;
    const bytes = await cache.read(cell, side.offset + side.placed, side.parts * 40);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    for (let k = 0; k < view.byteLength; k += 40) {
      const index = view.getUint16(k+32, true), name = kit[index];
      if (!name) throw new Error("Unknown piece in " + cell);
      if (!name.startsWith("door.") && !onPavement[index] && !furniture[index]) continue;
      const p = { name, x: x*64 + view.getFloat32(k,true), y: view.getFloat32(k+4,true),
        z: z*64 + view.getFloat32(k+8,true), turn: view.getFloat32(k+12,true) };
      // A facade can extend into an adjacent cell, even across the film boundary.
      const bin = key(Math.floor(p.x/4),Math.floor(p.z/4));
      if (furniture[index]) {
        let list = fixtures.get(bin);
        if (!list) fixtures.set(bin, list = []);
        list.push({ ...p, piece: name, sx:view.getFloat32(k+16,true), sz:view.getFloat32(k+24,true) });
        rowAt(p.x,p.z).floorFixtures++;
        if (!onPavement[index]) continue;
      }
      if (name.startsWith("door.")) {
        if (meshes[index]?.name !== name) throw new Error("Door kit mismatch in " + cell);
        const door = { ...p, width: meshes[index].size[0]*view.getFloat32(k+16,true) };
        doors.push(door);
        let list = entries.get(bin);
        if (!list) entries.set(bin, list = []);
        list.push(door);
      } else {
        let list = items.get(bin);
        if (!list) items.set(bin, list = []);
        const bounds = meshes[index], sx = view.getFloat32(k+16,true), sz = view.getFloat32(k+24,true);
        if (bounds?.name !== name) throw new Error("Standing kit mismatch in " + cell);
        const reach = Math.hypot((Math.abs(bounds.center[0])+bounds.size[0]/2)*sx, (Math.abs(bounds.center[2])+bounds.size[2]/2)*sz);
        if (!(reach <= 10)) throw new Error("Invalid kit bounds in " + cell);
        search = Math.max(search, Math.ceil((reach+1.10)/4));
        list.push({ ...p, bounds, sx, sz });
        const row = rowAt(p.x,p.z);
        row.pavementItems++;
        if (p.name.startsWith("prop.aboard")) row.boards++;
      }
    }
  }
  for (const p of doors) {
    const g = rowAt(p.x,p.z), x = Math.floor(p.x/4), z = Math.floor(p.z/4);
    g.doors++;
    let board = false, path = false, side = false, approach = false, overlap = false, inside = false, aisle = false;
    for (let i=x-search; i<=x+search; i++) for (let j=z-search; j<=z+search; j++) {
      const bin = key(i,j);
      if (!overlap && entries.get(bin)?.some(q => overlapping(p,q))) overlap = true;
      const objects = fixtures.get(bin);
      if (objects) for (const q of objects) {
        if (!inside && insideDoor(p,q)) inside = true;
        if (!aisle && inAisle(q,p)) aisle = true;
      }
      const list = items.get(bin);
      if (!list) continue;
      for (const q of list) {
        if (q.name.startsWith("prop.aboard") && acrossDoor(p,q)) board = true;
        const depth = approachDepth(p,q);
        if (depth !== undefined && depth < 1-0.00001) {
          const name = q.name.replace(/\d+$/, "");
          g.approachOrigins[name] = (g.approachOrigins[name] ?? 0) + 1;
          approach = true;
        }
        const region = atDoor(p,q);
        if (region === "path") {
          const name = q.name.replace(/\d+$/, "");
          g.pathOrigins[name] = (g.pathOrigins[name] ?? 0) + 1;
          path = true;
        } else if (region === "side") side = true;
      }
    }
    if (overlap) g.overlappingDoors++;
    if (inside) g.insideDoors++;
    if (aisle) g.aisleDoors++;
    if (board) g.reviewDoors++;
    if (approach) g.approachDoors++;
    if (path) g.pathDoors++;
    if (side) g.sideDoors++;
  }
  return Object.fromEntries(Object.entries(rows).map(([region, row]) => [region, {
    ...row, sampledM: Math.round(row.sampledM), ready72M: Math.round(row.ready72M), permanent72M: Math.round(row.permanent72M),
    meshRatio: ratio(row.nearTriangles, row.baseTriangles), rayRatio: ratio(row.nearRayTriangles, row.baseRayTriangles),
    doorReviewRate: ratio(row.reviewDoors, row.doors), overlappingRate: ratio(row.overlappingDoors, row.doors),
    insideRate: ratio(row.insideDoors,row.doors), aisleRate: ratio(row.aisleDoors,row.doors),
    approachRate: ratio(row.approachDoors, row.doors), pathRate: ratio(row.pathDoors, row.doors), sideRate: ratio(row.sideDoors, row.doors),
  }]));
}
