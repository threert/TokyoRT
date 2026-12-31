// Check a publisher's export with the runtime's decoder, height field, collisions
// and body radius. Distances are measured in the connected component of spawn.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, zstdDecompressSync } from "node:zlib";
import { createHash } from "node:crypto";
import { BufferAttribute, BufferGeometry, Vector3 } from "three/webgpu";
import { confine, readBundle } from "@threert/three/preview";
import { unpackSlice } from "@threert/three/virtual/slice";
import { Net } from "../src/net.ts";
import { FLEET, VEHICLE_ERROR, type Fleet, type Block, type Scene } from "../src/preview/data.ts";
import { Walls } from "../src/walls.ts";
import { PLACED_BYTES, parkedContact, streetBoxes, type Contact } from "../src/placement.ts";
import { stood } from "../src/stream.ts";
import { catalogue } from "./web-pages.ts";
import { checkAgainstCity, checkStreetCells } from "./web-layout.ts";
import { auditTraffic } from "./web-traffic.ts";

const traffic = process.argv.includes("--traffic");
const args = process.argv.slice(2).filter(a => a !== "--traffic");
const folder = args.find(a => !a.startsWith("--")) ?? "out/preview";
const options = args.filter(a => a.startsWith("--"));
if (options.length > 1 || args.length - options.length > 1 || options.some(a => !/^--native=\S/.test(a))) {
  throw new Error("Usage: node tools/web-audit.ts [preview-folder] [--native=city-folder] [--traffic]");
}
const city = options[0]?.slice("--native=".length);
const checkLayout = city ? checkAgainstCity(city) : undefined;
const step = 0.25;

function walk(s: Scene) {
  const groups: Uint8Array[][] = [];
  let parts: Uint8Array[] = [];
  for (const resource of s.resources) {
    if (!resource.continuation) groups.push(parts = []);
    if (!/^[\w-]+\.vgb$/.test(resource.file)) throw new Error("Invalid asset");
    const file = readFileSync(join(folder, resource.file));
    if (file.length !== resource.bytes || createHash("sha256").update(file).digest("hex") !== resource.digest) throw new Error("Changed asset " + resource.file);
    const decode = resource.codec === "zstd" ? zstdDecompressSync : gunzipSync;
    const bytes = resource.codec === "raw" ? file : decode(file, { maxOutputLength: resource.raw });
    if (bytes.length !== resource.raw) throw new Error("Truncated asset " + resource.file);
    parts.push(bytes);
  }
  const fleet = readBundle<Fleet>(new Uint8Array(Buffer.concat(groups[groups.length - 2])));
  const cars = Object.fromEntries(FLEET.map(kind => {
    const counts = ["body", "wheel"].map(part => {
      const name = part + "." + kind;
      const mesh = fleet.meta.meshes.find(m => m.record.name === name);
      const target = part === "wheel" ? VEHICLE_ERROR.wheel : VEHICLE_ERROR.body;
      if (!mesh || mesh.record.steps.length !== 1 || !(mesh.record.steps[0].error <= target)) throw new Error("Incomplete vehicle: " + name);
      unpackSlice({ record: mesh.record, data: fleet.get(mesh.key) });
      return mesh.record.steps[0].triangles;
    });
    return [kind, { body: counts[0], wheel: counts[1] }];
  }));
  const { meta, get } = readBundle<Block>(new Uint8Array(Buffer.concat(parts)));
  const meshes = [...fleet.meta.meshes, ...meta.cells.map(c => c.surface), ...meta.kit];
  if (meshes.reduce((total, m) => total + m.record.steps[0].triangles, 0) !== s.triangles) throw new Error("Geometry count mismatch: " + s.key);
  for (const m of meta.kit) unpackSlice({ record: m.record, data: get(m.key) });
  const net = Net.from(meta.net, get("terrain").slice().buffer, get("walk").slice().buffer, get("tops").slice().buffer);
  const walls = new Walls((x, z) => net.height(x, z));
  const boxes = streetBoxes(meta.pieces, meta.kit.map(m => m.record));
  const near = meta.cells.filter(c => c.surface.key.startsWith("near/"));
  checkStreetCells(s, near);
  let checked = 0;
  const parked: Contact[] = [];
  for (const { x, z, surface, placements } of meta.cells) {
    const list = get(placements), placed = new DataView(list.buffer, list.byteOffset, list.byteLength);
    if (traffic) {
      const origin = new Vector3(x, 0, z);
      for (let offset = 0; offset < placed.byteLength; offset += PLACED_BYTES) {
        const k = placed.getUint16(offset + 32, true), box = boxes[k];
        if (box && meta.pieces[k].startsWith("car."))
          parked.push(parkedContact(box, stood(placed, offset, origin).elements));
      }
    }
    if (checkLayout && surface.key.startsWith("near/")) checked += checkLayout(s, x, z, list, meta.pieces);
    unpackSlice({ record: surface.record, data: get(surface.key) }, (p, i) => {
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(p, 3));
      g.setIndex(new BufferAttribute(i, 1));
      walls.add(surface.key, [g], x, z, { placed, pieces: meta.pieces, boxes });
      g.dispose();
    });
  }
  const [left, top, right, bottom] = s.walk, [x, z] = s.view;
  if (confine(s.walk, x, z, 6).state !== "inside") throw new Error(s.key + " starts on a boundary");
  // A new visitor pressing forward should see a street, without having
  // to steer around an immediate obstruction or leave the district.
  const angle = (s.view[2] - 90) * Math.PI / 180, c = Math.cos(angle), d = Math.sin(angle);
  const point = { x, z };
  walls.push(point, 0.34);
  if (Math.hypot(point.x - x, point.z - z) > 1e-4) throw new Error(s.key + " camera touches an obstacle");
  let straight = 0;
  for (let k = 1; k * step <= Math.hypot(right - left, bottom - top); k++) {
    walls.move(point, c * step, d * step);
    if (point.x < left || point.z < top || point.x > right || point.z > bottom) break;
    if (Math.hypot(point.x - x - c * step * k, point.z - z - d * step * k) > 0.05) break;
    straight = k * step;
  }
  if (straight < 30) throw new Error(s.key + " has only " + straight + " m clear ahead of the camera");
  const width = Math.round((right - left) / step) + 1, height = Math.round((bottom - top) / step) + 1;
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let n = 0, x0 = x, x1 = x, z0 = z, z1 = z;
  function enter(i: number, j: number) {
    const k = j * width + i;
    if (i < 0 || i >= width || j < 0 || j >= height || seen[k]) return;
    seen[k] = 1;
    const u = left + i * step, v = top + j * step;
    const at = { x: u, z: v };
    // Larger than the live 0.3 m radius. Keep a margin throughout a quarter-metre edge.
    walls.push(at, 0.34);
    if (Math.hypot(at.x - u, at.z - v) > 1e-4) return;
    if (!Number.isFinite(net.height(u, v))) throw new Error("Missing terrain");
    x0 = Math.min(x0, u); x1 = Math.max(x1, u);
    z0 = Math.min(z0, v); z1 = Math.max(z1, v);
    queue[n++] = k;
  }
  enter(Math.round((x - left) / step), Math.round((z - top) / step));
  for (let k = 0; k < n; k++) {
    const i = queue[k] % width, j = Math.floor(queue[k] / width);
    enter(i + 1, j); enter(i - 1, j); enter(i, j + 1); enter(i, j - 1);
  }
  if (n < 2) throw new Error(s.key + " spawn is blocked");
  console.log(JSON.stringify({
    street: s.key, cells: near.length, bytes: s.budget.transfer,
    traffic: traffic ? auditTraffic(net, s, parked, walls, straight) : undefined,
    triangles: s.triangles, cars, straight, matchedPlacements: checkLayout ? checked : undefined,
    connected: { x0, x1, z0, z1, width: x1 - x0, depth: z1 - z0, gridSamples: n, step }
  }));
}
for (const street of catalogue(folder).scenes) walk(street);
