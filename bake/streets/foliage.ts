// The far canopy contains the same pieces as the near trees. Predict each
// group of three or six vertices from the shared kit, then store the exact
// difference. This works across all levels of the canopy. It never requires
// building a tree, sorting a crowd, or reading a previous level at runtime.
import { octEncode, type MeshData, type PackIndex } from "@threert/three/virtual";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { readArchive } from "./archive.ts";
import { json } from "./install.ts";

type Branch = Pick<MeshData, "position" | "normal" | "surf" | "paint"> & { size: number };
type Tree = { id: number; tint: number; x: number; y: number; z: number; sx: number; sy: number; sz: number; c: number; s: number };
export type Library = Map<number, Branch>;
export type Forest = { kit: Library; trees: Tree[]; keys: Map<number, number> };

export function foliage(far: Map<string, MeshData>, pieces: string[]) {
  const kit: Library = new Map();
  for (const [id, name] of pieces.entries()) {
    if (!name.startsWith("leaf.") || name.startsWith("leaf.weed")) continue;
    const m = far.get(name);
    if (!m?.position.length || !m.surf || !m.paint || m.position.length > 3 * 24576) continue;
    const size = m.index.length === m.position.length / 3 ? 3 : m.index.length === m.position.length * 2 / 3 ? 6 : 0;
    if (size && m.position.length % (3 * size) === 0)
      kit.set(id, { position: m.position, normal: m.normal, surf: m.surf, paint: m.paint, size });
  }
  return kit;
}

/** Each reader opens the kit once, on its first foliage frame. */
export function loadFoliage(dir: string) {
  let kit: Library | undefined;
  return () => {
    if (!kit) {
      const { far } = readArchive<{ far: Map<string, MeshData> }>(join(dir, "parts.zst"));
      kit = foliage(far, json<PackIndex>(join(dir, "city/kit.json")).meshes.map(m => m.name));
      const distant = join(dir, "crowns.zst");
      if (existsSync(distant)) for (const [id, part] of readArchive<Library>(distant)) {
        if (kit.has(id)) throw new Error("Duplicate foliage template");
        kit.set(id, part);
      }
    }
    return kit;
  };
}

const { fround, round, abs } = Math;
const grid = (x: number, y: number, z: number) => (round(x * 256) * 262144 + round(y * 256)) * 262144 + round(z * 256);
function positions(p: Tree, m: Branch, first: number, out: Float64Array) {
  let x = 0, y = 0, z = 0;
  for (let j = 0; j < m.size; j++) {
    const i = j * 3, v = first * 3 + i, a = m.position[v] * p.sx, b = m.position[v + 2] * p.sz;
    out[i] = fround(p.x + (a * p.c + b * p.s));
    out[i + 1] = fround(p.y + m.position[v + 1] * p.sy);
    out[i + 2] = fround(p.z + (b * p.c - a * p.s));
    x += out[i] / m.size; y += out[i + 1] / m.size; z += out[i + 2] / m.size;
  }
  out[18] = x; out[19] = y; out[20] = z;
}

// Growth preserves the part's centre. This grid only suggests a predictor.
// A collision changes the residual, never the decoded vertex.
export function forest(kit: Library, placed: Uint8Array): Forest {
  const a = new DataView(placed.buffer, placed.byteOffset, placed.byteLength);
  const trees: Tree[] = [], keys = new Map<number, number>(), pos = new Float64Array(21);
  for (let i = 0; i < placed.length; i += 40) {
    const id = a.getUint16(i + 32, true), m = kit.get(id);
    if (!m || trees.length >= 16383) continue;
    const turn = a.getFloat32(i + 12, true);
    const tree = { id, tint: a.getUint32(i + 28, true), c: Math.cos(turn), s: Math.sin(turn),
      x: a.getFloat32(i, true), y: a.getFloat32(i + 4, true), z: a.getFloat32(i + 8, true),
      sx: a.getFloat32(i + 16, true), sy: a.getFloat32(i + 20, true), sz: a.getFloat32(i + 24, true) };
    for (let j = 0; j < m.position.length / 3; j += m.size) {
      positions(tree, m, j, pos);
      keys.set(grid(pos[18], pos[19], pos[20]), (trees.length << 13) | (j / 3));
    }
    trees.push(tree);
  }
  return { kit, trees, keys };
}

/** A frame carries only the transforms it uses. Store the rotation coefficients
 *  so that the decoder never needs a platform-specific trig implementation. */
export function predictLeaves(data: Uint8Array, vertices: number, f: Forest) {
  const out = new Uint8Array(data);
  const u = new Uint32Array(out.buffer, 0, vertices * 8), a = new Float32Array(out.buffer, 0, vertices * 8);
  const pos = new Float64Array(21), ids = new Uint16Array(f.trees.length), used: Tree[] = [];
  for (let i = 7; i < u.length; i += 8) if (u[i]) throw new Error("Unknown vertex layout");
  for (let k = 0; k < vertices; k++) {
    for (let size = 3; size <= 6 && k + size <= vertices; size += 3) {
      let x = 0, y = 0, z = 0;
      for (let j = k; j < k + size; j++) {
        x += a[j * 8] / size; y += a[j * 8 + 1] / size; z += a[j * 8 + 2] / size;
      }
      const code = f.keys.get(grid(x, y, z));
      if (code === undefined) continue;
      const id = code >>> 13, v = (code & 8191) * 3, p = f.trees[id], m = f.kit.get(p.id)!;
      if (m.size !== size) continue;
      positions(p, m, v, pos);
      let lo = 0, hi = 0;
      for (let j = 0; j < 3; j++) { lo += abs(pos[j] - pos[18 + j]); hi += abs(a[k * 8 + j] - pos[18 + j]); }
      const shift = Math.max(0, Math.min(23, round(2 * Math.log2(hi / lo)))) || 0;
      const tag = ids[id] ||= used.push(p);
      // Reserved word: one-based transform (14 bits), growth (5), first vertex / 3 (13).
      u[k * 8 + 7] = tag << 18 | shift << 13 | (code & 8191);
      k += size - 1; break;
    }
  }
  transform(out, vertices, f.kit, used, false);
  const table = new Uint8Array(8 + 48 * used.length), ints = new Uint32Array(table.buffer);
  const scale = new Float32Array(table.buffer), rotation = new Float64Array(table.buffer);
  ints[0] = used.length;
  for (const [j, t] of used.entries()) {
    const i = 2 + 12 * j;
    ints[i] = t.id; ints[i + 1] = t.tint;
    scale.set([t.x, t.y, t.z, t.sx, t.sy, t.sz], i + 2);
    rotation[i / 2 + 4] = t.c; rotation[i / 2 + 5] = t.s;
  }
  return { table, out };
}
export function readTrees(bytes: Uint8Array, expected: number) {
  const a = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = a.getUint32(0, true), end = 8 + 48 * n, trees: Tree[] = [];
  if (n > 16383 || end + expected !== bytes.length) throw new Error("Bad foliage table");
  for (let i = 8; i < end; i += 48) trees.push({
    id: a.getUint32(i, true), tint: a.getUint32(i + 4, true),
    x: a.getFloat32(i + 8, true), y: a.getFloat32(i + 12, true), z: a.getFloat32(i + 16, true),
    sx: a.getFloat32(i + 20, true), sy: a.getFloat32(i + 24, true), sz: a.getFloat32(i + 28, true),
    c: a.getFloat64(i + 32, true), s: a.getFloat64(i + 40, true),
  });
  return { trees, residual: bytes.subarray(end) };
}

// Multiply instead of calling pow in the decoder. Only IEEE arithmetic and
// the serialized rotation participate in reconstruction on Mac and Windows.
const growth = [1];
while (growth.length < 24) growth.push(growth.at(-1)! * Math.SQRT2);
const zig = (d: number) => ((d << 1) ^ (d >> 31)) >>> 0, unzig = (d: number) => (d >>> 1) ^ -(d & 1);
export function transform(bytes: Uint8Array, vertices: number, kit: Library, trees: Tree[], decode: boolean) {
  const u = new Uint32Array(bytes.buffer, bytes.byteOffset, vertices * 8), pos = new Float64Array(21);
  const aux = new Float32Array(3), bits = new Uint32Array(aux.buffer), oct = new Int16Array(2);
  for (let k = 0; k < vertices; k++) {
    const code = u[8 * k + 7];
    if (!code) continue;
    if (decode) u[8 * k + 7] = 0;
    const p = trees[(code >>> 18) - 1], m = p && kit.get(p.id), v = (code & 8191) * 3, shift = (code >>> 13) & 31;
    if (!m || k + m.size > vertices || v + m.size > m.position.length / 3 || shift > 23) throw new Error("Bad foliage reference");
    positions(p, m, v, pos);
    const grow = growth[shift], surf = m.surf!, paint = m.paint!;
    for (let j = 0; j < m.size; j++) {
      const i = (k + j) * 8, offset = (v + j) * 4, n = (v + j) * 3;
      for (let c = 0; c < 3; c++) {
        const center = pos[18 + c], value = pos[j * 3 + c];
        aux[c] = (shift ? center + (value - center) * grow : value) + 0;
        u[i + c] = decode ? bits[c] + unzig(u[i + c]) : zig(u[i + c] - bits[c]);
      }
      const a = m.normal[n] / p.sx, b = m.normal[n + 1] / p.sy, d = m.normal[n + 2] / p.sz;
      octEncode(a * p.c + d * p.s, b, d * p.c - a * p.s, oct, 0);
      u[i + 3] ^= (oct[0] & 65535) | oct[1] << 16;
      if (surf[offset + 3] >= 128) u[i + 5] ^= round(surf[offset] * (p.tint >> 16 & 255) / 255)
        | round(surf[offset + 1] * (p.tint >> 8 & 255) / 255) << 8 | round(surf[offset + 2] * (p.tint & 255) / 255) << 16
        | (surf[offset + 3] - 128) << 24;
      u[i + 6] ^= paint[offset] | paint[offset + 1] << 8 | paint[offset + 2] << 16 | paint[offset + 3] << 24;
    }
    k += m.size - 1;
  }
  return bytes;
}
