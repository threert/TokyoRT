import { closeSync, openSync, readFileSync, readSync } from "node:fs";
import { join } from "node:path";
import { PLACED_BYTES } from "../src/placement.ts";
import { CELL } from "../bake/city/data.ts";
import type { Scene } from "../src/preview/data.ts";

export const species = /^(leaf|tree)\.(ginkgo|zelkova|camphor|oak|mast|cherry)\d?$/;
export function previewPiece(piece: string) {
  // Match trunks and crowns. Preserve each tree's surveyed position, scale and rotation.
  if (species.test(piece)) {
    const name = piece.replace(/\d$/, "");
    return name.replace(/zelkova|oak|camphor/, "zelkova").replace(/cherry/, "ginkgo");
  }
  if (/^prop\.bicycle/.test(piece)) return "prop.bicycle";
  if (/^leaf\.(shrub|mound|litter|drift|weed|pots)\d/.test(piece)) return piece.replace(/\d$/, "1").replace("shrub1", "shrub");
  // A van would overhang the ends of a compact truck's parking space.
  if (piece === "car.carry") return piece;
  if (piece.startsWith("car.") && piece !== "car.lamp") return /van|truck|nv|bus/.test(piece) ? "car.nv" : "car.march";
  return piece;
}

type Cell = { x: number; z: number; side: { offset: number; placed: number; parts: number } };

/** Check the whole rectangle even if a cell has no vehicles or trees. */
export function checkStreetCells(s: Pick<Scene, "cells" | "key">, near: { x: number; z: number }[]) {
  const [west, north, east, south] = s.cells;
  const addresses = new Set(near.map(({ x, z }) => `${x}_${z}`));
  if (!near.length || addresses.size !== near.length || near.length !== (east - west + 1) * (south - north + 1)) {
    throw new Error(`${s.key} missing or duplicate street cells`);
  }
  for (let z = north; z <= south; z++) for (let x = west; x <= east; x++) {
    if (!addresses.has(`${x * CELL}_${z * CELL}`)) throw new Error(`${s.key} missing street cell ${x}, ${z}`);
  }
}

/** Compare the actual transforms, including tint and slope. The preview
 * renumbers the pieces and shares some models. Check only the objects
 * inside the walk whose presence is guaranteed by the street exporter. */
export function streetLayout(bytes: Uint8Array, pieces: readonly string[], x: number, z: number,
  [west, north, east, south]: Scene["walk"], native = false) {
  if (bytes.length % PLACED_BYTES) throw new Error("Incomplete placement");
  const v = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), rows: string[] = [];
  for (let at = 0; at < v.length; at += PLACED_BYTES) {
    const piece = pieces[v.readUInt16LE(at + 32)];
    if (!piece) throw new Error("Unknown placement");
    if (!(species.test(piece) || piece === "shop.case" || (piece.startsWith("car.") && piece !== "car.lamp"))) continue;
    const px = x + v.readFloatLE(at), pz = z + v.readFloatLE(at + 8);
    if (!Number.isFinite(px) || !Number.isFinite(pz)) throw new Error("Invalid placement");
    if (px < west || pz < north || px > east || pz > south) continue;
    rows.push((native ? previewPiece(piece) : piece) + "/" + v.toString("hex", at, at + 32) + v.toString("hex", at + 34, at + PLACED_BYTES));
  }
  return rows.sort();
}

/** Check a finished preview against a specified native bake, independently
 * of the preview's own catalogue. Standalone exports need no city on disk. */
export function checkAgainstCity(root: string) {
  const read = (file: string) => readFileSync(join(root, file), "utf8");
  const names = JSON.parse(read("kit.json")).meshes.map((m: { name: string }) => m.name);
  const cells = new Map<string, Cell>();
  for (const row of read("cells.ndjson").trim().split("\n")) {
    const cell: Cell = JSON.parse(row);
    cells.set(`${cell.x * CELL}_${cell.z * CELL}`, cell);
  }
  return (s: Scene, x: number, z: number, placements: Uint8Array, pieces: readonly string[]) => {
    const cell = cells.get(`${x}_${z}`);
    if (!cell) throw new Error(`${s.key} missing native cell at ${x}, ${z}`);
    const { offset, placed, parts } = cell.side, raw = Buffer.alloc(parts * PLACED_BYTES);
    const fd = openSync(join(root, "side.bin"), "r");
    try {
      if (readSync(fd, raw, 0, raw.length, offset + placed) !== raw.length) throw new Error("Incomplete native cell");
    } finally { closeSync(fd); }
    const current = streetLayout(placements, pieces, x, z, s.walk);
    const expected = streetLayout(raw, names, x, z, s.walk, true);
    if (expected.length !== current.length || expected.some((v, i) => current[i] !== v)) {
      throw new Error(`${s.key} street layout differs from the native bake at ${x}, ${z}. Re-export the preview from ${root}.`);
    }
    return current.length;
  };
}
