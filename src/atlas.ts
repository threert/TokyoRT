import type { BlockCache } from "@threert/three/content";

/** Native textures and survey grids can exceed a single response's memory budget. Each
 * part is a separate Brotli response. Only its decoded bytes count here. */
export type FileParts = { span: number; sizes: Record<string, number> };
export type AtlasParts = FileParts;
export const ASTC = "astc-v1.json";
export type AstcParts = AtlasParts & { source: Record<string, string>; digest: Record<string, string> };
export const astcFiles = ["layers-a-astc.bin", "signs-astc.bin"] as const;

/** Older archives need only their existing packed and plain representations.
 * The optional index can select two known files, never supply a URL. */
export function validAstc(value: unknown): value is AstcParts {
  const index = value as AstcParts | null;
  if (!index || index.span !== 8 * 2 ** 20 || !index.sizes ||
      Object.keys(index.sizes).length !== astcFiles.length) return false;
  const sha = (s: unknown) => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
  return astcFiles.every(key => {
    const n = index.sizes[key];
    return Number.isSafeInteger(n) && n > 0 && n <= 1024 ** 3 && n % 16 === 0 &&
      sha(index.source?.[key]) && sha(index.digest?.[key]);
  });
}

export async function mobileAtlas(base: string, bc7: boolean, astc: boolean, get = fetch) {
  if (bc7 || !astc) return;
  try {
    const response = await get(base + "/" + ASTC);
    if (!response.ok) return;
    const index: unknown = await response.json();
    if (validAstc(index)) return index;
  } catch { /* The normal RGBA files are always available separately. */ }
}

export function atlasFormat(name: string, packed: boolean, bc7: boolean, bytes: number, mobile?: AstcParts) {
  if (!packed) return "rgba";
  if (bc7) return "bc7";
  return mobile?.sizes[name + "-astc.bin"] === bytes ? "astc" : "rgba";
}

export const atlasProgress = { completed: 0, total: 0 };
export const atlasPart = (file: string, i: number) => file.replace(/\.(bc7|bin)$/, "-" + i + ".$1");

export async function readParts(url: string, layout: FileParts, expected: number, get = fetch, cache?: BlockCache) {
  return planParts(url, layout, expected, get, cache)();
}

/** Include every planned byte before the first staged upload. Do not allocate
 * the backing array or start any requests until the reader runs. */
export function planParts(url: string, layout: FileParts, expected: number, get = fetch, cache?: BlockCache) {
  const key = url.slice(url.lastIndexOf("/") + 1);
  const { span, sizes } = layout;
  if (!Number.isSafeInteger(span) || span < 1 || !Number.isSafeInteger(expected) || expected < 1 ||
      expected > 1024 ** 3 || sizes[key] !== expected || Math.ceil(expected / span) > 1024) {
    throw new Error("Invalid file layout for " + key);
  }
  atlasProgress.total += expected;
  return () => loadParts(url, key, span, expected, get, cache);
}

async function loadParts(url: string, key: string, span: number, expected: number, get: typeof fetch, cache?: BlockCache) {
  const data = new Uint8Array(expected);
  let next = 0, stopped = false;
  async function lane() {
    while (!stopped && next < expected) {
      const at = next;
      next += span;
      const path = atlasPart(url, at / span), size = Math.min(span, expected - at);
      // Keep the other parts in place across a timeout or truncated response. A missing
      // file or a larger part belongs to a different publication and cannot heal here.
      for (let attempt = 0; !stopped; attempt++) {
        let retry = true;
        try {
          const read = async () => {
            const r = await get(path);
            if (!r.ok) {
              retry = r.status === 408 || r.status === 429 || r.status >= 500;
              throw new Error("Cannot read " + path + " (" + r.status + ")");
            }
            return r.arrayBuffer();
          };
          const b = new Uint8Array(await (cache ? cache.load(key + ":" + at, size, read) : read()));
          if (stopped) return;
          retry = b.byteLength < size;
          if (b.byteLength !== size) throw new Error("Incomplete file " + path);
          data.set(b, at);
          atlasProgress.completed += size;
          break;
        } catch (e) {
          if (!retry || attempt >= 2) { stopped = true; throw e; }
          await new Promise(resolve => setTimeout(resolve, 400 * 3 ** attempt));
        }
      }
    }
  }
  await Promise.all([lane(), lane()]);
  return data;
}

export const readAtlas = readParts;

export function atlasBytes(size: number, layers: number, packed: boolean) {
  if (!packed) return size * size * 4 * layers;
  let n = 0;
  for (let s = size; s >= 4; s /= 2) n += s * s * layers;
  return n;
}
