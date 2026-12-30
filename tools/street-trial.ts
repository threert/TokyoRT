import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { cellsOf } from "../bake/streets/cache.ts";
import { frontages } from "../bake/streets/frontages.ts";
import { footprint } from "../bake/streets/coverage.ts";
import { copy } from "../bake/streets/install.ts";

/** Give a benchmark the initial 72 m neighborhood or an empty cache. The
 *  player still reads the shared survey, parts and distant scene in place.
 *  No files in the installation are evicted or marked as visited. */
export function trial(dir: string, out: string, start?: number[]) {
  const path = mkdtempSync(join(out, "trial-"));
  const close = () => rmSync(path, { recursive: true, force: true });
  try {
    if (start) {
      if (start.length !== 2 || !start.every(v => Number.isFinite(v) && Math.abs(v) < 1e7))
        throw new RangeError("Invalid trial starting point");
      mkdirSync(join(path, "seed"));
      footprint(start[0], start[1], 72, block => {
        for (const id of cellsOf(block)) {
          const file = id + ".cell";
          const source = [join(dir, "seed", file), join(dir, "cache", file)].find(existsSync);
          if (!source) throw new Error(`Missing starting block ${block}. Preload this route or choose --bench-cache=empty`);
          copy(source, join(path, "seed", file));
        }
        return true;
      },frontages(dir));
    }
    return { path, close };
  } catch (error) { close(); throw error; }
}
