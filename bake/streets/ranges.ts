// A seekable native geometry package or the DEFLATE version from tools/web-deflate.ts.
// Either has independent pages and byte offsets that can exceed 4 GB.
import { readFileSync, existsSync } from "node:fs";
import { open } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { crc32, constants, inflateRaw } from "node:zlib";
import { loadFoliage } from "./foliage.ts";
import { maxRead, expand, type Page, type Unpack } from "./pack.ts";
const inflate = promisify(inflateRaw);

export const packs = ["kit", "movers"] as const;
export const files = ["afar", "whole", ...packs] as const;
export type BaseFile = typeof files[number];
// The first street packages used uncompressed mesh packs in city/.
export const baseFiles = (dir: string) => files.filter(k => k === "afar" || k === "whole" || existsSync(join(dir, k + ".pages")));

export async function ranges(root: string, name: BaseFile, unpack?: Unpack) {
  const kit = loadFoliage(root);
  const native = existsSync(join(root, name + ".pages")), width = native ? 32 : 12;
  const table = readFileSync(join(root, name + (native ? ".pages" : "-table.bin"))), count = table.length / width;
  if (!Number.isInteger(count) || !count) throw new Error("Invalid base index");
  const offsets = new Float64Array(count + 1), packed = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    offsets[i + 1] = offsets[i] + table.readUInt32LE(i * width);
    packed[i + 1] = packed[i] + table.readUInt32LE(i * width + 4);
    if (offsets[i + 1] <= offsets[i] || packed[i + 1] <= packed[i]) throw new Error("Non-contiguous page table");
  }
  const file = await open(join(root, name + (native ? ".trt" : ".z")), "r");
  if ((await file.stat()).size !== packed[count]) {
    await file.close();
    throw new Error("Incomplete package " + name);
  }
  const page = (p: number) => {
    let a = 0, b = count;
    while (a + 1 < b) {
      const m = (a + b) >>> 1;
      if (offsets[m] <= p) a = m;
      else b = m;
    }
    return a;
  };
  async function read(start: number, length: number) {
    const end = start + length;
    if (![start, length].every(v => Number.isSafeInteger(v) && v >= 0) || length > maxRead || end > offsets[count]) throw new RangeError("Bad base range");
    if (!length) return new Uint8Array();
    const i = page(start), j = page(end - 1) + 1;
    const size = offsets[j] - offsets[i], bytes = packed[j] - packed[i];
    if (size > maxRead || bytes > maxRead) throw new RangeError("Oversized base range");
    const data = Buffer.allocUnsafeSlow(bytes);
    for (let at = 0; at < bytes;) {
      const r = await file.read(data, at, bytes - at, packed[i] + at);
      if (!r.bytesRead) throw new Error("Truncated base page");
      at += r.bytesRead;
    }
    if (native) {
      const pages: Page[] = [];
      for (let k = i; k < j; k++) {
        const off = width * k, word = (a: number) => table.readUInt32LE(off + 4 * a), mode = word(3);
        if (mode !== 1 && mode !== 2 && mode !== 3 && mode !== 4 && mode !== 5 && mode !== 6) throw new Error("Invalid base codec");
        pages.push([offsets[k], packed[k], word(0), word(1), word(2), [word(4), word(5), word(6), word(7), mode]]);
      }
      return unpack ? unpack(data, pages, start, length) : expand(data, pages, start, length, kit);
    }
    const raw = await inflate(data, { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: size });
    if (raw.length !== size) throw new Error("Short base page");
    for (let k = i; k < j; k++) {
      if (crc32(raw.subarray(offsets[k] - offsets[i], offsets[k + 1] - offsets[i])) !== table.readUInt32LE(k * width + 8)) throw new Error("Corrupt " + name + " page " + k);
    }
    return raw.subarray(start - offsets[i], end - offsets[i]);
  }
  return { read, close: () => file.close(), bytes: offsets[count] };
}
