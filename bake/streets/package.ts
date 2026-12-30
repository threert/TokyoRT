import type { Flat, Shell } from "../../src/street-format.ts";
import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { atomic, copy, GB, type Install, json, maximum, recipeAt, sizeOf, streetNetwork } from "./install.ts";
import { key } from "./cache.ts";
import { ranges, baseFiles, packs } from "./ranges.ts";

export type BlockSize = { mesh: Flat; rays: Shell; leaves?: Flat };
export function blocks(dir: string, visit?: (id: string, block: BlockSize) => void): Set<string> {
  const city = join(dir, "city"), raw = readFileSync(join(city, "index.bin"));
  const w = json<{ block: number; cell: number; quarters: { at?: number[] }[] }>(join(city, "world.json"));
  if (w.block !== 128 || w.cell !== 64) throw new Error("Unsupported street grid");
  const all = new Set<string>();
  for (const { at } of w.quarters) if (at) {
    const q = JSON.parse(raw.toString("utf8", at[0], at[0] + at[1]));
    for (const b of q.blocks) {
      const id = key(b.x, b.z);
      if (all.has(id)) throw new Error("Duplicate street block " + id);
      all.add(id); visit?.(id, b);
    }
  }
  return all;
}
// Leave room for the directory, lock, manifest, filesystem block rounding, and
// write/rename. Source data, compilers and intermediate bakes are separate.
const padding = 128 * 1024 ** 2;
export function fixedBytes(dir: string) {
  return readdirSync(dir).filter(k => !["cache", "seed", "streets.json", ".writer", ".install"].includes(k))
    .reduce((total, k) => total + sizeOf(join(dir, k)), padding);
}
export function budgets(limit: number, reserve: number) {
  if (![limit, reserve].every(Number.isSafeInteger) || limit <= 0 || limit > maximum || reserve < 0 || reserve >= limit)
    throw new RangeError("The installation must fit in 100 decimal GB, with a smaller runtime reserve");
}
export async function finish(dir: string, from: string, limit = maximum, reserve = 6 * GB) {
  budgets(limit, reserve);
  const recipe = recipeAt(dir);
  for (const name of ["kit.json", "signs.json", "net.json"]) {
    const expected = name==="net.json" ? streetNetwork(from,recipe.areas.map(a=>join(dir,"tiles",a))) : readFileSync(join(from,name));
    if (!readFileSync(join(dir, "city", name)).equals(expected)) throw new Error("Mismatched bake " + name);
  }
  const compressed = baseFiles(dir);
  for (const name of packs) {
    if (!compressed.includes(name) && !existsSync(join(dir, "city", name + ".bin"))) throw new Error("Missing mesh pack " + name);
  }
  for (const name of compressed) {
    const f = await ranges(dir, name);
    await f.close();
    if (f.bytes !== sizeOf(join(from, name + ".bin"))) throw new Error("Outdated base index for " + name);
  }
  // Virtual tower packs have no dependency on the street-cell recipe.
  // Count their cost along with the rest of the base before sealing it.
  if (json<{ towers?: number }>(join(from, "world.json")).towers === 1) {
    for (const name of ["towers.bin", "towers-rooms.bin", "towers.json"]) copy(join(from, name), join(dir, "city", name));
  }
  for (const name of ["world.json", "index.bin"]) copy(join(from, name), join(dir, "city", name));
  const count = blocks(dir).size;
  if (!count) throw new Error("No blocks in this city");
  const fixed = fixedBytes(dir);
  const seed = existsSync(join(dir, "seed")) ? sizeOf(join(dir, "seed")) : 0;
  const used = seed + sizeOf(join(dir, "cache"));
  if (fixed + Math.max(used, seed + reserve) > limit) throw new RangeError("This base and the existing streets exceed the budget");
  const config: Install = { ...recipe, fixed, blocks: count, limit, reserve };
  atomic(join(dir, "streets.json"), JSON.stringify(config));
  return config;
}

/** There is one cache writer per installation, including while the player runs.
 *  A crashed writer leaves its PID. Never treat an inaccessible process as dead. */
export function lock(dir: string): () => void {
  const marker = join(dir, ".writer"), id = process.pid.toString();
  if (existsSync(marker)) {
    const last = readFileSync(marker, "utf8");
    if (!/^[1-9]\d*$/.test(last)) throw new Error("Invalid cache lock");
    try { process.kill(+last, 0); throw new Error("Streets already open by process " + last); }
    catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ESRCH") throw e;
      unlinkSync(marker);
    }
  }
  writeFileSync(marker, id, { flag: "wx" });
  return () => {
    if (existsSync(marker) && readFileSync(marker, "utf8") === id) unlinkSync(marker);
  };
}
