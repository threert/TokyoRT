// Editorial boundaries and addresses, in the same metre coordinates as
// the survey. No mesh, material, ray or LOD decision depends on a label.
import { PLACES } from "./places.ts";

type Box = [x0: number, z0: number, x1: number, z1: number];
/** Reference views use this exact film footprint, including its irregular edge.
 *  The bounds are inclusive 64 m cell indices. */
export const filmCells: Box[] = [
  [-2, 32, 7, 33], [-4, 34, 9, 45], [-6, 46, 9, 47], [-8, 48, 9, 53],
  [-6, 54, 9, 55], [-6, 56, 7, 57], [-2, 58, 3, 59],
];
const snap = (m: number) => Math.round(m / 128) * 128;
export const grid = {
  x: snap(PLACES[0].x), z: snap(PLACES[0].z),
  size: 1024, columns: "ABCDEFGHI",
} as const;
/** The current public milestone. Keep the addresses fixed as it grows. */
export const focusSide = 5;
export const focusKm2 = (focusSide * grid.size / 1000) ** 2;
export const filmKm2 = filmCells.reduce((n, [a,b,c,d]) => n + (c-a+1)*(d-b+1)*64**2 / 1e6, 0);
export const width = grid.columns.length;
const half = (width - 1) / 2;

export function zoneAt(x: number, z: number) {
  const col = Math.floor((x - grid.x) / grid.size + width / 2);
  const row = Math.floor((z - grid.z) / grid.size + width / 2);
  if (!(col >= 0 && col < width && row >= 0 && row < width)) return undefined;
  return grid.columns[col] + (row + 1);
}
export function zoneCenter(id: string) {
  const col = grid.columns.indexOf(id[0]), row = Number(id.slice(1)) - 1;
  if (id.length !== 2 || col < 0 || !Number.isInteger(row) || row < 0 || row >= width)
    throw new Error("Choose a grid address from A1 to I9");
  return { x: grid.x + (col - half) * grid.size, z: grid.z + (row - half) * grid.size };
}
export function focusAt(x: number, z: number) {
  const half = grid.size * focusSide / 2;
  return x >= grid.x-half && x < grid.x+half && z >= grid.z-half && z < grid.z+half ? zoneAt(x, z) : undefined;
}
export function inFilm(x: number, z: number) {
  const a = Math.floor(x / 64), b = Math.floor(z / 64);
  return filmCells.some(([l, t, r, d]) => l <= a && a <= r && t <= b && b <= d);
}
export const stages = {
  film: { title: "Film area", description: "Shibuya to Harajuku. These streets set the visual reference." },
  focus: { title: "In development", description: "Street detail is being refined around Shibuya. Work varies by block." },
  city: { title: "City preview", description: "This area tests streaming and rendering at city scale. Street-level detail is still in development." },
} as const;
export type Stage = keyof typeof stages;
export function stageAt(x: number, z: number): Stage {
  return inFilm(x, z) ? "film" : focusAt(x, z) ? "focus" : "city";
}

/** Odd square sizes keep the Shibuya address E5 fixed as work expands. */
export function focusZones(side: number) {
  if (!Number.isInteger(side) || !(side > 0 && side <= width && side % 2)) throw new Error("Choose --core=1, 3, 5, 7 or 9");
  const ids = [];
  for (let z = (width - side) / 2; z < (width + side) / 2; z++)
    for (let x = (width - side) / 2; x < (width + side) / 2; x++) ids.push(grid.columns[x] + (z + 1));
  return ids;
}

/** Production scope uses 64 m cells. Installation progress uses the block
 *  that can be promoted with all four cells, and excludes its outer margin. */
export function zoneProgress(id: string, permanent?: ReadonlySet<string>) {
  const { x, z } = zoneCenter(id);
  const width = grid.size / 128, startX = (x - grid.size/2) / 128, startZ = (z - grid.size/2) / 128;
  let film = 0, installed = 0;
  for (let i = startX; i < startX+width; i++) for (let j = startZ; j < startZ+width; j++) {
    if (permanent?.has(i + "_" + j)) installed++;
    for (const dx of [32, 96]) for (const dz of [32, 96]) if (inFilm(i*128+dx, j*128+dz)) film++;
  }
  return { film, cells: width*width*4, installed: permanent ? installed : undefined, blocks: width*width };
}
