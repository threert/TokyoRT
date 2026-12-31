import { parkingForCells } from "../bake/parking.ts";

type City = { cell: number; pieces: string[]; quarters: { at?: number[] }[] };
type Cell = { x: number; z: number; side: { offset: number; placed: number; parts: number } };

/** Only consider the cells actually indexed by this release. */
export function parkingIndex(city: string, world: City, index: Buffer) {
  const cells: Cell[] = [];
  for (const { at } of world.quarters) if (at) {
    const q: { cells: Cell[] } = JSON.parse(index.subarray(at[0], at[0] + at[1]).toString());
    cells.push(...q.cells);
  }
  return parkingForCells(city, world.cell, cells, world.pieces);
}
