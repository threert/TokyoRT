// Resolve parking across cell boundaries once. The same decisions must hold
// when only one of the two cells is resident, in either order of arrival.
import { openSync, closeSync, readSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parkedContact, PLACED_BYTES, type Contact } from "../src/placement.ts";
import type { Omission, ParkingIndex, Space } from "../src/parking.ts";
import { streetPieces } from "../src/street-budget.ts";
import { previewPiece } from "./preview-pieces.ts";

type Model = { name: string; center: readonly number[]; size: readonly number[] };
type Cell = { x: number; z: number; side: { offset: number; placed: number; parts: number } };
type Item = { row: Omission; space: Space; shapes: Contact[]; bike: boolean; lamp?: Omission };
type Source = { x: number; z: number; bytes: Buffer };

// Separating axes of the two oriented footprints. Allow six centimetres of
// mirror overhang and ignore a different storey of a bridge or parking deck.
function intersects(a: Contact, b: Contact) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  if (Math.abs(a[6] - b[6]) > 1.7) return false;
  const radius = (v: Contact, x: number, z: number) =>
    v[4] * Math.abs(v[2] * x + v[3] * z) + v[5] * Math.abs(v[2] * z - v[3] * x);
  const inside = (x: number, z: number) =>
    Math.abs(dx * x + dz * z) + 0.06 < radius(a, x, z) + radius(b, x, z);
  return inside(a[2], a[3]) && inside(-a[3], a[2]) && inside(b[2], b[3]) && inside(-b[3], b[2]);
}

export function resolveParking(cell: number, kit: readonly Model[], sources: Iterable<Source>): ParkingIndex {
  const pieces = kit.map(m => m.name), small = streetPieces(pieces, 341);
  const byName = new Map(kit.map(m => [m.name, m]));
  const models = kit.map((m, i) => [m, kit[small[i]], byName.get(previewPiece(m.name)) ?? m]);
  const cars: Item[] = [], rows = new Set<Item>(), bins = new Map<string, Item[]>(), omit: Omission[] = [], spaces: Space[] = [];
  let cells = 0;
  // Insert each footprint in every 8 m square touched by any of its variants.
  function visit(p: Item, fn: (bin: Item[]) => void) {
    const [, x, , z] = p.space;
    const reach = Math.max(...p.shapes.map(b => Math.hypot(b[4], b[5]) + Math.hypot(b[0] - x, b[1] - z)));
    for (let i = Math.floor((x - reach) / 8); i <= (x + reach) / 8; i++)
      for (let j = Math.floor((z - reach) / 8); j <= (z + reach) / 8; j++) {
        const key = i + "," + j;
        if (!bins.has(key)) bins.set(key, []);
        fn(bins.get(key)!);
      }
  }
  for (const { x: cx, z: cz, bytes } of sources) {
    cells++;
    if (bytes.length % PLACED_BYTES) throw new Error("Incomplete street object");
    const ox = cx * cell, oz = cz * cell;
    const local: Item[] = [];
    let last: Item | undefined;
    for (let i = 0; i < bytes.length; i += PLACED_BYTES) {
      const k = bytes.readUInt16LE(i + 32), name = pieces[k];
      const car = name.startsWith("car."), bike = name.startsWith("prop.bicycle");
      // Trunks and poles are obstacles. A tree's crown and a traffic light's arm are not.
      const pin = name.startsWith("tree.") ? 0.19 : /^road\.(lamp|light|pole|post|pedsignal|signal|bollard|mast)$/.test(name) ? 0.09 : 0;
      if (!car && !bike && !pin &&
          !/^prop\.(rack|vending|phone|hydrant|postbox|busstop|standsign|bench|planter|scooter|crates|cartons|pylon|trolley|recycling|cone)$/.test(name) &&
          !/^road\.(cabinet2?|stonepost|meter|soft|guardpipe|guardrail|guardend)$/.test(name)) continue;
      const u = bytes.readFloatLE(i), y = bytes.readFloatLE(i + 4), v = bytes.readFloatLE(i + 8);
      const yaw = bytes.readFloatLE(i + 12), sx = bytes.readFloatLE(i + 16), sz = bytes.readFloatLE(i + 24);
      const row: Omission = [ox, oz, i / PLACED_BYTES, k, u, y, v, yaw];
      const x = ox + u, z = oz + v, c = Math.cos(yaw), s = Math.sin(yaw);
      if (name === "car.lamp") {
        // A taxi roof sign follows its car, 15 cm behind its centre.
        if (last && last.space[4] === yaw && Math.hypot(last.space[1] - x - 0.15 * c, last.space[3] - z + 0.15 * s) < 0.01) last.lamp = row;
        continue;
      }
      const m = [c * sx, 0, -s * sx, 0, 0, 1, 0, 0, s * sz, 0, c * sz, 0, x, y, z, 1];
      const shapes = models[k].map((box): Contact => pin ? [x, z, 1, 0, pin, pin, y, 1] : parkedContact(box, m));
      // Leave knee room in front of a public bench.
      if (name === "prop.bench") for (const b of shapes) b[5] += 0.42;
      const p: Item = { row, space: [k, x, y, z, yaw, sx, sz], shapes, bike };
      if (car) {
        // Cars generated with the parking lines occur in ranks, 2.5 m apart.
        // Prefer a coherent row to a lone vehicle crossing the painted bays.
        for (const a of local) {
          const [, ax, ay, az, turn] = a.space;
          const dx = ax - x, dz = az - z;
          if (Math.abs(ay - y) > 0.6 || Math.abs(Math.sin(turn - yaw)) > 0.10 ||
              Math.abs(c * dx - s * dz) > 0.95) continue;
          const across = Math.abs(s * dx + c * dz), rank = Math.round(across / 2.5);
          if (rank >= 1 && rank <= 3 && Math.abs(across - rank * 2.5) < 0.42) {
            rows.add(a);
            rows.add(p);
          }
        }
        cars.push(p);
        local.push(p);
        last = p;
      } else visit(p, bin => bin.push(p));
    }
  }

  // Prefer the cell containing the centre over a neighbour's overhang. Keep
  // fixed street furniture, then whole vehicles, then individual bicycles.
  const outside = ({ row: [, , , , u, , v] }: Item) => Number(u < 0 || u >= cell || v < 0 || v >= cell);
  const order = (a: Omission, b: Omission) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  cars.sort((a, b) => Number(rows.has(b)) - Number(rows.has(a)) || outside(a) - outside(b) || order(a.row, b.row));
  const bikes = new Set<Item>();
  for (const p of cars) {
    const neighbours = new Set<Item>();
    visit(p, bin => { for (const a of bin) neighbours.add(a); });
    // Compare like with like. Never test the Web version of one car against
    // a native-only version of another.
    const hits = [...neighbours].filter(a => p.shapes.some((box, i) => intersects(box, a.shapes[i])));
    if (hits.some(a => !a.bike)) {
      omit.push(p.row);
      if (p.lamp) omit.push(p.lamp);
    } else {
      for (const bike of hits) bikes.add(bike);
      spaces.push(p.space);
      visit(p, bin => bin.push(p));
    }
  }
  for (const bike of bikes) omit.push(bike.row);
  return { cells, spaces, omit: omit.sort(order) };
}

export function parkingForCells(city: string, cell: number, cells: Iterable<Cell>, names: readonly string[]) {
  const kit: Model[] = JSON.parse(readFileSync(join(city, "kit.json"), "utf8")).meshes;
  if (kit.length !== names.length || kit.some((m, i) => m.name !== names[i])) throw new Error("Parking kit mismatch");
  const side = openSync(join(city, "side.bin"), "r");
  function* read() {
    for (const { x, z, side: s } of cells) {
      const bytes = Buffer.alloc(s.parts * PLACED_BYTES);
      if (readSync(side, bytes, 0, bytes.length, s.offset + s.placed) !== bytes.length)
        throw new Error(`Truncated street objects at ${x}, ${z}`);
      yield { x, z, bytes };
    }
  }
  try { return resolveParking(cell, kit, read()); }
  finally { closeSync(side); }
}
