// The source archive includes hundreds of avatars. Fetch the files the
// selected adults use, including the notice for redistribution of the bake.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { setTimeout as backoff } from "node:timers/promises";
import { convert, origin, outfits, revision, sources } from "./rocketbox.ts";

export const sums: Record<string, string> = JSON.parse(readFileSync(new URL("./rocketbox.sha256.json", import.meta.url), "utf8"));
const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
function publish(path: string, bytes: Uint8Array) {
  const temp = path + ".tmp." + process.pid;
  writeFileSync(temp, bytes);
  renameSync(temp, path);
}

export function selection(n: number) {
  if (!Number.isInteger(n) || n < 0 || n > outfits.length) throw new RangeError("Use --people=0 to " + outfits.length);
  const cast = outfits.slice(0, n);
  const files = [...new Set(n ? ["LICENSE.md", ...cast.flatMap(sources)] : [])];
  if (new Set(files.map(f => basename(f))).size !== files.length) throw new Error("Ambiguous Rocketbox filename");
  for (const name of files) if (!/^[a-f0-9]{64}$/.test(sums[basename(name)])) throw new Error("Unpinned source " + name);
  return { cast, files };
}

async function ensure(dir: string, file: string) {
  const name = basename(file), digest = sums[name], path = join(dir, name);
  if (existsSync(path) && hash(readFileSync(path)) === digest) return;
  for (let attempt = 0; ; attempt++) {
    try {
      console.log("Fetching Rocketbox", name);
      const response = await fetch(origin + "/" + file, { signal: AbortSignal.timeout(150_000) });
      if (!response.ok) throw new Error(`${name} HTTP ${response.status}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (hash(bytes) !== digest) throw new Error("Bad Rocketbox checksum " + name);
      publish(path, bytes);
      return;
    } catch (error) {
      if (attempt === 2) throw error;
      await backoff(1000 * (attempt + 1));
    }
  }
}

export async function prepareCast(cache: string, count = outfits.length as number) {
  const { cast, files } = selection(count);
  if (!cast.length) return [];
  const dir = join(cache, "rocketbox", revision);
  mkdirSync(dir, { recursive: true });
  let next = 0;
  async function worker() {
    while (next < files.length) await ensure(dir, files[next++]);
  }
  await Promise.all([worker(), worker(), worker()]);
  const models: string[] = [];
  for (const spec of cast) {
    const path = join(dir, spec[2] + ".glb");
    publish(path, await convert(dir, spec));
    models.push(path);
    console.log("Converted", spec[0], "→", path);
  }
  return models;
}
