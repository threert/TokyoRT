// Creator-side Shibuya conversion. This is a bounded, data-only complement
// to the original city. The platform publisher never runs this script.
import { openSync, readSync, readFileSync, closeSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { createDecoded, decodeStep, cutMesh } from "@threert/three/virtual";
import { sliceMesh, slicePrefix } from "@threert/three/virtual/slice-build";
import { unpackSlice } from "@threert/three/virtual/slice";
import { PLACED_BYTES } from "../src/placement.ts";
import { Net } from "../src/net.ts";
import { unpack } from "../bake/bc7.ts";
import { EMISSIVE, GLASS, MARKING, SHOPGLASS, SIGN } from "../bake/layers.ts";

const root = resolve(import.meta.dirname, "..");
const use = name => import(pathToFileURL(resolve(process.argv[2] ?? "../Places", "kit", name + ".ts")).href);
const { producer, unity } = await use("author"), { atlasLayer } = await use("images");
const out = producer(root, join(root, "out/place"));
const city = resolve(root, "city");
const read = name => readFileSync(join(city, name)), json = name => JSON.parse(read(name + ".json"));
const kit = json("kit"), layers = json("layers"), signs = json("signs");
if (kit.file !== "kit.bin") throw Error("Export the self-contained native kit first");
const handles = new Map();
function part(name, offset, length) {
  if (!handles.has(name)) handles.set(name, openSync(join(city, name), "r"));
  const buf = Buffer.allocUnsafeSlow(length);
  for (let i = 0; i < length;) {
    const got = readSync(handles.get(name), buf, i, length-i, offset+i);
    if (!got) throw Error("Missing city data in " + name);
    i += got;
  }
  return buf;
}
const z0 = 3340;
const data = name => Uint8Array.from(read(name + ".bin")).buffer;
const net = Net.from(json("net"), data("terrain"), data("walk"), data("tops"));
out.ground(0.25, (x,z) => net.height(x,z+z0) + (net.kind(x,z+z0) === 1 ? 0.15 : 0));
const size = 512, textures = new Map();
function texture(key) {
  if (!textures.has(key)) textures.set(key, textures.size);
  return textures.get(key) + 1;
}
function convert(file, m, error, copies, views, allowance) {
  const input = part(file, m.offset, slicePrefix(m, error).bytes);
  const slice = sliceMesh(m, input, { error, allowance });
  const decoded = createDecoded(slice.record, 1);
  decodeStep(slice.record, 0, unpackSlice(slice), decoded);
  const { position, normal, uv, surf, paint, index } = cutMesh(decoded, 0);
  if (!index.length) throw Error("Empty surface " + m.name);
  const material = new Uint8Array(paint.length);
  for (let i = 0; i < surf.length/4; i++) {
    const k = i*4, n = i*3, layer = surf[k+3] & 127;
    const glass = layer === GLASS || layer === SHOPGLASS;
    const atlas = layer < layers.layers.length && layer !== 0 && layer !== 24;
    const sign = layer === SIGN;
    const sheet = paint[k+1];
    surf[k+3] = sign && sheet < signs.layers ? texture("s"+sheet) : atlas ? texture("m"+layer) : 0;
    material[k] = glass ? 25 : layer === MARKING ? 200 : Math.min(245,Math.max(56, paint[k]));
    material[k+1] = glass ? 106 : layer === 23 ? 94 : 0;
    material[k+2] = sign ? Math.max(36,paint[k+3]) : layer === EMISSIVE ? 222 : glass ? 19 : 0;
    material[k+3] = sign ? 255 : atlas ? 179 : 0;
    if (!sign) {
      const flat = Math.abs(normal[n+1]) > 0.8;
      const scale = layers.metres[layer] || 1;
      const u = flat ? position[n] : Math.abs(normal[n]) > Math.abs(normal[n+2]) ? position[n+2] : position[n];
      const v = flat ? -position[n+2] : position[n+1];
      // Wrapped detail maps repeat in local metres. Keep UVs in the common source interval.
      uv[i*2] = Math.max(-4, Math.min(4, u/scale/32));
      uv[i*2+1] = Math.max(-4, Math.min(4, v/scale/32));
    }
  }
  out.mesh({ position, normal, uv, color: surf, material, index, copies }, views);
}
const byKit = new Map(), [west,north,east,south] = out.place.native.bounds;
let count = 0;
for (const row of read("cells.ndjson").toString().trim().split("\n")) {
  const cell = JSON.parse(row), x = cell.x*64, z = cell.z*64-z0;
  if (x >= east || x+64 <= west || z >= south || z+64 <= north) continue;
  count++;
  const views = out.place.views.filter(({ bounds: [a,b,c,d] }) => x<c && x+64>a && z<d && z+64>b).map(v => v.key);
  const copies = unity.slice();
  copies[0] = x; copies[2] = z;
  // Preserve centimetre-level geometry for the core, coarser source data along the outer band.
  convert("near.bin", cell.near, views.length ? 0.012 : 0.055, copies, views);
  const side = cell.side, list = part("side.bin", side.offset+side.placed, side.parts*PLACED_BYTES);
  for (let i = 0; i < list.length; i += PLACED_BYTES) {
    const id = list.readUInt16LE(i+32), source = kit.meshes[id];
    const v = j => list.readFloatLE(i+4*j);
    const c = list.readUInt32LE(i+28), channel = k => ((c >>> k & 255)/255)**2.2;
    const scale = Math.max(Math.abs(v(4)),Math.abs(v(5)),Math.abs(v(6)));
    if (Math.min(Math.abs(v(4)), Math.abs(v(5)), Math.abs(v(6))) < 0.000001) continue;
    const d = Math.max(0, Math.hypot(x+v(0)-12, v(1)-18, z+v(2))-37);
    if (source.radius * scale < d * 0.005 && !views.length) continue;
    if (!byKit.has(id)) byKit.set(id, { positions: [], views: new Set(), distance: Infinity });
    const group = byKit.get(id);
    group.distance = Math.min(group.distance, d/scale);
    for (const key of views) group.views.add(key);
    group.positions.push(x+v(0), v(1), z+v(2), v(3), v(4), v(5), v(6), channel(16), channel(8), channel(0));
  }
}
if (count !== 20) throw Error("This export needs 20 complete Shibuya cells");
for (const [id, group] of byKit) {
  const m = kit.meshes[id];
  if (m.name === "glass.pane") continue;
  const leaves = m.name.startsWith("leaf.");
  convert("kit.bin", m, Math.max(leaves ? 0.12 : 0.016, group.distance*0.003), new Float32Array(group.positions), [...group.views]);
}
for (const [key, first] of textures) {
  const index = Number(key.slice(1)), sign = key[0] === "s", side = sign ? signs.size : layers.size;
  const scale = side * side;
  const original = sign ? unpack(part("signs.bc7", scale*index, scale), side, 1) : part("layers-a.bin", scale*index*4, scale*4);
  const rgba = await atlasLayer(original, size, side);
  out.add({ kind: "atlas", atlas: { size, first, layers: 1, rgba } });
}
for (const fd of handles.values()) closeSync(fd);
out.finish();
