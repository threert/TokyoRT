import { parkedContact, type Contact, type Placements } from "./placement.ts";

// An optional companion to world.json. Use the actual vehicle from the
// client's kit, even when a small geometry pool shares a parked body.
export const PARKING = "parking-v1.json";
export type Space = [piece: number, x: number, y: number, z: number, yaw: number, sx: number, sz: number];
export type ParkingIndex = { cells: number; spaces: Space[] };

/** Start early, alongside the surface maps. A missing file (older cities)
 * or a slow connection must never hold the loading screen open. */
export function prefetchParking(base: string, request = fetch) {
  let ready: ParkingIndex | undefined;
  async function read() {
    try {
      const response = await request(`${base}/${PARKING}`);
      if (response.ok) ready = await response.json();
    } catch { /* Use the parked shapes in each streamed cell. */ }
  }
  void read();
  return () => ready;
}

export function reservations(index: ParkingIndex | undefined, world: { pieces: string[]; detail?: number[] }, boxes: Placements["boxes"]) {
  if (!index || !boxes || !world.detail || !Number.isSafeInteger(index.cells) || index.cells * 2 !== world.detail.length ||
      !Array.isArray(index.spaces) || !index.spaces.length) return;
  const result: Contact[] = [];
  for (const row of index.spaces) {
    if (!Array.isArray(row) || row.length !== 7 || !row.every(Number.isFinite)) return;
    const [piece, x, y, z, yaw, sx, sz] = row;
    const box = boxes[piece];
    if (!box || !Number.isInteger(piece) || !world.pieces[piece]?.startsWith("car.") ||
        !(sx > 0 && sx <= 10 && sz > 0 && sz <= 10)) return;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    result.push(parkedContact(box, [c * sx, 0, -s * sx, 0, 0, 1, 0, 0, s * sz, 0, c * sz, 0, x, y, z, 1]));
  }
  return result;
}
