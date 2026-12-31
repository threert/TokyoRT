// A publisher's job. The user receives only a catalogue and the assets of the chosen stop.
// node tools/web-preview.ts [city] [out] [--only=crossing,bridge] [--tiles=data/city/tiles/shibuya]
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { bundle, writeAsset, writeParts } from "@threert/three/preview/build";
import type { Asset, Bounds } from "@threert/three/preview";
import { sliceMesh, slicePrefix } from "@threert/three/virtual/slice-build";
import type { MeshRecord, PackIndex } from "@threert/three/virtual";
import { encodeSheet, sheetInfo, type Sheet } from "../bake/web-atlas.ts";
import { cachedPiece } from "../bake/kit-source.ts";
import { surveyOf } from "../bake/city/survey.ts";
import { encodePlacements, PLACED_BYTES } from "../bake/city/cell-worker.ts";
import { separation } from "./web-distance.ts";
import { surroundings } from "./web-surround.ts";
import { validateCatalogue } from "./web-pages.ts";
import { CELL, City } from "../bake/city/data.ts";
import { terrainAt } from "../src/survey.ts";
import { holds, type Numbering } from "../bake/numbers.ts";
import { STREETS, FLEET, STREET_ERROR, VEHICLE_ERROR, type Catalogue, type Block, type Fleet, type Place, type Scene, type Surface } from "../src/preview/data.ts";

type Cell = { x: number; z: number; near: MeshRecord; side: { offset: number; placed: number; parts: number }; kit?: Numbering };
const args = process.argv.slice(2), option = (name: string) => args.find(s => s.startsWith("--" + name + "="))?.split("=")[1];
const compression = option("compression") ?? "zstd";
if (compression !== "gzip" && compression !== "zstd") throw new Error("Expected --compression=gzip or --compression=zstd");
const codec: Asset["codec"] = compression;
const [city = "city", out = "out/preview"] = args.filter(s => !s.startsWith("--"));
if (resolve(out) === resolve(city)) throw new Error("Specify a separate preview output directory");
const read = (f: string) => readFileSync(join(city, f)), json = <T>(f: string) => JSON.parse(read(f + ".json").toString()) as T;
const index = json<PackIndex>("kit"), kit = index.meshes, names = kit.map(m => m.name), movers = json<PackIndex>("movers"), byName = new Map(kit.map(m => [m.name, m]));
const cells = new Map<string, Cell>();
for (const line of read("cells.ndjson").toString().trim().split("\n")) {
  const cell = JSON.parse(line) as Cell;
  if (!holds(names, cell.kit)) throw new Error("Baked cells do not match the current kit. Bake them together.");
  cells.set(cell.x + "_" + cell.z, cell);
}
const survey = option("tiles") ?? join("data/city/tiles", existsSync(join(city, "area.json")) ? json<{ area: string }>("area").area : "shibuya");
const model = new City(survey, surveyOf(survey));
const indices = new Map(names.map((name, i) => [name, i]));
const files = new Map<string, number>();
function part(file: string, offset: number, bytes: number) {
  if (!files.has(file)) files.set(file, openSync(join(city, file.endsWith(".bc7") ? file : file + ".bin"), "r"));
  const data = Buffer.allocUnsafeSlow(bytes);
  for (let i = 0; i < bytes;) {
    const n = readSync(files.get(file)!, data, i, bytes - i, offset + i);
    if (!n) throw new Error("Unexpected end of " + file);
    i += n;
  }
  return data;
}
function surface(data: Map<string, Uint8Array>, file: string, mesh: MeshRecord, error: number, allowance?: (x: number, y: number, z: number, radius: number) => number): Surface {
  const cached = file === "kit" && cachedPiece(index, mesh);
  const need = slicePrefix(mesh, error).bytes;
  const src = cached ? readFileSync(cached).subarray(0, need) : part(file, mesh.offset, need);
  const glossy = file === "movers" || mesh.name.startsWith("car.");
  const { record, data: bytes } = sliceMesh(mesh, src, { error, allowance, predict: true, normalBits: glossy ? 14 : 10 });
  const key = file + "/" + mesh.name;
  if (data.has(key)) throw new Error("Duplicate surface " + key);
  data.set(key, bytes);
  return { key, record };
}

function available(p: Place) {
  const [x0, z0, x1, z1] = p.cells, found: Cell[] = [];
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const c = cells.get(x + "_" + z);
    if (!c) return [];
    found.push(c);
  }
  return found;
}

async function map(name: Sheet, size: number, n: number) {
  const meta = sheetInfo(name, n);
  let webp: Buffer;
  if (existsSync(join(city, "preview-only.json")) && existsSync(join(city, name + ".webp"))) {
    webp = read(name + ".webp");
    const { width, height } = await sharp(webp).metadata();
    if (width !== meta.columns * meta.size || height !== Math.ceil(n / meta.columns) * meta.size * (meta.alpha ? 2 : 1)) {
      throw new Error("Rebake the preview sheet for " + name);
    }
  } else {
    const packed = !existsSync(join(city, name + ".bin"));
    webp = await encodeSheet(meta, size, packed, (offset, length) => part(packed ? name + ".bc7" : name, offset, length));
  }
  return { meta, asset: writeAsset(out, name, webp, "raw") };
}

// Keep the original vehicle geometry and simulation. The available fleet is smaller.
// All tyres and bodies are part of the admission check, including those out of view on frame one.
function fleet() {
  const data = new Map<string, Uint8Array>(), meshes: Surface[] = [], cars: Fleet["cars"] = {};
  const vehicle = (name: string, error: number) => {
    const model = movers.meshes.find(m => m.name === name);
    if (!model) throw new Error("Missing vehicle component " + name);
    meshes.push(surface(data, "movers", model, error));
  };
  for (const kind of FLEET) {
    vehicle("body." + kind, VEHICLE_ERROR.body);
    vehicle("wheel." + kind, VEHICLE_ERROR.wheel);
    cars[kind] = (movers.user as Fleet).cars[kind];
  }
  vehicle("cab.lamp", VEHICLE_ERROR.lamp);
  return { meshes, asset: writeAsset(out, "traffic", bundle({ meshes, cars } satisfies Fleet, data), codec) };
}

type Grid = { x0: number; z0: number; w: number; h: number; step?: number };
function crop<G extends Grid>(bytes: Uint8Array, stride: number, grid: G, bounds: Bounds, margin: number) {
  const step = grid.step ?? 1;
  const left = Math.max(0, Math.floor((bounds[0] - margin - grid.x0) / step));
  const top = Math.max(0, Math.floor((bounds[1] - margin - grid.z0) / step));
  const w = Math.min(grid.w, Math.ceil((bounds[2] + margin - grid.x0) / step) + 1) - left;
  const h = Math.min(grid.h, Math.ceil((bounds[3] + margin - grid.z0) / step) + 1) - top;
  if (w < 2 || h < 2 || bytes.length !== grid.w * grid.h * stride) throw new RangeError("Invalid source grid");
  const result = new Uint8Array(w * h * stride);
  for (let j = 0; j < h; j++) {
    const start = ((j + top) * grid.w + left) * stride;
    result.set(bytes.subarray(start, start + w * stride), j * w * stride);
  }
  return { grid: { ...grid, x0: grid.x0 + left * step, z0: grid.z0 + top * step, w, h }, result };
}
function streets(p: Place, data: Map<string, Uint8Array>) {
  const raw = json<Block["net"]>("net"), [x, z] = p.view;
  const { offset = 0, ...gridAtView } = raw.terrains ? terrainAt(raw.terrains, x, z) : raw.terrain;
  const heights = read("terrain.bin").subarray(offset * 4, (offset + gridAtView.w * gridAtView.h) * 4);
  const terrain = crop(heights, 4, gridAtView, p.walk, 300);
  const walk = crop(read("walk.bin"), 1, raw.walk, p.walk, 32);
  const tops = crop(read("tops.bin"), 1, raw.tops, p.walk, 280);
  data.set("terrain", terrain.result); data.set("walk", walk.result); data.set("tops", tops.result);
  const src = read("ground.bin"), [w, h, x0, z0, step] = new Int32Array(src.buffer, src.byteOffset, 5);
  const { grid, result } = crop(src.subarray(20), 4, { w, h, x0, z0, step }, p.walk, 350);
  data.set("ground", Buffer.concat([Buffer.from(new Int32Array([grid.w, grid.h, grid.x0, grid.z0, step]).buffer), result]));
  const keep = new Map<number, number>(), nodes: number[][] = [];
  const node = (id: number) => { if (!keep.has(id)) keep.set(id, nodes.push(raw.nodes[id]) - 1); return keep.get(id)!; };
  const edges = raw.edges.filter(e => e.pts.some((u, i) => i % 3 === 0 && Math.hypot(x - u, z - e.pts[i + 2]) < 380)).map(e => ({ ...e, a: node(e.a), b: node(e.b) }));
  const signals = raw.signals.flatMap(i => keep.has(i) ? [keep.get(i)!] : []);
  return { nodes, edges, signals, walk: walk.grid, tops: tops.grid, terrain: terrain.grid };
}

const species = /^(leaf|tree)\.(ginkgo|zelkova|camphor|oak|mast|cherry)\d?$/;
function reuse(piece: string) {
  // Match trunks and crowns. Preserve each tree's surveyed position, scale and rotation.
  if (species.test(piece)) {
    const name = piece.replace(/\d$/, "");
    return name.replace(/zelkova|oak|camphor/, "zelkova").replace(/cherry/, "ginkgo");
  }
  if (/^prop\.bicycle/.test(piece)) return "prop.bicycle";
  if (/^leaf\.(shrub|mound|litter|drift|weed|pots)\d/.test(piece)) return piece.replace(/\d$/, "1").replace("shrub1", "shrub");
  if (piece.startsWith("car.") && piece !== "car.lamp") return /van|truck|nv|carry|bus/.test(piece) ? "car.nv" : "car.march";
  return piece;
}

async function district(p: Place, source: Cell[]) {
  const data = new Map<string, Uint8Array>(), pieces: string[] = [], counts: number[] = [], nearest: number[] = [];
  const { shells, extra } = await surroundings(model, p);
  data.set("skyline", new Uint8Array(shells.buffer));
  const net = streets(p, data), sample = new Float32Array(data.get("terrain")!.buffer as ArrayBuffer);
  const floor = (x: number, z: number) => {
    const t = net.terrain, i = Math.round((x - t.x0) / t.step), j = Math.round((z - t.z0) / t.step);
    return sample[i + j * t.w] ?? 0;
  };
  const selected: Block["cells"] = [];
  function place(x: number, z: number, surface: Surface, b: Buffer, margin = false) {
    const list: Uint8Array[] = [];
    for (let at = 0; at < b.length; at += PLACED_BYTES) {
      const row = b.subarray(at, at + PLACED_BYTES), name = reuse(names[row.readUInt16LE(32)]), m = byName.get(name)!;
      const px = x + row.readFloatLE(0), py = row.readFloatLE(4), pz = z + row.readFloatLE(8);
      const scale = Math.max(Math.abs(row.readFloatLE(16)), Math.abs(row.readFloatLE(20)), Math.abs(row.readFloatLE(24)), 0.001);
      const d = Math.hypot(separation(p.walk, px, pz), py - floor(px, pz) - 1.7);
      if (m.radius * scale < d * (margin ? 0.016 : 0.009) && name !== "glass.pane") continue;
      let id = pieces.indexOf(name);
      if (id < 0) { id = pieces.push(name) - 1; counts.push(0); nearest.push(Infinity); }
      counts[id]++;
      nearest[id] = Math.min(nearest[id], Math.max(0, d / scale - m.radius));
      row.writeUInt16LE(id, 32);
      list.push(row);
    }
    const placements = "places/" + surface.record.name;
    data.set(placements, Buffer.concat(list));
    selected.push({ x, z, surface, placements });
  }
  const tolerance = (x: number, z: number, rate: number) => (u: number, y: number, v: number, rad: number) => {
    const d = Math.hypot(separation(p.walk, x + u, z + v), y - floor(x + u, z + v) - 1.7);
    return Math.max(0, d - rad) * rate;
  };
  for (const c of source) {
    const x = c.x * CELL, z = c.z * CELL, s = c.side;
    const body = surface(data, "near", c.near, STREET_ERROR, tolerance(x, z, 0.006));
    place(x, z, body, part("side", s.offset + s.placed, s.parts * PLACED_BYTES));
  }
  for (const { x, z, built, placed } of extra) {
    const key = "border/" + built.record.name;
    const { record, data: bytes } = sliceMesh(built.record, built.bytes, {
      error: 0.044, predict: true, normalBits: 10, allowance: tolerance(x, z, 0.009),
    });
    data.set(key, bytes);
    place(x, z, { key, record }, Buffer.from(encodePlacements(placed, indices).placed), true);
  }
  const parts: Surface[] = [];
  for (const [i, name] of pieces.entries()) {
    if (name === "glass.pane") continue;
    const m = byName.get(name)!;
    const error = name.startsWith("car.") ? 0.01 : name.startsWith("leaf.") ? (species.test(name) ? 0.31 : 0.09) :
      name.startsWith("tree.") ? 0.095 : Math.max(0.021, nearest[i] * 0.006);
    parts.push(surface(data, "kit", m, error));
  }
  const [west, north, east, south] = p.cells;
  const screens = json<Block["screens"]>("screens").filter(([x, , z]) =>
    x >= west * CELL && z >= north * CELL && x < (east + 1) * CELL && z < (south + 1) * CELL);
  const block: Block = { cells: selected, kit: parts, pieces, counts, net, screens, outlines: shells.length };
  return { meshes: [...selected.map(c => c.surface), ...parts], assets: writeParts(out, p.key, bundle(block, data), 12 * 2 ** 20, codec) };
}

const wanted = option("only")?.split(",");
const places = STREETS.filter(p => !wanted || wanted.includes(p.key));
if (wanted?.some(key => !places.some(p => p.key === key))) throw new Error("Unknown preview stop");
const prepared = places.filter(p => available(p).length);
if (!prepared.length || wanted && prepared.length !== wanted.length) throw new Error("Missing cells. Run npm run bake -- shibuya preview first.");
mkdirSync(out, { recursive: true });
const maps = json<{ size: number; layers: string[] }>("layers"), signs = json<{ size: number; layers: number }>("signs");
const mapsForAll = await Promise.all([
  map("layers-a", maps.size, maps.layers.length),
  map("layers-b", maps.size, maps.layers.length),
  map("signs", signs.size, signs.layers),
]);
const vehicles = fleet(), shared = [...mapsForAll.map(m => m.asset), vehicles.asset];
console.log("Shared", shared.map(a => a.file.split("-")[0] + " " + (a.bytes / 1e6).toFixed(2) + " MB").join(", "));
const scenes: Scene[] = [];
for (const p of prepared) {
  const cells = available(p), now = performance.now(), street = await district(p, cells);
  const resources = [...shared, ...street.assets], meshes = [...vehicles.meshes, ...street.meshes];
  const sum = (key: "triangles" | "vertices" | "clusters") => meshes.reduce((n, r) => n + r.record.steps[0][key], 0);
  const triangles = sum("triangles"), vertices = sum("vertices"), clusters = sum("clusters");
  const bufferMiB = Math.ceil(Math.max(vertices * 32 / 0.74, clusters * 768 / 0.26) / 2 ** 20) + 1;
  const budget = { transfer: resources.reduce((n, a) => n + a.bytes, 0), unpacked: resources.reduce((n, a) => n + a.raw, 0),
    gpu: bufferMiB * 2 ** 20 + mapsForAll.reduce((n, m) => n + Math.ceil(m.meta.size ** 2 * m.meta.layers * 16 / 3), 0) };
  console.log(`${p.key}: ${cells.length} cells, ${triangles} tris, ${bufferMiB} MiB geometry pool, ${(budget.transfer / 1e6).toFixed(2)} MB wire (${(street.assets.reduce((n, a) => n + a.bytes, 0) / 1e6).toFixed(2)} local), ${((performance.now() - now) / 1000).toFixed(1)}s`);
  scenes.push({ ...p, budget, resources, triangles, vertices, clusters, bufferMiB });
}
for (const fd of files.values()) closeSync(fd);
const catalogue: Catalogue = { version: 1, maps: mapsForAll.map(m => m.meta), scenes };
validateCatalogue(catalogue);
const final = join(out, "catalogue.json");
writeFileSync(final + ".tmp", JSON.stringify(catalogue));
renameSync(final + ".tmp", final);
