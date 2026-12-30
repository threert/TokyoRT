// One independently replaceable file per 64 m cell. The range numbers refer to the uncompressed
// payload. One mesh step, shell or instance stream per frame, each with a checksum of the original.
import { constants, crc32, deflateRawSync, inflateRawSync, zstdCompressSync, zstdDecompressSync } from "node:zlib";
import { open, type FileHandle } from "node:fs/promises";
import type { Built } from "@threert/three/virtual/build";
import { flatMesh, type CellRecord, type Shell } from "../../src/street-format.ts";
import type { CellResult } from "../city/cell-worker.ts";
import type { Shell as BakedShell } from "../city/shell.ts";

import { type Forest, type Library, forest, predictLeaves, readTrees, transform } from "./foliage.ts";
import { predict, predictShell, type Prediction } from "./predict.ts";

// These numbers are stored in both the base table and individual cells.
// Shells (3) and the canopy dictionary (5) have separate representations.
function predictor(mode: 1 | 2 | 4 | 6): Prediction {
  switch (mode) {
    case 1: return "repeat";
    case 2: return "delta";
    case 4: return "split";
    case 6: return "compact";
    default: throw new Error("Invalid vertex predictor");
  }
}
export type Layout = [vertices: number, clusters: number, refs: number, first: number, mode?: 1 | 2 | 3 | 4 | 5 | 6];
export type Page = [plain: number, disk: number, bytes: number, stored: number, crc: number, layout?: Layout];
export type Chunk = { version: 1; source: string; cell: CellRecord; pages: Page[]; counts: number[]; hash?: string };
export type Directory = Chunk & { head: number; size: number };
const magic = 0x31545254, prefix = 12;
export const maxRead = 256 * 1024 * 1024;
// Generation in the player favors latency. Offline, spend compression time
// once to keep more blocks available on first arrival. Small pages see little
// benefit from the longer search and use the middle level.
const params = [3, 9, 17].map(level => ({ [constants.ZSTD_c_compressionLevel]: level }));
export function encode(data: Uint8Array, layout?: Layout, effort: 0 | 1 | 2 = 2, canopy?: Forest) {
  if (!layout) return deflateRawSync(data);
  const [v, c, r, , mode] = layout;
  if (mode === 5) {
    if (!canopy) throw new Error("Missing foliage transforms");
    const { table, out } = predictLeaves(data, v, canopy);
    return zstdCompressSync(Buffer.concat([table, planes(out, layout, false)]), { params: params[effort] });
  }
  const transformed = mode === 3 ? predictShell(data, v, r, false)
    : planes(mode ? predict(data, v, c, r, predictor(mode), false) : data, layout, false);
  return zstdCompressSync(transformed, { params: params[effort === 2 && data.length < 16384 ? 1 : effort] });
}
/** Lossless byte planes for vertex and cluster records. Vertex references tend to
 *  introduce the next new vertex (0) or refer back to a nearby one (signed delta). */
export function planes(bytes: Uint8Array, [nv, nc, nr, first, mode]: Layout, decode: boolean): Uint8Array {
  const out = new Uint8Array(bytes.length);
  let at = 0;
  if (nv * 32 + nc * 64 + nr * 4 > bytes.length || [nv, nc, nr, first].some(n => !Number.isSafeInteger(n) || n < 0)) throw new Error("Invalid mesh layout");
  for (const [n, stride] of [[nv, 32], [nc, 64]]) {
    for (let i = 0; i < stride; i++) {
      let j = at + i * n, k = at + i;
      if (decode) for (let a = 0; a < n; a++, k += stride) out[k] = bytes[j++];
      else for (let a = 0; a < n; a++, k += stride) out[j++] = bytes[k];
    }
    at += n * stride;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), to = new DataView(out.buffer);
  // Most references fit in seven bits. In compact frames the remaining
  // bytes form dense streams indexed only by the exceptional references.
  let last = 0, high = at + nr;
  const compact = mode === 6, skipFirst = compact || mode === 4;
  for (let i = 0; i < nr; i++) {
    const p = at + i;
    if (decode) {
      let v = bytes[p];
      if (!compact) v |= bytes[p + nr] << 8 | bytes[p + nr * 2] << 16 | bytes[p + nr * 3] << 24;
      else if (v & 128) {
        v = (v & 127) | bytes[high] << 7 | bytes[high + nr] << 15 | bytes[high + nr * 2] << 23;
        high++;
      }
      const id = v === 0 ? first++ : last + ((v - 1) >>> 1 ^ -((v - 1) & 1));
      if (v || !skipFirst) last = id;
      to.setUint32(at + i * 4, id, true);
    } else {
      const id = view.getUint32(at + i * 4, true), d = id - last;
      if (id > 0x3fffffff) throw new Error("Vertex index out of range");
      const v = id === first ? (first++, 0) : ((d << 1) ^ (d >> 31)) + 1;
      if (compact && v >= 128) {
        out[p] = (v & 127) | 128;
        out[high] = v >>> 7; out[high + nr] = v >>> 15; out[high + nr * 2] = v >>> 23;
        high++;
      } else {
        out[p] = v;
        if (!compact) { out[p + nr] = v >>> 8; out[p + nr * 2] = v >>> 16; out[p + nr * 3] = v >>> 24; }
      }
      if (v || !skipFirst) last = id;
    }
  }
  at += nr * 4; out.set(bytes.subarray(at), at); return out;
}
export function packCell(x: number, z: number, result: CellResult, source: string, effort: 0 | 1 | 2 = 2, kit?: Library): Uint8Array {
  const pages: Page[] = [], blocks: Uint8Array[] = [];
  let disk = 0, plain = 0;
  const canopy = kit && result.leaves && forest(kit, result.placed);
  function put(data: Uint8Array, layout?: Layout): number {
    const offset = plain;
    if (!data.length) return offset;
    if (data.length > maxRead) throw new Error("Cell page exceeds the range limit");
    const b = encode(data, layout, effort, canopy);
    blocks.push(b); pages.push([plain, disk, data.length, b.length, crc32(data), layout]);
    plain += data.length; disk += b.length;
    return offset;
  }
  function mesh(m: Built, mode: 6 | 2 | 5) {
    const offset = plain;
    let v = 0, c = 0, r = 0;
    for (const s of m.record.steps) {
      if (offset + s.offset !== plain) throw new Error("Unexpected gap in a mesh");
      put(m.bytes.subarray(s.offset, s.offset + s.bytes), [s.vertices - v, s.clusters - c, s.refs - r, v, mode]);
      v = s.vertices; c = s.clusters; r = s.refs;
    }
    if (plain !== offset + m.record.bytes) throw new Error("Incomplete mesh");
    return { ...flatMesh(m.record), offset };
  }
  function shell({ bytes, ...s }: BakedShell, base = 0): Shell {
    return { ...s, offset: put(bytes, [s.vertices, 0, s.indices, 0, 3]) - base, bytes: bytes.length } as Shell;
  }
  const { near, far, leaves, shade, rays, placed, parts } = result;
  if (!near || !far || !shade || !rays || placed.length !== parts * 40) throw new Error(`Incomplete cell ${x},${z}`);
  const shapes = { near: mesh(near, 6), far: mesh(far, 6), leaves: leaves && mesh(leaves, canopy?.trees.length ? 5 : 2), shade: shell(shade) };
  const offset = plain, shells = rays.map(r => shell(r, offset)), start = put(placed);
  const floors = result.floors?.map(({ rgba, ...plane }) => ({ ...plane, offset: put(rgba)-offset }));
  const cell = { x, z, ...shapes, side: { offset, bytes: plain - offset, shells, placed: start - offset, parts, loads:result.loads, cases:result.cases, floors } };
  const counts: number[] = [];
  result.counts?.forEach((n, i) => { if (n) counts.push(i, n); });
  const header = Buffer.from(JSON.stringify({ version: 1, source, cell, pages, counts, hash: result.hash } satisfies Chunk));
  const head = Buffer.alloc(prefix);
  head.writeUInt32LE(magic); head.writeUInt32LE(header.length, 4); head.writeUInt32LE(crc32(header), 8);
  // The generator transfers this buffer to its owner. Buffer.concat would
  // put small cells (e.g. open water) in Node's non-transferable pool.
  const file = new Uint8Array(head.length + header.length + disk);
  file.set(head); file.set(header, head.length);
  let at = head.length + header.length;
  for (const b of blocks) { file.set(b, at); at += b.length; }
  return file;
}
async function bytes(file: FileHandle, at: number, size: number): Promise<Buffer> {
  const b = Buffer.allocUnsafeSlow(size);
  for (let i = 0; i < size;) {
    const { bytesRead } = await file.read(b, i, size - i, at + i);
    if (!bytesRead) throw new Error("Truncated street file");
    i += bytesRead;
  }
  return b;
}
function headerLength(b: Buffer) {
  if (b.length !== prefix || b.readUInt32LE() !== magic || b.readUInt32LE(4) > 1024 * 1024)
    throw new Error("Invalid street header");
  return b.readUInt32LE(4);
}
function checked(b: Buffer, h: Buffer, size: number): Directory {
  const n = headerLength(b);
  if (h.length !== n) throw new Error("Truncated street header");
  if (crc32(h) !== b.readUInt32LE(8)) throw new Error("Damaged street header");
  const index = JSON.parse(h.toString()) as Chunk, head = prefix + n;
  if (index.version !== 1 || !index.pages?.length) throw new Error("Unsupported street file");
  let offset = 0, onDisk = 0;
  for (const [start, stored, a, b] of index.pages) {
    if (start !== offset || stored !== onDisk || ![a, b].every(n => Number.isSafeInteger(n) && n > 0 && n <= maxRead)) throw new Error("Bad page index");
    offset += a; onDisk += b;
  }
  if (head + onDisk !== size) throw new Error("Incomplete street file");
  return { ...index, head, size };
}
export function inspect(data: Uint8Array) {
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength), head = bytes.subarray(0, prefix);
  return checked(head, bytes.subarray(prefix, prefix + headerLength(head)), bytes.length);
}
export async function directory(path: string): Promise<Directory> {
  const f = await open(path, "r");
  try {
    const b = await bytes(f, 0, prefix);
    return checked(b, await bytes(f, prefix, headerLength(b)), (await f.stat()).size);
  } finally { await f.close(); }
}
export function decode(data: Uint8Array, [, , length, , crc, layout]: Page, kit?: () => Library): Uint8Array {
  const options = { maxOutputLength: length };
  let result: Uint8Array;
  if (layout?.[4] === 5) {
    if (!kit) throw new Error("Missing foliage kit");
    const raw = zstdDecompressSync(data, { maxOutputLength: length + 8 + 48 * 16383 });
    const { trees, residual } = readTrees(raw, length);
    result = transform(planes(residual, layout, true), layout[0], kit(), trees, true);
  } else if (!layout) result = inflateRawSync(data, options);
  else {
    const raw = zstdDecompressSync(data, options), [v, c, r, , mode] = layout;
    if (mode === 3) result = predictShell(raw, v, r, true);
    else {
      result = planes(raw, layout, true);
      if (mode) result = predict(result, v, c, r, predictor(mode), true);
    }
  }
  if (result.length !== length || crc32(result) !== crc) throw new Error("Street page failed verification");
  return result;
}
export type Unpack = (data: Uint8Array, pages: Page[], start: number, length: number) => Uint8Array | Promise<Uint8Array>;
export async function readPages(path: string, dir: Directory, start: number, length: number, unpack: Unpack = expand): Promise<Uint8Array> {
  if (![start, length].every(v => Number.isSafeInteger(v) && v >= 0) || length > maxRead) throw new RangeError("Invalid street range");
  if (!length) return new Uint8Array();
  const end = start + length, pages = dir.pages.filter(([p, , n]) => p + n > start && p < end);
  const first = pages[0], last = pages.at(-1);
  if (!first || !last || last[0] + last[2] < end) throw new RangeError("Outside the cell");
  const f = await open(path, "r");
  let data: Buffer;
  try { data = await bytes(f, dir.head + first[1], last[1] + last[3] - first[1]); } finally { await f.close(); }
  return unpack(data, pages, start, length);
}
export function expand(data: Uint8Array, pages: Page[], start: number, length: number, kit?: () => Library) {
  const first = pages[0], end = start + length;
  const result = new Uint8Array(length);
  for (const p of pages) {
    const i = p[1] - first[1], raw = decode(data.subarray(i, i + p[3]), p, kit);
    result.set(raw.subarray(Math.max(0, start - p[0]), Math.min(raw.length, end - p[0])), Math.max(0, p[0] - start));
  }
  return result;
}
