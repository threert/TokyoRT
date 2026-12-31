import { PLACED_BYTES, parkedContact, type Contact, type Placements } from "./placement.ts";

// An optional companion to world.json. Use the actual vehicle from the
// client's kit, even when a small geometry pool shares a parked body.
export const PARKING = "parking-v2.json";
export type Space = [piece: number, x: number, y: number, z: number, yaw: number, sx: number, sz: number];
// A record is local to its original cell. Check the position and heading before
// hiding anything in a different revision or a partially rebuilt city.
export type Omission = [ox: number, oz: number, row: number, piece: number, x: number, y: number, z: number, yaw: number];
export type ParkingIndex = { cells: number; spaces: Space[]; omit?: Omission[] };

/** Start early, alongside the surface maps. A missing file (older cities)
 * or a slow connection must never hold the loading screen open. */
export function prefetchParking(base: string, request = fetch) {
  let ready: ParkingIndex | undefined;
  async function read() {
    try {
      let response = await request(`${base}/${PARKING}`);
      if (response.status === 404) response = await request(base + "/parking-v1.json");
      if (response.ok) ready = await response.json();
    } catch { /* Use the parked shapes in each streamed cell. */ }
  }
  void read();
  return () => ready;
}

export function reservations(index: ParkingIndex | undefined, world: { pieces: string[]; detail?: number[] }, boxes: Placements["boxes"]) {
  if (!index || !boxes || !world.detail || !Number.isSafeInteger(index.cells) || index.cells * 2 !== world.detail.length ||
      !Array.isArray(index.spaces) || (!index.spaces.length && !(Array.isArray(index.omit) && index.omit.length))) return;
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

/** Filter once, before instancing, shadows and collision handling. Leave the
 * cached bytes alone so that unloading and re-entering a cell is idempotent. */
export function parkingFilter(index: ParkingIndex | undefined, pieces: readonly string[]) {
  const byCell = new Map<string, Omission[]>();
  if (Array.isArray(index?.omit)) for (const entry of index.omit) {
    if (!Array.isArray(entry) || entry.length !== 8 || !entry.every(Number.isFinite)) continue;
    const [ox, oz, row, k] = entry;
    if (!Number.isSafeInteger(row) || row < 0 || !Number.isInteger(k) ||
        !/^(car\.|prop\.bicycle)/.test(pieces[k] ?? "")) continue;
    const key = ox + "," + oz;
    if (!byCell.has(key)) byCell.set(key, []);
    byCell.get(key)!.push(entry);
  }
  return (v: DataView, ox: number, oz: number) => {
    const list = byCell.get(ox + "," + oz);
    if (!list || v.byteLength % PLACED_BYTES) return v;
    const skip = new Set<number>();
    for (const [, , i, k, x, y, z, yaw] of list) {
      const p = i * PLACED_BYTES;
      if (p + PLACED_BYTES <= v.byteLength && v.getUint16(p + 32, true) === k &&
          v.getFloat32(p, true) === x && v.getFloat32(p + 4, true) === y &&
          v.getFloat32(p + 8, true) === z && v.getFloat32(p + 12, true) === yaw) skip.add(p);
    }
    if (!skip.size) return v;
    const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    const kept = new Uint8Array(bytes.length - skip.size * PLACED_BYTES);
    let start = 0, to = 0;
    for (const p of [...skip].sort((a, b) => a - b)) {
      kept.set(bytes.subarray(start, p), to);
      to += p - start;
      start = p + PLACED_BYTES;
    }
    kept.set(bytes.subarray(start), to);
    return new DataView(kept.buffer);
  };
}
