import { existsSync, mkdirSync, readdirSync, renameSync, statSync, unlinkSync, utimesSync } from "node:fs";
import { join } from "node:path";
import type { StreetBlock } from "../../src/street-format.ts";
import { atomic } from "./install.ts";
import { loadFoliage } from "./foliage.ts";
import { directory, expand, readPages, type Directory, type Unpack } from "./pack.ts";

export const key = (x: number, z: number) => `${x}_${z}`;
export const split = (s: string): [number, number] => {
  if (!/^-?\d{1,5}_-?\d{1,5}$/.test(s)) throw new Error("Bad coordinate");
  const [x, z] = s.split("_").map(Number);
  if (key(x, z) !== s) throw new Error("Noncanonical coordinate");
  return [x, z];
};
export function blockOf(id: string) {
  const [x, z] = split(id);
  return key(Math.floor(x / 2), Math.floor(z / 2));
}
export function cellsOf(block: string): string[] {
  const [x, z] = split(block);
  return [key(x * 2, z * 2), key(x * 2 + 1, z * 2), key(x * 2, z * 2 + 1), key(x * 2 + 1, z * 2 + 1)];
}
type Entry = { path: string; size: number; permanent: boolean; active: number; header?: Promise<Directory> };
/** Only the writer may change cache and seed. Seed never loses a cell during play.
 *  Evict a block at a time and never evict the neighborhood or an open file. */
export class StreetCache {
  readonly entries = new Map<string, Entry>();
  readonly recent = new Map<string, number>();
  private touched = new Set<string>();
  pinned = new Set<string>();
  used = 0;
  seed = 0;
  readonly limit: number;
  readonly dir: string;
  readonly source: string;
  readonly kit: ReturnType<typeof loadFoliage>;
  constructor(dir: string, source: string, limit: number, city = dir) {
    if (!Number.isSafeInteger(limit) || limit < 0) throw new Error("Invalid cache size");
    this.kit = loadFoliage(city);
    this.dir = dir; this.limit = limit; this.source = source;
    for (const folder of ["seed", "cache"]) {
      const root = join(dir, folder), permanent = folder === "seed";
      mkdirSync(root, { recursive: true });
      for (const file of readdirSync(root)) {
        const path = join(root, file);
        if (/^-?\d+_-?\d+\.cell\.tmp\.\d+$/.test(file)) { unlinkSync(path); continue; }
        if (!file.endsWith(".cell")) throw new Error("Unexpected file in " + path);
        const id = file.slice(0, -5), block = blockOf(id);
        if (this.entries.has(id)) throw new Error("Duplicate street file " + id);
        const { size, mtimeMs } = statSync(path);
        this.entries.set(id, { path, size, permanent, active: 0 });
        if (permanent) this.seed += size;
        this.used += size;
        this.recent.set(block, Math.max(this.recent.get(block) ?? 0, mtimeMs));
      }
    }
    if (this.used > limit) throw new Error("Existing streets exceed the installation limit");
  }
  touch(blocks: string[]) {
    this.pinned = new Set(blocks);
    const now = Date.now();
    for (const b of blocks) if (this.recent.has(b)) { this.recent.set(b, now); this.touched.add(b); }
  }
  /** Count only bytes that cannot be replaced during an explicit route preload.
   *  Keep every requested block, including partial arrivals and later stops. */
  pinRoute(blocks: string[]) {
    this.touch(blocks);
    let bytes = this.seed;
    for (const block of this.pinned) for (const id of cellsOf(block)) {
      const e = this.entries.get(id);
      if (e && !e.permanent) bytes += e.size;
    }
    return bytes;
  }
  /** The block age is the newest mtime among its four cells. Persist one
   *  timestamp per visited cache block on exit, outside the frame budget. */
  saveVisits() {
    for (const b of this.touched) {
      const ms = this.recent.get(b);
      if (ms === undefined) continue;
      for (const k of cellsOf(b)) {
        const entry = this.entries.get(k);
        if (!entry || entry.permanent) continue;
        utimesSync(entry.path, ms / 1000, ms / 1000);
        break;
      }
    }
    this.touched.clear();
  }
  complete(block: string) { return cellsOf(block).every(k => this.entries.has(k)); }
  private evict(block: string) {
    for (const k of cellsOf(block)) {
      const e = this.entries.get(k);
      if (e) {
        if (e.permanent || e.active) throw new Error("Cannot evict a pinned street");
        unlinkSync(e.path);
        this.used -= e.size;
        this.entries.delete(k);
      }
    }
    this.recent.delete(block); this.touched.delete(block);
  }
  /** Make room only when there are enough whole, unpinned blocks. Do not
   *  discard a partial neighborhood on a failed attempt. */
  room(bytes: number, keep: Set<string>) {
    if (bytes + this.used <= this.limit) return true;
    if (bytes + this.seed > this.limit) return false;
    const available: { block: string; age: number; size: number }[] = [];
    for (const [block, age] of this.recent) {
      if (keep.has(block) || this.pinned.has(block)) continue;
      let size = 0;
      for (const k of cellsOf(block)) {
        const e = this.entries.get(k);
        if (e?.active || e?.permanent) { size = 0; break; }
        size += e?.size ?? 0;
      }
      if (size) available.push({ block, age, size });
    }
    if (available.reduce((sum, b) => sum + b.size, 0) < bytes + this.used - this.limit) return false;
    available.sort((a, b) => a.age - b.age);
    for (const b of available) {
      this.evict(b.block);
      if (bytes + this.used <= this.limit) break;
    }
    return true;
  }
  put(id: string, data: Uint8Array, permanent: boolean): boolean {
    if (this.entries.has(id)) throw new Error("Cannot overwrite an active street");
    const block = blockOf(id);
    if (data.length + this.used > this.limit && (permanent || !this.room(data.length, new Set([block])))) return false;
    const path = join(this.dir, permanent ? "seed" : "cache", id + ".cell");
    atomic(path, data);
    this.entries.set(id, { path, size: data.length, permanent, active: 0 });
    this.recent.set(block, Date.now());
    this.used += data.length;
    if (permanent) this.seed += data.length;
    return true;
  }
  keep(id: string) {
    const e = this.entries.get(id);
    if (!e || e.permanent || e.active) return;
    const path = join(this.dir, "seed", id + ".cell");
    if (existsSync(path)) throw new Error("Conflicting seed " + id);
    renameSync(e.path, path); e.path = path; e.permanent = true;
    this.seed += e.size;
  }
  private async access<T>(id: string, read: (e: Entry, d: Directory) => Promise<T>): Promise<T> {
    const e = this.entries.get(id);
    if (!e) throw new Error("Missing street " + id);
    e.active++;
    try {
      const dir = await (e.header ??= directory(e.path));
      if (dir.source !== this.source || key(dir.cell.x, dir.cell.z) !== id) throw new Error("Wrong survey or cell " + id);
      return await read(e, dir);
    } finally { e.active--; }
  }
  header(id: string) { return this.access(id, async (_, d) => d); }
  private readonly unpack: Unpack = (data, pages, start, length) => expand(data, pages, start, length, this.kit);
  read(id: string, start: number, bytes: number, unpack: Unpack = this.unpack) { return this.access(id, (e, d) => readPages(e.path, d, start, bytes, unpack)); }
  async block(id: string): Promise<StreetBlock> {
    const [x, z] = split(id);
    const cells = await Promise.all(cellsOf(id).map(async k => (await this.header(k)).cell));
    return { x, z, cells };
  }
}
