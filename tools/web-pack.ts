// Native client archive for remote play. --native retains every original mip
// in independent responses. The legacy profile is for older packages only.
// node tools/web-pack.ts --native <city> <out> [--without tesla,crown]
// Ship only redistributable assets. Pair this output with web-deflate.ts.
import { atlasBytes, atlasPart, type FileParts } from "../src/atlas.ts";
import { packWalk, terrainSamples } from "../src/survey.ts";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { constants, brotliCompress } from "node:zlib";
import { promisify } from "node:util";
import { bc7, unpack } from "../bake/bc7.ts";
import { PARKING } from "../src/parking.ts";
import { parkingIndex } from "./web-parking.ts";

const native = process.argv.includes("--native");
const args = process.argv.slice(2).filter(s => s !== "--native"), k = args.indexOf("--without"), without = new Set(k < 0 ? [] : args.splice(k, 2)[1].split(",")), [city, out] = args;
if (!out) throw new Error("node tools/web-pack.ts <city> <out> [--without <vehicle>,…]");
if (resolve(city) === resolve(out) || existsSync(join(city, "preview-only.json"))) throw new Error("Use a full city and a separate archive folder");
mkdirSync(out, { recursive: true });
const read = (name: string) => readFileSync(join(city, name)), json = (name: string) => JSON.parse(read(name).toString()), pack = promisify(brotliCompress), list: Record<string, { bytes: number; stored: number; type: string; br: boolean }> = {}, jobs: Promise<void>[] = [];
const type = (name: string) => name.endsWith(".json") ? "application/json" : "application/octet-stream";
/** A file that is read whole. */
function whole(name: string, data: Uint8Array | object) {
  const raw = data instanceof Uint8Array ? data : Buffer.from(JSON.stringify(data));
  jobs.push(pack(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: native && raw.length >= 2 ** 20 ? 7 : raw.length > 2e7 ? 9 : 10, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }).then(b => { writeFileSync(join(out, name), b); list[name] = { bytes: raw.length, stored: b.length, type: type(name), br: true }; }));
}
/** Pictures of `size` pixels, RGBA, one after the other, each of half the size. */
function half(a: Uint8Array, size: number, count: number): Uint8Array {
  const n = size / 2, one = size * size * 4, o = new Uint8Array(count * n * n * 4); if (a.length !== count * one) throw new Error(`${a.length} bytes are not ${count} pictures of ${size}`);
  for (let l = 0; l < count; l++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = l * one + (y * 2 * size + x * 2) * 4, to = (l * n * n + y * n + x) * 4; for (let c = 0; c < 4; c++) o[to + c] = (a[i + c] + a[i + 4 + c] + a[i + size * 4 + c] + a[i + size * 4 + 4 + c] + 2) >> 2; }
  return o;
}

// A page has to know before it goes somewhere whether there is a street to stand in, or a city to be seen from the air only.
const world = json("world.json"), index = read("index.bin"); world.detail = world.quarters.flatMap((q: any) => q.at ? JSON.parse(index.subarray(q.at[0], q.at[0] + q.at[1]).toString()).cells.flatMap((c: any) => [c.x, c.z]) : []); whole("world.json", world);
const net = json("net.json"), high = read("terrain.bin");
if (high.length !== terrainSamples(net) * 4) throw new Error("terrain.bin is not in metres");
const span = 8 * 2 ** 20;
function split(parts: FileParts, name: string, data: Uint8Array) {
  parts.sizes[name] = data.length;
  for (let i = 0; i < data.length; i += span) whole(atlasPart(name, i / span), data.subarray(i, i + span));
}
if (native) {
  whole(PARKING, parkingIndex(city, world, index));
  const parts: FileParts = { span, sizes: {} };
  const walk = read("walk.bin"), tops = read("tops.bin");
  if (walk.length !== net.walk.w * net.walk.h || tops.length !== net.tops.w * net.tops.h) throw new Error("Wrong survey grid size");
  split(parts, "terrain.bin", high);
  if (net.grades) split(parts, "grades.bin", read("grades.bin"));
  split(parts, "walk.bin", packWalk(walk));
  split(parts, "tops.bin", tops);
  whole("net.json", { ...net, walkBits: 2, parts });
} else {
  if (net.terrains) throw new Error("Multi-survey cities require --native");
  delete net.grades;
  // The legacy archive records the ground to a centimetre.
  const metres = new Float32Array(high.buffer.slice(high.byteOffset, high.byteOffset + high.length)), least = metres.reduce((a, b) => Math.min(a, b));
  net.terrain.min = least; net.terrain.max = least + 655.35;
  whole("net.json", net);
  whole("terrain.bin", new Uint8Array(Uint16Array.from(metres, v => Math.round((v - least) * 100)).buffer));
  for (const name of ["walk.bin", "tops.bin"]) whole(name, read(name));
}
for (const name of ["kit.json", "screens.json", "flow.json", "ground.bin", "horizon.bin", "flow.bin"]) whole(name, name.endsWith(".json") ? json(name) : read(name));
const layers = json("layers.json"), signs = json("signs.json"), n = layers.layers.length;
if (native) {
  // The normal map was baked uncompressed. Keep it that way. When BC7
  // isn't supported the client reads the RGBA files at the same resolution.
  function atlas(name: string, count: number, size: number, packed: boolean, parts: FileParts) {
    const raw = (ext: "bin" | "bc7", data: Uint8Array) => {
      const key = name + "." + ext;
      if (data.length !== atlasBytes(size, count, ext === "bc7")) throw new Error("Unexpected atlas length " + key);
      split(parts, key, data);
    };
    const blocks = packed ? read(name + ".bc7") : undefined;
    if (blocks) raw("bc7", blocks);
    const file = name + ".bin";
    raw("bin", !blocks || existsSync(join(city, file)) ? read(file) : unpack(blocks.subarray(0, size * size * count), size, count));
  }
  const materials: FileParts = { span, sizes: {} }, lettering: FileParts = { span, sizes: {} };
  for (const k of ["a", "b"]) atlas("layers-" + k, n, layers.size, !!layers.packed?.includes(k), materials);
  atlas("signs", signs.layers, signs.size, !!signs.packed, lettering);
  whole("layers.json", { ...layers, parts: materials });
  whole("signs.json", { ...signs, parts: lettering });
} else {
  for (const [name, count, packed] of [["layers-a", n, layers.packed?.includes("a")], ["layers-b", n, layers.packed?.includes("b")], ["signs", signs.layers, signs.packed]] as const) {
    const size = name === "signs" ? signs.size : layers.size, small = packed ? read(`${name}.bc7`).subarray(size * size * count) : (await bc7(half(read(`${name}.bin`), size, count), size / 2, count)).bin, at = (size / 2) ** 2 * count;
    // Without the largest of its sizes it is a quarter as much: with that the picture begins.
    whole(`${name}.bc7`, small); whole(`${name}-small.bc7`, small.subarray(at)); whole(`${name}.bin`, unpack(small.subarray(at, at + at / 4), size / 4, count));
  }
  whole("layers.json", { ...layers, size: layers.size / 2, plain: layers.size / 4, packed: ["a", "b"] }); whole("signs.json", { ...signs, size: signs.size / 2, plain: signs.size / 4, packed: true });
}

// What moves, without some of it. People whose colours are on their corners need no picture.
const movers = json("movers.json"), all = read("movers.bin"), kept = movers.meshes.filter((m: any) => !without.has(m.name.split(".")[1])), user = movers.user, plain = user.people.every((p: any) => p.plain), size = plain ? 4 : user.size, bytes = user.people.length * size * size * 4; let at = 0;
const parts = kept.map((m: any) => { const p = all.subarray(m.offset, m.offset + m.bytes); m.offset = at; at += p.length; return p; }), bin = Buffer.concat(parts);
for (const c of without) delete user.cars[c]; if (without.has("crown")) delete user.paint; const picture = !user.paint; if (!picture) throw new Error("the car's picture stays only at the full size");
writeFileSync(join(out, "movers.bin"), bin); list["movers.bin"] = { bytes: bin.length, stored: bin.length, type: type("movers.bin"), br: false };
whole("movers.json", { ...movers, meshes: kept, user: { ...user, size } }); for (const f of ["folk-a.bin", "folk-b.bin"]) whole(f, plain ? new Uint8Array(bytes).fill(128) : read(f).subarray(0, bytes));
if (existsSync(join(city, "people-LICENSE.md"))) whole("people-LICENSE.md", read("people-LICENSE.md"));
await Promise.all(jobs); writeFileSync(join(out, "list.json"), JSON.stringify(list, null, 1));
for (const [f, l] of Object.entries(list).sort((a, b) => b[1].stored - a[1].stored)) console.log(`${(l.stored / 1e6).toFixed(2).padStart(8)} of ${(l.bytes / 1e6).toFixed(2).padStart(7)} MB  ${f}`);
const total = Object.values(list).filter(l => l.br).reduce((s, l) => s + l.stored, 0);
console.log(`${native ? "Native" : "Legacy"} archive (all shared files, including alternative texture formats): ${(total / 1e6).toFixed(1)} MB. Left out: ${[...without].join(", ") || "nothing"}`);
