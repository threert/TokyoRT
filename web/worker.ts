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
/** The package for the app, whose files have to arrive byte for byte: the app compares their sums. */
const PACKAGE = /^\/threert\//;
/** The static files answer the name of the page with a redirect to its folder: the page itself is given instead. And Cloudflare puts its
 *  script for statistics into every page that it takes for one, unless the answer forbids changes. */
async function packaged(q: Request, env: Env, pathname: string): Promise<Response> {
  const r = await env.ASSETS.fetch(pathname.endsWith("/index.html") ? new Request(new URL("./", q.url), q) : q), headers = new Headers(r.headers);
  headers.set("cache-control", "no-cache, must-revalidate, no-transform"); for (const [k, v] of Object.entries(cors)) headers.set(k, v); return new Response(r.body, { status: r.status, headers });
}
const cors = { "access-control-allow-origin": "*", "access-control-expose-headers": "ETag, Accept-Ranges, Content-Length, Content-Range" };

/** The one range that a request asks of a file of `size` bytes, both ends included. Undefined: all of it. */
export function rangeOf(header: string | null, size: number): [number, number] | "none" | undefined {
  const m = /^bytes=(\d*)-(\d*)$/i.exec(header?.trim() ?? ""); if (!m || (!m[1] && !m[2]) || (m[1] && m[2] && +m[1] > +m[2])) return undefined;
  const from = m[1] ? +m[1] : Math.max(0, size - +m[2]), to = m[1] && m[2] ? Math.min(size - 1, +m[2]) : size - 1; return from <= to ? [from, to] : "none";
}
const missing = () => new Response("Not found\n", { status: 404, headers: { ...cors, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

/** Where the parts of files that somebody has read before are, near to those who read them: from there one comes in a tenth of the time. */
const near = () => (caches as unknown as { default: Cache }).default;

async function city(q: Request, env: Env, key: string, later: (p: Promise<unknown>) => void): Promise<Response> {
  const asked = q.method === "GET" ? q.headers.get("range") : null, exact = /^bytes=(\d+)-(\d+)$/.exec(asked ?? "");
  // What is kept there are whole answers, one for each part.
  const part = exact && +exact[1] <= +exact[2] && +exact[2] - +exact[1] < 32e6 ? new URL(`/${key}?${exact[1]}-${exact[2]}`, q.url).href : undefined, kept = part && await near().match(part).catch(() => undefined);
  if (kept) { const headers = new Headers(kept.headers); headers.set("content-range", headers.get("x-range")!); headers.delete("x-range"); headers.set("x-from", "near"); return new Response(kept.body, { status: 206, headers }); }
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
  let body = found?.body ?? null;
  if (body && range && part) { const [one, two] = body.tee(), keep = new Headers(headers); keep.set("x-range", keep.get("content-range")!); keep.delete("content-range"); body = one; later(near().put(part, new Response(two, { headers: keep })).catch(() => undefined)); }
  return new Response(body, { status: range ? 206 : 200, headers, encodeBody: "manual" } as ResponseInit);
}

/** What stands before and after a stream of DEFLATE in a file of gzip. The stream was cut out of a longer one: the first two bytes of the end close it. */
const BEFORE = Uint8Array.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 255]), after = (crc: number, bytes: number) => { const b = new Uint8Array(10), v = new DataView(b.buffer); b[0] = 3; v.setUint32(2, crc, true); v.setUint32(6, bytes % 2 ** 32, true); return b; };
/** For a client whose `fetch` knows no headers and which has nothing to unpack with, but unpacks what comes encoded (src/packed.ts):
 *  ?part=<from>-<to> gives these bytes of a file, ?gzip=<from>-<to>-<crc>-<bytes> gives a part of a packed one as gzip. What the part
 *  unpacks to has that sum and so many bytes: the client knows them, here nobody has to look. */
async function part(q: Request, env: Env, key: string, [, how, from, to, crc, bytes]: RegExpExecArray, later: (p: Promise<unknown>) => void): Promise<Response> {
  const r = await city(new Request(q.url, { headers: { range: `bytes=${from}-${to}` } }), env, key, later); if (r.status !== 206 || !r.body) return r.status === 206 ? missing() : r;
  const headers = new Headers(r.headers), length = Number(headers.get("content-length")); for (const h of ["content-range", "accept-ranges", "etag"]) headers.delete(h); if (how === "part") return new Response(r.body, { status: 200, headers });
  const end = after(parseInt(crc, 16), Number(bytes)), { readable, writable } = new (globalThis as any).FixedLengthStream(BEFORE.length + length + end.length) as TransformStream<Uint8Array, Uint8Array>;
  later((async () => { let w = writable.getWriter(); await w.write(BEFORE); w.releaseLock(); await r.body!.pipeTo(writable, { preventClose: true }); w = writable.getWriter(); await w.write(end); await w.close(); })().catch(() => undefined));
  headers.set("content-encoding", "gzip"); headers.set("content-length", String(BEFORE.length + length + end.length)); return new Response(readable, { status: 200, headers, encodeBody: "manual" } as ResponseInit);
}

export default {
  async fetch(q: Request, env: Env, context: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
    const { pathname, search } = new URL(q.url), key = FILE.exec(pathname)?.[1], some = q.method === "GET" && key ? /^\?(part|gzip)=(\d+)-(\d+)(?:-([0-9a-f]{1,8})-(\d+))?$/.exec(search) : null;
    if (q.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, "access-control-allow-methods": "GET, HEAD, OPTIONS", "access-control-allow-headers": "Range", "access-control-max-age": "86400" } });
    if (q.method !== "GET" && q.method !== "HEAD") return new Response("Method not allowed\n", { status: 405, headers: { ...cors, allow: "GET, HEAD, OPTIONS" } });
    return key ? some ? part(q, env, key, some, p => context.waitUntil(p)) : city(q, env, key, p => context.waitUntil(p)) : /^\/(city|film)\//.test(pathname) ? missing() : PACKAGE.test(pathname) ? packaged(q, env, pathname) : env.ASSETS.fetch(q);
  },
};
