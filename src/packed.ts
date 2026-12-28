// The large files of the city as a site gives them (tools/web-deflate.ts): packed to a third, in pieces that begin wherever a
// read may. Workers fetch and unpack, so that neither takes time from the picture. Where there is no packed.json the files
// are read as they were baked.
import { openFile, type ReadRange } from "@threert/three/streaming";
import { loadPack } from "@threert/three/virtual";

type File = { bytes: number; pieces: number; /** Where the lengths of the pieces are, plain and packed. */ table: number; page: number; /** Where every `page`th piece begins. */ starts: [plain: number, packed: number][] };
/** Bytes that workers have fetched so far, and how many there are to come before the first picture, as far as that is known. */
export const fetched = { bytes: 0, start: 0 };
type Start = { /** Bytes to fetch. */ stored: number; parts: [name: string, offset: number, bytes: number][] };
/** Runs in a worker: a byte range of a file, unpacked. Without `plain` as it is. With `sizes`: a whole file, given in parts of these sizes as they come. */
function work() {
  // Ends a stream that was cut out of a longer one.
  const end = new Uint8Array([3, 0]);
  const me = self as unknown as Worker;
  self.onmessage = async ({ data: { id, url, from, to, plain, sizes } }) => {
    if (sizes) {
      let k = 0;
      try {
        const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`); const count = new TransformStream<Uint8Array, Uint8Array>({ transform(c, to) { me.postMessage({ got: c.length }); to.enqueue(c); } }), all = r.body.pipeThrough(count).pipeThrough(new DecompressionStream("deflate-raw") as ReadableWritablePair<Uint8Array, Uint8Array>).getReader(); let part = new Uint8Array(sizes[0]), at = 0;
        for (let c; !(c = await all.read()).done;) for (let i = 0; i < c.value.length;) { const n = Math.min(c.value.length - i, part.length - at); part.set(c.value.subarray(i, i + n), at); i += n; at += n; if (at === part.length) { me.postMessage({ part: k, b: part.buffer }, [part.buffer]); part = new Uint8Array(sizes[++k] ?? 0); at = 0; if (k === sizes.length) break; } }
      } catch (e) { console.warn(e); }
      for (; k < sizes.length; k++) me.postMessage({ part: k }); return;
    }
    for (let tries = 0; ; tries++) try {
      const r = await fetch(url, { headers: { Range: `bytes=${from}-${to - 1}` } }); if (r.status !== 206) throw new Error(`${url}: ${r.status}`); let b = await r.arrayBuffer(); if (b.byteLength !== to - from) throw new Error(`${url}: ${b.byteLength} bytes of ${to - from}`); me.postMessage({ got: to - from });
      if (plain) { b = await new Response(new Blob([b, end]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer(); if (b.byteLength !== plain) throw new Error(`${url}: ${b.byteLength} bytes unpacked, not ${plain}`); }
      me.postMessage({ id, b }, [b]); return;
    } catch (e) { if (tries >= 3) { me.postMessage({ id, error: String(e) }); return; } await new Promise(d => setTimeout(d, 400 * 3 ** tries)); }
  };
}
const last = (n: number, at: (i: number) => number, x: number) => { let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (at(m) <= x) a = m; else b = m - 1; } return a; };

/** The files of a city: by name to read parts of, and the packs of meshes. */
export type Shelf = { base: string; open(name: string): ReadRange; pack(name: string): ReturnType<typeof loadPack> };
export async function shelf(base: string, packed: boolean, start = false): Promise<Shelf> {
  const own = packed ? await openPacked(base, start) : undefined, open = own ?? (name => openFile(`${base}/${name}.bin`));
  return { base, open, pack: async name => { const p = await loadPack(`${base}/${name}.json`); return own ? { ...p, read: own(name) } : p; } };
}
/** Readers of the packed files under `base`, by name. Undefined where there are none. */
async function openPacked(base: string, start: boolean, workers = 3): Promise<((name: string) => ReadRange) | undefined> {
  const r = await fetch(`${base}/packed.json`).catch(() => undefined); if (!r?.ok) return undefined;
  const { files } = await r.json() as { files: Record<string, File> }, source = URL.createObjectURL(new Blob([`(${work})()`], { type: "text/javascript" })), wants = new Map<number, { done(b: ArrayBuffer): void; fail(e: Error): void }>(); let ids = 0;
  const pool = Array.from({ length: workers }, () => { const w = new Worker(source); w.onmessage = ({ data: { id, b, error, part, got } }) => { if (got) { fetched.bytes += got; return; } if (part !== undefined) { came[part](b); return; } const x = wants.get(id)!; wants.delete(id); if (b) x.done(b); else x.fail(new Error(error)); }; return w; });
  // What everybody needs who begins at the usual place comes in one stream, in the order in which it is asked for: hundreds of small reads would wait for each other.
  const came: ((b?: ArrayBuffer) => void)[] = [], first = new Map<string, { offset: number; end: number; /** Bytes that nobody has asked for yet. */ left: number; data: Promise<ArrayBuffer | undefined> }[]>();
  const list = start ? await fetch(`${base}/start.json`).then(r => r.ok ? r.json() as Promise<Start> : undefined).catch(() => undefined) : undefined;
  if (list) { fetched.start = list.stored; for (const [name, offset, bytes] of list.parts) { let l = first.get(name); if (!l) first.set(name, l = []); l.push({ offset, end: offset + bytes, left: bytes, data: new Promise(d => { came.push(d); }) }); } pool[0].postMessage({ url: new URL(`${base}/start.z`, location.href).href, sizes: list.parts.map(p => p[2]) }); }
  const get = (url: string, from: number, to: number, plain = 0) => new Promise<ArrayBuffer>((done, fail) => { const id = ids++; wants.set(id, { done, fail }); pool[id % workers].postMessage({ id, url, from, to, plain }); });
  return name => {
    const f = files[name], url = new URL(`${base}/${name}.z`, location.href).href; if (!f) throw new Error(`${name} is not in packed.json`);
    /** Where the pieces of a page begin, plain and packed, and where the last one ends. */
    const pages = new Map<number, Promise<Float64Array>>(), page = (k: number) => { let p = pages.get(k); if (!p) { const n = Math.min(f.page, f.pieces - k * f.page), from = f.table + k * f.page * 8; pages.set(k, p = get(url, from, from + n * 8).then(b => { const l = new Uint32Array(b), at = new Float64Array(n * 2 + 2); [at[0], at[1]] = f.starts[k]; for (let i = 0; i < n * 2; i++) at[i + 2] = at[i] + l[i]; return at; })); p.catch(() => pages.delete(k)); } return p; };
    /** The piece that holds a byte: from where to where it goes, plain and packed. */
    const find = async (x: number) => { const k = last(f.starts.length, i => f.starts[i][0], x), at = await page(k), i = last(at.length / 2 - 1, i => at[i * 2], x) * 2; return at.subarray(i, i + 4); };
    const early = first.get(name), log = (globalThis as { READS?: unknown[] }).READS;
    return async (offset, bytes) => {
      if (!bytes) return new Uint8Array(0); log?.push([name, offset, bytes]);
      const i = early?.findIndex(e => e.offset <= offset && e.end >= offset + bytes) ?? -1, e = i < 0 ? undefined : early![i];
      // Each is asked for once, as a rule. What has been given out whole need not be kept here.
      if (e && (e.left -= bytes) <= 0) early!.splice(i, 1); const b0 = await e?.data; if (b0) return new Uint8Array(b0, offset - e!.offset, bytes);
      const [a, b] = await Promise.all([find(offset), find(offset + bytes - 1)]); return new Uint8Array(await get(url, a[1], b[3], b[2] - a[0]), offset - a[0], bytes);
    };
  };
}
