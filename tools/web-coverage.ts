import assert from "node:assert/strict";
import { PARTS } from "./areas.ts";
import { terrainSamples, type Terrain } from "../src/survey.ts";

type Square = { x: number; z: number };
type Index = {
  cell: number; quarter: number; district: number;
  districts: Square[]; quarters: (Square & { at?: number[] })[]; detail: number[];
};
type Network = {
  terrain: Terrain; terrains?: Terrain[]; walk: { w: number; h: number };
  tops: { w: number; h: number }; walkBits?: number; grades?: number;
};

/** These coordinates describe the extent advertised by the Tokyo release.
 * A smaller local bake or a valid Web walk is not sufficient to publish it. */
export function checkTokyoCoverage(world: Index, net: Network) {
  function covers(label: string, keys: Set<string>, [left, top, right, bottom]: number[]) {
    for (let z = top; z <= bottom; z++) for (let x = left; x <= right; x++)
      assert.ok(keys.has(x + "," + z), "Missing " + label + " at " + x + "," + z);
  }
  const keys = (list: Square[]) => new Set(list.map(s => s.x + "," + s.z));
  assert.deepEqual([world.district, world.quarter, world.cell], [2048, 512, 64]);
  covers("district", keys(world.districts), [-3, -3, 6, 3]);
  covers("quarter", keys(world.quarters.filter(q => q.at && q.at[1] > 0)), [-12, -12, 24, 15]);
  assert.ok(Array.isArray(world.detail) && world.detail.length % 2 === 0, "Incomplete street list");
  const cells = new Set<string>();
  for (let i = 0; i < world.detail.length; i += 2) cells.add(world.detail[i] + "," + world.detail[i + 1]);
  for (const box of PARTS.street.boxes) covers("street cell", cells, box);
  assert.ok(net.walk.w * net.walk.h >= 251e6 && net.walkBits === 2, "Incomplete walking map");
  assert.ok(Math.max(net.tops.w, net.tops.h) <= 8192, "Roof mask too large");
  assert.ok(net.grades && net.terrains && net.terrains.length >= 13, "Incomplete regional terrain");
  terrainSamples(net);
  return { districts: world.districts.length, quarters: world.quarters.length, cells: cells.size, surveys: net.terrains.length };
}

export async function checkPublishedCity(base: string) {
  const get = async (name: string) => {
    const r = await fetch(base + "/" + name, { redirect: "error", signal: AbortSignal.timeout(60_000) });
    if (!r.ok) throw new Error("Missing native archive file " + name + " (" + r.status + ")");
    return r.json();
  };
  const [world, net, packed] = await Promise.all([get("world.json"), get("net.json"), get("packed.json")]);
  for (const file of ["near", "far", "side", "afar", "whole", "index", "kit", "movers"])
    assert.ok(packed.files?.[file]?.pieces > 0, "Missing native stream " + file);
  console.log("Native release coverage", checkTokyoCoverage(world, net));
}
