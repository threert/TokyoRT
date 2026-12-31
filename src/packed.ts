// The large files of the city as a site gives them (tools/web-deflate.ts): packed to a third, in pieces that begin wherever a
// read may. Workers fetch and unpack, so that neither takes time from the picture. Where there is no packed.json the files
// are read as they were baked.
import { openFile, type ReadRange } from "@threert/three/streaming";
import { loadPack } from "@threert/three/virtual";
import { joined } from "./crc.ts";
import { BEFORE, after } from "./gzip.ts";
import type { BlockCache } from "@threert/three/content";

export type File = { /** The folder it is in, seen from that of packed.json, where it is another: what a new bake left as it was stays where it is. */ in?: string; bytes: number; pieces: number; /** In <name>-table.bin there are three numbers for each piece: its length, plain and packed, and its CRC-32. They are read by so many. */ page: number; /** Where every `page`th piece begins. */ starts: [plain: number, packed: number][] };
/** Bytes that workers have fetched so far, and how many there are to come before the first picture, as far as that is known. */
export const fetched = { bytes: 0, start: 0, intro: 0 };
type Start = { /** Bytes to fetch. */ stored: number; parts: [name: string, offset: number, bytes: number][]; /** Pieces that can be read by themselves: how many parts, and how many packed bytes, there are up to the end of each, and its CRC-32. */ cuts?: [parts: number, bytes: number, crc: number][] };
type Early = { offset: number; end: number; /** Bytes that nobody has asked for yet. */ left: number; data: Promise<ArrayBuffer | undefined> };

/** A missing or malformed optimisation must not prevent a regular launch. */
export function validOpening(index: Start, files: Record<string, Pick<File, "bytes">>) {
  if (!Number.isSafeInteger(index.stored) || index.stored <= 0 || !Array.isArray(index.parts) || !index.parts.length) return false;
  for (const row of index.parts) {
    if (!Array.isArray(row) || row.length !== 3) return false;
    const [name, at, size] = row;
    if (typeof name !== "string" || !Object.hasOwn(files, name) || !Number.isSafeInteger(at) || at < 0 ||
        !Number.isSafeInteger(size) || size <= 0 || size > files[name].bytes - at) return false;
  }
  if (index.cuts === undefined) return true;
  if (!Array.isArray(index.cuts)) return false;
  let last = 0, offset = 0;
  for (const row of index.cuts) {
    if (!Array.isArray(row) || row.length !== 3 || !row.every(Number.isSafeInteger)) return false;
    const [end, to, crc] = row;
    if (end <= last || end > index.parts.length || to <= offset || to > index.stored || crc < 0 || crc > 0xffffffff) return false;
    last = end; offset = to;
  }
  return true;
}
/** Runs in a worker: a byte range of a file, unpacked. Without `plain` as it is. With `sizes`: a whole file, given in parts of these sizes as they come. */
function work() {
  // Ends a stream that was cut out of a longer one.
  const end = new Uint8Array([3, 0]);
  const me = self as unknown as Worker, leave = new AbortController();
  self.onmessage = async ({ data: { id, url, from, to, plain, sizes, left } }) => {
    if (left) { leave.abort(); return; }
    if (sizes) {
      let k = 0;
      try {
        const r = await fetch(url, { signal: leave.signal }); if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`); const count = new TransformStream<Uint8Array, Uint8Array>({ transform(c, to) { me.postMessage({ got: c.length, intro: true }); to.enqueue(c); } }), all = r.body.pipeThrough(count).pipeThrough(new DecompressionStream("deflate-raw") as ReadableWritablePair<Uint8Array, Uint8Array>).getReader(); let part = new Uint8Array(sizes[0]), at = 0;
        for (let c; !(c = await all.read()).done;) for (let i = 0; i < c.value.length;) { const n = Math.min(c.value.length - i, part.length - at); part.set(c.value.subarray(i, i + n), at); i += n; at += n; if (at === part.length) { me.postMessage({ part: k, b: part.buffer }, [part.buffer]); part = new Uint8Array(sizes[++k] ?? 0); at = 0; if (k === sizes.length) break; } }
      } catch (e) { if (!leave.signal.aborted) console.warn(e); }
      for (; k < sizes.length; k++) me.postMessage({ part: k }); return;
    }
    for (let tries = 0; ; tries++) try {
      /* A browser lets only one request at a time have a file in its cache. So each part has an address of its own. */ const r = await fetch(`${url}?${from}-${to - 1}`, { headers: { Range: `bytes=${from}-${to - 1}` } }); if (r.status !== 206) throw new Error(`${url}: ${r.status}`); let b = await r.arrayBuffer(); if (b.byteLength !== to - from) throw new Error(`${url}: ${b.byteLength} bytes of ${to - from}`); me.postMessage({ got: to - from });
      if (plain) { b = await new Response(new Blob([b, end]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer(); if (b.byteLength !== plain) throw new Error(`${url}: ${b.byteLength} bytes unpacked, not ${plain}`); }
      me.postMessage({ id, b }, [b]); return;
    } catch (e) { if (tries >= 3) { me.postMessage({ id, error: String(e) }); return; } await new Promise(d => setTimeout(d, 400 * 3 ** tries)); }
  };
}
const last = (n: number, at: (i: number) => number, x: number) => { let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (at(m) <= x) a = m; else b = m - 1; } return a; };

/** The files of a city: by name to read parts of, and the packs of meshes. */
export type Shelf = { base: string; open(name: string): ReadRange; pack(name: string): ReturnType<typeof loadPack>; /** The viewer goes elsewhere: what was on its way to where they began does not hold up the rest. */ leave(): void };
export async function shelf(base: string, packed: boolean, start = false, cache?: BlockCache): Promise<Shelf> {
  const at = packed ? await openPacked(base, start, cache) : undefined, own = at?.open, open = own ?? (name => openFile(`${base}/${name}.bin`)), packs = new Map<string, ReturnType<typeof loadPack>>();
  // The first step of a mesh is read by whoever measures it and then by the store: it comes once.
  const once = (read: ReadRange, firsts: Set<string>): ReadRange => { const had = new Map<string, ReturnType<ReadRange>>(); return (offset, bytes) => { const k = `${offset} ${bytes}`, h = had.get(k); if (h) { had.delete(k); return h; } const r = read(offset, bytes); if (firsts.delete(k)) had.set(k, r); return r; }; };
  const pack = async (name: string) => { const p = await loadPack(`${base}/${name}.json`); return own ? { ...p, read: once(own(name), new Set(p.index.meshes.map(m => `${m.offset} ${m.steps[0].bytes}`))) } : p; };
  return { base, open, pack: name => { let p = packs.get(name); if (!p) packs.set(name, p = pack(name)); return p; }, leave: () => at?.leave() };
}
/** Readers of the packed files under `base`, by name. Undefined where there are none. */
async function openPacked(base: string, start: boolean, cache?: BlockCache, workers = 3): Promise<{ open(name: string): ReadRange; leave(): void } | undefined> {
  const r = await fetch(`${base}/packed.json`).catch(() => undefined); if (!r?.ok) return undefined;
  const { files } = await r.json() as { files: Record<string, File> };
  const index = start ? await fetch(`${base}/start.json`).then(r => r.ok ? r.json() as Promise<Start> : undefined).catch(() => undefined) : undefined;
  const list = index && validOpening(index, files) ? index : undefined;
  // Kit and vehicle data shared by the starting streets can arrive together.
  const came: ((b?: ArrayBuffer) => void)[] = [], first = new Map<string, Early[]>();
  if (list) { fetched.start = list.stored; fetched.intro = 0; for (const [name, offset, bytes] of list.parts) { let l = first.get(name); if (!l) first.set(name, l = []); l.push({ offset, end: offset + bytes, left: bytes, data: new Promise(d => { came.push(d); }) }); } }
  const open = (get: Get) => (name: string): ReadRange => {
    const early = first.get(name), read = ranges(files, base, name, get);
    return async (offset, bytes) => {
      const i = early?.findIndex(e => e.offset <= offset && e.end >= offset + bytes) ?? -1, e = i < 0 ? undefined : early![i];
      // Each is asked for once, as a rule. What has been given out whole need not be kept here.
      if (e && bytes && (e.left -= bytes) <= 0) early!.splice(i, 1); const b0 = bytes ? await e?.data : undefined; return b0 ? new Uint8Array(b0, offset - e!.offset, bytes) : read(offset, bytes);
    };
  };
  if ((globalThis as any).ThreeRT) {
    let left = false;
    const get = cache ? capture(base, cache, unpacked) : unpacked;
    if (list) void opening(list, new URL(`${base}/start.z`, location.href).href, get, came, () => left, fetched);
    return { open: open(get), leave() { left = true; } };
  }
  const source = URL.createObjectURL(new Blob([`(${work})()`], { type: "text/javascript" })), wants = new Map<number, { done(b: ArrayBuffer): void; fail(e: Error): void }>(); let ids = 0;
  const pool = Array.from({ length: workers }, () => {
    const w = new Worker(source);
    w.onmessage = ({ data: { id, b, error, part, got, intro } }) => {
      if (got) { fetched.bytes += got; if (intro) fetched.intro += got; return; }
      if (part !== undefined) {
        came[part](b);
        if (part + 1 === came.length) fetched.start = 0;
        return;
      }
      const x = wants.get(id)!;
      wants.delete(id);
      if (b) x.done(b); else x.fail(new Error(error));
    };
    return w;
  });
  if (list) pool[0].postMessage({ url: new URL(`${base}/start.z`, location.href).href, sizes: list.parts.map(p => p[2]) });
  const get: Get = (url, from, to, packed) => new Promise((done, fail) => { const id = ids++; wants.set(id, { done, fail }); pool[id % workers].postMessage({ id, url, from, to, plain: packed?.bytes ?? 0 }); });
  return { leave: () => { if (list) pool[0].postMessage({ left: true }); }, open: open(get) };
}
/** Read independently compressed cuts. A native client never reads the final
 * DEFLATE terminator used by a full stream, so count only requested bytes.
 * A failed or skipped cut releases its readers to the ordinary range path. */
export async function opening(list: Start, url: string, read: Get, came: ((b?: ArrayBuffer) => void)[],
  left: () => boolean, progress: { start: number; intro: number }) {
  const cuts = list.cuts ?? [];
  progress.start = cuts.at(-1)?.[1] ?? 0;
  progress.intro = 0;
  let next = 0;
  async function lane() {
    while (next < cuts.length && !left()) {
      const k = next++, [end, to, crc] = cuts[k];
      const [at, from] = cuts[k - 1] ?? [0, 0];
      const parts = list.parts.slice(at, end);
      const bytes = parts.reduce((a, p) => a + p[2], 0);
      try {
        const b = await read(url, from, to, { bytes, crc: () => crc });
        if (b.byteLength !== bytes) throw new Error("Incomplete opening archive cut");
        progress.intro += to - from;
        let offset = 0;
        for (const [i, p] of parts.entries()) {
          came[at + i](b.slice(offset, offset + p[2]));
          offset += p[2];
        }
      } catch {
        for (let i = at; i < end; i++) came[i]();
      }
    }
  }
  await Promise.all([lane(), lane(), lane()]);
  for (let i = cuts[next - 1]?.[0] ?? 0; i < came.length; i++) came[i]();
  // If a cut failed, the counter cannot reach the original total. The
  // individual reads now contribute to the regular byte count instead.
  progress.start = 0;
}

/** Reads bytes `from` to `to` of a file. Where `packed` is given they are unpacked: what comes out has so many bytes, and this sum. */
export type Get = (url: string, from: number, to: number, packed?: { bytes: number; crc(): number }) => Promise<ArrayBuffer>;

/** Only the public, immutable archive under this generation. Save its
 * compressed ranges. Tables are small and already plain. A changed cut,
 * decoded size or checksum must never hit an older cut. */
export function capture(base: string, cache: BlockCache, read: Get): Get {
  return async (url, from, to, packed) => {
    if (cache.closed || !url.startsWith(base + "/")) return read(url, from, to, packed);
    const name = url.slice(base.length + 1), key = `${name}:${from}-${to}`;
    if (!packed) return cache.load(key, to - from, () => read(url, from, to));
    if (typeof DecompressionStream === "undefined") return read(url, from, to, packed);
    const crc = packed.crc();
    const expand = async (b: ArrayBuffer) => {
      const gzip = new Blob([BEFORE, b, after(crc, packed.bytes)]);
      const result = await new Response(gzip.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      if (result.byteLength !== packed.bytes) throw Error("Incomplete archive block");
      return result;
    };
    // Validate the compressed block before admitting it. The original
    // reader is also available on a host without a working local codec.
    let checked: ArrayBuffer | undefined, failedRead = false;
    try {
      const data = await cache.load(`${key}:${crc}:${packed.bytes}`, to - from, async () => {
        // A transport error already went through the reader's retries.
        const bytes = await read(url, from, to).catch(error => { failedRead = true; throw error; });
        checked = await expand(bytes);
        return bytes;
      });
      return checked ?? await expand(data);
    } catch (error) {
      if (failedRead) throw error;
      return read(url, from, to, packed);
    }
  };
}
/** A reader of one of the packed files. */
export function ranges(files: Record<string, File>, base: string, name: string, get: Get): ReadRange {
  const f = files[name]; if (!f) throw new Error(`${name} is not in packed.json`); const here = new URL(`${base}/`, globalThis.location?.href), url = new URL(`${f.in ?? "."}/${name}.z`, here).href, table = new URL(`${name}-table.bin`, here).href;
  /** The pieces of a page: where each begins, plain and packed, and its sum. And where the last one ends. */
  const pages = new Map<number, Promise<Float64Array>>(), page = (k: number) => { let p = pages.get(k); if (!p) { const n = Math.min(f.page, f.pieces - k * f.page), from = k * f.page * 12; pages.set(k, p = get(table, from, from + n * 12).then(b => { const l = new Uint32Array(b), at = new Float64Array(n * 3 + 3); [at[0], at[1]] = f.starts[k]; for (let i = 0; i < n; i++) { at[i * 3 + 3] = at[i * 3] + l[i * 3]; at[i * 3 + 4] = at[i * 3 + 1] + l[i * 3 + 1]; at[i * 3 + 2] = l[i * 3 + 2]; } return at; })); p.catch(() => pages.delete(k)); } return p; };
  const log = (globalThis as { READS?: unknown[] }).READS;
  return async (offset, bytes) => {
    if (!bytes) return new Uint8Array(0); log?.push([name, offset, bytes]); const end = offset + bytes, k0 = last(f.starts.length, i => f.starts[i][0], offset), k1 = last(f.starts.length, i => f.starts[i][0], end - 1), rows = await Promise.all(Array.from({ length: k1 - k0 + 1 }, (_, i) => page(k0 + i)));
    const place = (at: Float64Array, x: number) => last(at.length / 3 - 1, i => at[i * 3], x), one = rows[0], a = place(one, offset), z = rows[rows.length - 1], b = place(z, end - 1), first = one[a * 3];
    const crc = () => { let s = 0; rows.forEach((at, r) => { for (let i = r ? 0 : a, to = r === rows.length - 1 ? b : at.length / 3 - 2; i <= to; i++) s = joined(s, at[i * 3 + 2], at[i * 3 + 3] - at[i * 3]); }); return s; };
    return new Uint8Array(await get(url, one[a * 3 + 1], z[b * 3 + 4], { bytes: z[b * 3 + 3] - first, crc }), offset - first, bytes);
  };
}
/** A ThreeRT client has no workers, and its `fetch` knows no headers. It fetches on threads of its own, and there it also unpacks what
 *  the server says is packed. So the part that is wanted is in the address, and the answer is a file of gzip (web/worker.ts). */
const unpacked: Get = async (url, from, to, packed) => {
  for (let tries = 0; ; tries++) try {
    const r = await fetch(packed ? `${url}?gzip=${from}-${to - 1}-${packed.crc().toString(16)}-${packed.bytes}` : `${url}?part=${from}-${to - 1}`); if (r.status !== 200) throw new Error(`${url}: ${r.status}`);
    const b = await r.arrayBuffer(), want = packed?.bytes ?? to - from; if (b.byteLength !== want) throw new Error(`${url}: ${b.byteLength} bytes, not ${want}`); fetched.bytes += to - from; return b;
  } catch (e) { if (tries >= 3) throw e; await new Promise(d => setTimeout(d, 400 * 3 ** tries)); }
};
