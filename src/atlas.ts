/** Full native textures can exceed a single response's memory budget. Each
 * part is a separate Brotli response. Only its decoded bytes count here. */
export type AtlasParts = { span: number; sizes: Record<string, number> };
export const atlasProgress = { completed: 0, total: 0 };
export const atlasPart = (file: string, i: number) => file.replace(/\.(bc7|bin)$/, "-" + i + ".$1");

export async function readAtlas(url: string, layout: AtlasParts, expected: number, get = fetch) {
  const key = url.slice(url.lastIndexOf("/") + 1);
  const { span, sizes } = layout;
  if (!Number.isSafeInteger(span) || span < 1 || !Number.isSafeInteger(expected) || expected < 1 ||
      expected > 1024 ** 3 || sizes[key] !== expected || Math.ceil(expected / span) > 1024) {
    throw new Error("Invalid texture layout for " + key);
  }
  atlasProgress.total += expected;
  const data = new Uint8Array(expected);
  let next = 0, stopped = false;
  async function lane() {
    while (!stopped && next < expected) {
      const at = next;
      next += span;
      const path = atlasPart(url, at / span), size = Math.min(span, expected - at);
      // Keep the other parts in place across a timeout or truncated response. A missing
      // file or a larger texture belongs to a different publication and cannot heal here.
      for (let attempt = 0; !stopped; attempt++) {
        let retry = true;
        try {
          const r = await get(path);
          if (!r.ok) {
            retry = r.status === 408 || r.status === 429 || r.status >= 500;
            throw new Error("Cannot read " + path + " (" + r.status + ")");
          }
          const b = new Uint8Array(await r.arrayBuffer());
          if (stopped) return;
          retry = b.byteLength < size;
          if (b.byteLength !== size) throw new Error("Incomplete texture " + path);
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

export function atlasBytes(size: number, layers: number, packed: boolean) {
  if (!packed) return size * size * 4 * layers;
  let n = 0;
  for (let s = size; s >= 4; s /= 2) n += s * s * layers;
  return n;
}
