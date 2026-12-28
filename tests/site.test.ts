// What the site gives out: parts of packed files, to browsers in ranges and to clients as gzip.
import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import test from "node:test"; import { constants, crc32, deflateRawSync, gunzipSync, inflateRawSync } from "node:zlib";
import { joined } from "../src/crc.ts"; import { ranges, type Get } from "../src/packed.ts"; import { PAGE, page } from "../tools/page.ts"; import worker, { rangeOf, type Bucket } from "../web/worker.ts";

const bytes = (n: number, seed: number) => Uint8Array.from({ length: n }, (_, i) => (Math.sin(i * 0.013 * seed) * 60 + (i * seed) % 7) & 255);
const lengths = Array.from({ length: 70 }, (_, i) => 1 + (i * 7919) % 4000), plain = bytes(lengths.reduce((a, b) => a + b, 0), 3), GROUP = 16;
/** A file as tools/web-deflate.ts makes it. */
function pack() {
  const out: Buffer[] = [], table = new Uint32Array(lengths.length * 3), starts: [number, number][] = []; let at = 0, packed = 0;
  lengths.forEach((n, i) => { const p = plain.subarray(at, at + n), b = deflateRawSync(p, { finishFlush: constants.Z_FULL_FLUSH }); if (i % GROUP === 0) starts.push([at, packed]); table.set([n, b.length, crc32(p)], i * 3); out.push(b); at += n; packed += b.length; });
  return { z: new Uint8Array(Buffer.concat(out)), table: new Uint8Array(table.buffer), files: { far: { bytes: plain.length, pieces: lengths.length, page: GROUP, starts } } };
}
const { z, table, files } = pack(), store: Record<string, Uint8Array> = { "city/3/far.z": z, "city/3/far-table.bin": table }, cut = (b: Uint8Array) => new Response(new Uint8Array(b)).body!;
const CITY: Bucket = { head: async k => store[k] ? { size: store[k].length, httpEtag: '"a"' } : null, get: async (k, o) => { const b = store[k]; if (!b) return null; const { offset = 0, length = b.length } = o?.range ?? {}; if (offset >= b.length) throw new Error("the range is not in the file"); return { size: b.length, httpEtag: '"a"', body: cut(b.subarray(offset, offset + length)) }; } };
Object.assign(globalThis, { caches: { default: { match: async () => undefined, put: async () => {} } }, FixedLengthStream: class { constructor() { return new TransformStream(); } } });
const site = (path: string, headers = {}) => worker.fetch(new Request(`https://x.test/${path}`, { headers }), { CITY, ASSETS: { fetch: async () => new Response("page") } }, { waitUntil: () => {} });

test("sums of pieces make the sum of all", () => { for (const n of [0, 1, 8, 777, plain.length - 1]) assert.equal(joined(crc32(plain.subarray(0, n)), crc32(plain.subarray(n)), plain.length - n), crc32(plain)); });
const browser: Get = async (url, from, to, packed) => { const r = await site(new URL(url).pathname.slice(1), { range: `bytes=${from}-${to - 1}` }); assert.equal(r.status, 206); const b = Buffer.from(await r.arrayBuffer()); return new Uint8Array(packed ? inflateRawSync(b, { finishFlush: constants.Z_SYNC_FLUSH }) : b).buffer; };
/** A client only unpacks what is a whole and good file of gzip. */
const client: Get = async (url, from, to, packed) => { const r = await site(new URL(url).pathname.slice(1) + (packed ? `?gzip=${from}-${to - 1}-${packed.crc().toString(16)}-${packed.bytes}` : `?part=${from}-${to - 1}`)); assert.equal(r.status, 200); assert.equal(r.headers.get("content-encoding"), packed ? "gzip" : null); const b = Buffer.from(await r.arrayBuffer()); assert.equal(b.length, Number(r.headers.get("content-length"))); return new Uint8Array(packed ? gunzipSync(b) : b).buffer; };
for (const [name, get] of Object.entries({ browser, client })) test(`a ${name} reads any part of a packed file`, async () => {
  const read = ranges(files, "https://x.test/city/3", "far", get); let at = 0; const begins = lengths.map(n => (at += n) - n);
  for (const [a, b] of [[0, 1], [3, 9], [14, 18], [15, 50], [0, 70], [69, 70]]) { const from = begins[a], to = b === 70 ? plain.length : begins[b]; assert.deepEqual(await read(from, to - from), plain.slice(from, to)); }
  assert.deepEqual(await read(begins[20] + 5, 900), plain.slice(begins[20] + 5, begins[20] + 905)); assert.equal((await read(7, 0)).length, 0);
});
test("what is asked for wrongly", async () => { assert.equal((await site("city/3/no.z?part=0-9")).status, 404); assert.equal((await site(`city/3/far.z?part=${z.length}-${z.length + 9}`)).status, 416); assert.deepEqual(rangeOf("bytes=5-", 10), [5, 9]); assert.deepEqual(rangeOf("bytes=-3", 10), [7, 9]); assert.equal(rangeOf("bytes=20-30", 10), "none"); assert.equal(rangeOf("bytes=7-3", 10), undefined); });
test("the files of the package come as they are: no redirect, nothing put into them", async () => {
  const asked: string[] = [], ASSETS = { fetch: async (q: Request) => { const { pathname } = new URL(q.url); asked.push(pathname); return pathname.endsWith("/index.html") ? new Response(null, { status: 307, headers: { location: "./" } }) : new Response("page"); } };
  const get = (path: string) => worker.fetch(new Request(`https://x.test${path}`), { CITY, ASSETS }, { waitUntil: () => {} });
  for (const f of ["index.html", "game.js"]) { const r = await get(`/threert/v1/${f}`); assert.equal(r.status, 200); assert.match(r.headers.get("cache-control")!, /no-transform/); }
  assert.deepEqual(asked, ["/threert/v1/", "/threert/v1/game.js"]);
});
test("the page for the app is made from that for a browser", () => assert.equal(readFileSync(PAGE, "utf8").replaceAll("\r\n", "\n"), page(), "run: node tools/web.ts page"));
