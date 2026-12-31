// Read only the placement records. Reserving the kerb before traffic starts
// prevents parked and moving vehicles from claiming the same space.
import { closeSync, openSync, readSync } from "node:fs";
import { join } from "node:path";
import { PLACED_BYTES } from "../src/placement.ts";
import type { ParkingIndex, Space } from "../src/parking.ts";

type City = { cell: number; pieces: string[]; quarters: { at?: number[] }[] };
type Cell = { x: number; z: number; side: { offset: number; placed: number; parts: number } };

export function parkingIndex(city: string, world: City, index: Buffer): ParkingIndex {
  const spaces: Space[] = [];
  const side = openSync(join(city, "side.bin"), "r");
  let cells = 0;
  try {
    for (const { at } of world.quarters) if (at) {
      const q: { cells: Cell[] } = JSON.parse(index.subarray(at[0], at[0] + at[1]).toString());
      for (const c of q.cells) {
        cells++;
        const data = Buffer.alloc(c.side.parts * PLACED_BYTES);
        if (readSync(side, data, 0, data.length, c.side.offset + c.side.placed) !== data.length)
          throw new Error(`Truncated street objects at ${c.x}, ${c.z}`);
        for (let i = 0; i < data.length; i += PLACED_BYTES) {
          const k = data.readUInt16LE(i + 32), name = world.pieces[k];
          if (!name.startsWith("car.") || name === "car.lamp") continue;
          spaces.push([k, data.readFloatLE(i) + c.x * world.cell, data.readFloatLE(i + 4),
            data.readFloatLE(i + 8) + c.z * world.cell, data.readFloatLE(i + 12),
            data.readFloatLE(i + 16), data.readFloatLE(i + 24)]);
        }
      }
    }
  } finally { closeSync(side); }
  return { cells, spaces };
}
