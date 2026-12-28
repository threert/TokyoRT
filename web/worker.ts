// TokyoRT on Cloudflare Workers. The page and the program are static files (web/dist, built by tools/web.ts). The city comes
// out of the bucket `tokyort` under the same path, /city/<bake>/<file>: a bake never changes once it is there, so browsers keep
// what they have read of it. The program reads the large files in byte ranges, some hundred kilobytes at a time; those that it
// reads whole are stored as Brotli and sent as they are, the large ones are packed in pieces (tools/web-deflate.ts). The film is there too, under /film/: a static file cannot be that large.

interface Stored { size: number; httpEtag: string; httpMetadata?: { contentType?: string; contentEncoding?: string } }
interface Body extends Stored { body: ReadableStream<Uint8Array> }
/** The part of an R2 bucket that is used here. */
export interface Bucket { head(key: string): Promise<Stored | null>; get(key: string, options?: { range: { offset: number; length: number } }): Promise<Body | null> }
export interface Env { CITY: Bucket; ASSETS: { fetch(request: Request): Promise<Response> } }

const FILE = /^\/(city\/[0-9]+\/[a-z0-9-]+\.(?:bin|json|bc7|z)|film\/[a-z0-9-]+\.mp4)$/;
const cors = { "access-control-allow-origin": "*", "access-control-expose-headers": "ETag, Accept-Ranges, Content-Length, Content-Range" };

/** The one range that a request asks of a file of `size` bytes, both ends included. Undefined: all of it. */
export function rangeOf(header: string | null, size: number): [number, number] | "none" | undefined {
  const m = /^bytes=(\d*)-(\d*)$/i.exec(header?.trim() ?? ""); if (!m || (!m[1] && !m[2]) || (m[1] && m[2] && +m[1] > +m[2])) return undefined;
  const from = m[1] ? +m[1] : Math.max(0, size - +m[2]), to = m[1] && m[2] ? Math.min(size - 1, +m[2]) : size - 1; return from <= to ? [from, to] : "none";
}
const missing = () => new Response("Not found\n", { status: 404, headers: { ...cors, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

async function city(q: Request, env: Env, key: string): Promise<Response> {
  const asked = q.method === "GET" ? q.headers.get("range") : null, exact = /^bytes=(\d+)-(\d+)$/.exec(asked ?? "");
  // Nearly every request names both ends: that needs no look at the file before.
  let head: Stored | null = null, range: [number, number] | undefined, found: Body | null = null;
  if (exact && +exact[1] <= +exact[2]) { found = await env.CITY.get(key, { range: { offset: +exact[1], length: +exact[2] - +exact[1] + 1 } }).catch(() => null); if (found) range = [+exact[1], Math.min(+exact[2], found.size - 1)]; }
  if (!found) {
    head = await env.CITY.head(key); if (!head) return missing(); const r = head.httpMetadata?.contentEncoding ? undefined : rangeOf(asked, head.size);
    if (r === "none") return new Response(null, { status: 416, headers: { ...cors, "content-range": `bytes */${head.size}`, "cache-control": "no-store" } });
    range = r;
  }
  const headers = new Headers({ ...cors, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" }), o = (found ?? head)!; headers.set("etag", o.httpEtag);
  if (!range && q.headers.get("if-none-match")?.includes(o.httpEtag)) return new Response(null, { status: 304, headers });
  if (q.method === "GET" && !found) { found = range ? await env.CITY.get(key, { range: { offset: range[0], length: range[1] - range[0] + 1 } }) : await env.CITY.get(key); if (!found) return missing(); }
  headers.set("content-type", o.httpMetadata?.contentType ?? "application/octet-stream"); const encoding = o.httpMetadata?.contentEncoding; if (encoding) headers.set("content-encoding", encoding); else headers.set("accept-ranges", "bytes");
  if (range) headers.set("content-range", `bytes ${range[0]}-${range[1]}/${o.size}`); headers.set("content-length", String(range ? range[1] - range[0] + 1 : o.size));
  return new Response(found?.body ?? null, { status: range ? 206 : 200, headers, encodeBody: "manual" } as ResponseInit);
}

export default {
  async fetch(q: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(q.url), key = FILE.exec(pathname)?.[1];
    if (q.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, "access-control-allow-methods": "GET, HEAD, OPTIONS", "access-control-allow-headers": "Range", "access-control-max-age": "86400" } });
    if (q.method !== "GET" && q.method !== "HEAD") return new Response("Method not allowed\n", { status: 405, headers: { ...cors, allow: "GET, HEAD, OPTIONS" } });
    return key ? city(q, env, key) : /^\/(city|film)\//.test(pathname) ? missing() : env.ASSETS.fetch(q);
  },
};
