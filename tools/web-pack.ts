// node tools/web-pack.ts <city> <out> [--without tesla,crown]: what a browser needs of a baked city besides the large files,
// which it reads in ranges as they are (index, near, far, side, afar, whole, kit). What it reads whole becomes small: pictures of half the
// size as BC7, and of a quarter plain for devices without that; everything as Brotli, which the site sends as it is stored.
// Vehicles whose model may not be passed on are left out, with their picture. Writes <out>/<name>, and list.json: size and type of each.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { constants, brotliCompress } from "node:zlib";
import { promisify } from "node:util";
import { bc7, unpack } from "../bake/bc7.ts";

const args = process.argv.slice(2), k = args.indexOf("--without"), without = new Set(k < 0 ? [] : args.splice(k, 2)[1].split(",")), [city, out] = args;
if (!out) throw new Error("node tools/web-pack.ts <city> <out> [--without <vehicle>,…]");
mkdirSync(out, { recursive: true });
const read = (name: string) => readFileSync(join(city, name)), json = (name: string) => JSON.parse(read(name).toString()), pack = promisify(brotliCompress), list: Record<string, { bytes: number; stored: number; type: string; br: boolean }> = {}, jobs: Promise<void>[] = [];
const type = (name: string) => name.endsWith(".json") ? "application/json" : name.endsWith(".md") ? "text/plain" : "application/octet-stream";
/** A file that is read whole. */
function whole(name: string, data: Uint8Array | object) {
  const raw = data instanceof Uint8Array ? data : Buffer.from(JSON.stringify(data));
  jobs.push(pack(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: raw.length > 2e7 ? 9 : 10, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }).then(b => { writeFileSync(join(out, name), b); list[name] = { bytes: raw.length, stored: b.length, type: type(name), br: true }; }));
}
const notice = "ROCKETBOX-LICENSE.md";
if (existsSync(join(city, notice))) whole(notice, read(notice));
/** Pictures of `size` pixels, RGBA, one after the other, each of half the size. */
function half(a: Uint8Array, size: number, count: number): Uint8Array {
  const n = size / 2, one = size * size * 4, o = new Uint8Array(count * n * n * 4); if (a.length !== count * one) throw new Error(`${a.length} bytes are not ${count} pictures of ${size}`);
  for (let l = 0; l < count; l++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = l * one + (y * 2 * size + x * 2) * 4, to = (l * n * n + y * n + x) * 4; for (let c = 0; c < 4; c++) o[to + c] = (a[i + c] + a[i + 4 + c] + a[i + size * 4 + c] + a[i + size * 4 + 4 + c] + 2) >> 2; }
  return o;
}

// A page has to know before it goes somewhere whether there is a street to stand in, or a city to be seen from the air only.
const world = json("world.json"), index = read("index.bin"); world.detail = world.quarters.flatMap((q: any) => q.at ? JSON.parse(index.subarray(q.at[0], q.at[0] + q.at[1]).toString()).cells.flatMap((c: any) => [c.x, c.z]) : []); whole("world.json", world);
if (world.towers === 1) {
  whole("towers.json", json("towers.json"));
  whole("towers-rooms.bin", read("towers-rooms.bin"));
}
// The height of the ground to a centimetre: that packs to a third of what the numbers as they are do.
const net = json("net.json"), high = read("terrain.bin"), metres = new Float32Array(high.buffer.slice(high.byteOffset, high.byteOffset + high.length)), least = metres.reduce((a, b) => Math.min(a, b)); if (metres.length !== net.terrain.w * net.terrain.h) throw new Error("terrain.bin is not in metres");
net.terrain.min = least; net.terrain.max = least + 655.35; whole("net.json", net); whole("terrain.bin", new Uint8Array(Uint16Array.from(metres, v => Math.round((v - least) * 100)).buffer));
for (const name of ["kit.json", "screens.json", "flow.json", "walk.bin", "tops.bin", "ground.bin", "horizon.bin", "flow.bin"]) whole(name, name.endsWith(".json") ? json(name) : read(name));
const layers = json("layers.json"), signs = json("signs.json"), n = layers.layers.length;
for (const [name, count, packed] of [["layers-a", n, layers.packed?.includes("a")], ["layers-b", n, layers.packed?.includes("b")], ["signs", signs.layers, signs.packed]] as const) {
  const size = name === "signs" ? signs.size : layers.size, small = packed ? read(`${name}.bc7`).subarray(size * size * count) : (await bc7(half(read(`${name}.bin`), size, count), size / 2, count)).bin, at = (size / 2) ** 2 * count;
  // Without the largest of its sizes it is a quarter as much: with that the picture begins.
  whole(`${name}.bc7`, small); whole(`${name}-small.bc7`, small.subarray(at)); whole(`${name}.bin`, unpack(small.subarray(at, at + at / 4), size / 4, count));
}
whole("layers.json", { ...layers, size: layers.size / 2, plain: layers.size / 4, packed: ["a", "b"] }); whole("signs.json", { ...signs, size: signs.size / 2, plain: signs.size / 4, packed: true });

// What moves, without some of it. People whose colours are on their corners need no picture.
const movers = json("movers.json"), all = read("movers.bin"), kept = movers.meshes.filter((m: any) => !without.has(m.name.split(".")[1])), user = movers.user, plain = user.people.every((p: any) => p.plain), size = plain ? 4 : user.size, bytes = user.people.length * size * size * 4; let at = 0;
const parts = kept.map((m: any) => { const p = all.subarray(m.offset, m.offset + m.bytes); m.offset = at; at += p.length; return p; }), bin = Buffer.concat(parts);
for (const c of without) delete user.cars[c]; if (without.has("crown")) delete user.paint; const picture = !user.paint; if (!picture) throw new Error("the car's picture stays only at the full size");
writeFileSync(join(out, "movers.bin"), bin); list["movers.bin"] = { bytes: bin.length, stored: bin.length, type: type("movers.bin"), br: false };
whole("movers.json", { ...movers, meshes: kept, user: { ...user, size } }); for (const f of ["folk-a.bin", "folk-b.bin"]) whole(f, plain ? new Uint8Array(bytes).fill(128) : read(f).subarray(0, bytes));
await Promise.all(jobs); writeFileSync(join(out, "list.json"), JSON.stringify(list, null, 1));
for (const [f, l] of Object.entries(list).sort((a, b) => b[1].stored - a[1].stored)) console.log(`${(l.stored / 1e6).toFixed(2).padStart(8)} of ${(l.bytes / 1e6).toFixed(2).padStart(7)} MB  ${f}`);
console.log(`read whole at the start: ${(Object.entries(list).filter(([f, l]) => l.br && !(/^(layers|signs).*\.bin$/.test(f))).reduce((s, [, l]) => s + l.stored, 0) / 1e6).toFixed(1)} MB; left out: ${[...without].join(", ") || "nothing"}`);
