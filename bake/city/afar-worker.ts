// The city as it is seen from half a kilometre and more: volumes, roofs, the ground in patches, trees as tufts. A job is a
// square of 512 m: its sixteen blocks, and one mesh for all of them from most of a kilometre on.
import type { MeshData } from "@threert/three/virtual";
import { buildVirtualMesh, ready, type Built } from "@threert/three/virtual/build";
import { FACADE, STREET, TUFT } from "../layers.ts";
import { Builder, concat, look, type Look, type V3 } from "./build.ts";
import { distant } from "./building.ts";
import { City, Dice, GREEN, ISLAND, RAIL, ROAD, SEA, TIDE, WALK, WATER, type Shared } from "./data.ts";
import { ready as farReady, reduced } from "./far.ts";
import { viaducts } from "./highway.ts";
import { landmarks, replaced } from "./landmarks.ts";
import { railways } from "./rail.ts";
import { shell, type Shell } from "./shell.ts";
import { COLORS } from "./signs.ts";

export const BLOCK = 128, QUARTER = 512, DISTRICT = 2048;
export type Afar = { built: Built; rays: Shell };
export type AfarJob = { x: number; z: number } | { x: number; z: number; parts: Placed[] };
export type AfarResult = { blocks: ({ x: number; z: number } & Afar)[]; whole?: Afar; /** What a district is made of. */ slim?: MeshData; triangles: number };
export type Placed = { x: number; z: number; mesh: MeshData };
const WEIGHTS = { normal: 0.3, surf: 0.8, paint: 0.4 };
const GROUND = new Map<number, Look>([[ROAD, look(0x4a4a4c, STREET, 0.95)], [WALK, look(0x7d786f, STREET, 0.95)], [ISLAND, look(0x726f69, STREET, 0.95)], [GREEN, look(0x4c5a34, 61, 1)], [RAIL, look(0x5a5048, 61, 0.95)], [WATER, look(0x23322f, 60, 0.05)], [SEA, look(0x23322f, 60, 0.05)]]), QUAY = look(0x8f8b81, 61, 0.95), LAND = 0, LOT = look(0x67635b, 61, 0.95), LEAF: [number, number, number][] = [[74, 92, 46], [150, 124, 46], [58, 82, 40], [86, 92, 48]];

/** Meshes at places, as one. */
const joined = (parts: Placed[]) => concat(parts.map(({ x, z, mesh }) => { const position = mesh.position.slice(); for (let i = 0; i < position.length; i += 3) { position[i] += x; position[i + 2] += z; } return { ...mesh, position }; }));

export default async (data: { tiles: string; shared: Shared; mean: number[][] }) => {
  await ready; await farReady; const city = new City(data.tiles, data.shared);
  const block = (x: number, z: number): MeshData => {
    const x0 = x * BLOCK, z0 = z * BLOCK, b = new Builder(x0, z0), here = (px: number, pz: number) => px >= x0 && px < x0 + BLOCK && pz >= z0 && pz < z0 + BLOCK, G = 4, kind = (px: number, pz: number) => { const n = new Map<number, number>(); for (const [a, c] of [[1, 1], [3, 1], [1, 3], [3, 3], [2, 2]]) { const k = city.kindAt(px + a, pz + c); n.set(k, (n.get(k) ?? 0) + 1); } return [...n].sort((a, c) => c[1] - a[1])[0][0]; };
    const p = (a: number, c: number, k: number): V3 => { const X = x0 + a * G, Z = z0 + c * G; return [X, k === SEA ? TIDE : k === WATER ? city.water(X, Z) : city.ground(X, Z) - 0.1, Z]; }, wet = (k: number) => k === SEA || k === WATER;
    for (let j = 0; j < BLOCK / G; j++) for (let i = 0; i < BLOCK / G; i++) { const k = kind(x0 + i * G, z0 + j * G);
      // The land stands over water on a wall.
      if (wet(k)) for (const [a, c, e, f, di, dj] of [[i, j, i + 1, j, 0, -1], [i + 1, j + 1, i, j + 1, 0, 1], [i, j + 1, i, j, -1, 0], [i + 1, j, i + 1, j + 1, 1, 0]]) if (kind(x0 + (i + di) * G, z0 + (j + dj) * G) !== SEA && kind(x0 + (i + di) * G, z0 + (j + dj) * G) !== WATER) { const A = p(a, c, LAND), B = p(e, f, LAND), la = p(a, c, k)[1], lb = p(e, f, k)[1]; if (Math.max(A[1] - la, B[1] - lb) > 0.1) b.quad([A[0], la - 0.4, A[2]], [B[0], lb - 0.4, B[2]], B, A, QUAY); }
      b.quad(p(i, j + 1, k), p(i + 1, j + 1, k), p(i + 1, j, k), p(i, j, k), GROUND.get(k) ?? LOT); }
    for (const t of city.around(x0, z0, x0 + BLOCK, z0 + BLOCK)) {
      for (const q of t.buildings) if (here(q.x, q.z) && !replaced(q)) distant(b, city, q);
      for (const s of t.signs) if (here(s.x, s.z) && s.w * s.h > 3) { const d = new Dice(s.x, s.z), c = s.text ? COLORS[s.color]?.[0] ?? 0xffffff : d.pick([0xb8a8c8, 0xc8d0d4, 0xd06a4a, 0x5a8ab8, 0xd8c070]), h = s.h / 2, w = s.w / 2, tx = s.nz, tz = -s.nx, P = (a: number, v: number): V3 => [s.x + tx * a + s.nx * 0.4, s.y + v, s.z + tz * a + s.nz * 0.4]; b.quad(P(-w, -h), P(w, -h), P(w, h), P(-w, h), look(c, 41, 0.4, 0.12)); }
      for (const p of t.props) if (p.kind === 0 && here(p.x, p.z)) {
        // A crown: a ball for its middle, dark below, and tufts that stand out of it.
        const d = new Dice(p.x, p.z, p.kind), s = p.scale * (p.variant > 1 ? 1.15 : 0.86) * d.range(0.85, 1.05), y = city.ground(p.x, p.z), c = d.pick(LEAF);
        const ball = (X: number, Y: number, Z: number, r: number, h: number, N: number, levels: number[], shade: number) => {
          const turn = d.next() * 6.28, v = (u: number, a: number, q: number) => { const k = Math.sqrt(Math.max(0, 1 - u * u)), n: V3 = [Math.cos(a) * k, u, Math.sin(a) * k], t = shade * (0.7 + 0.3 * u) * d.range(0.86, 1.14); return b.vertex(X + n[0] * r * q, Y + n[1] * h * q, Z + n[2] * r * q, ...n, { tint: c.map(x => Math.min(255, Math.round(x * t))) as [number, number, number], layer: TUFT, rough: 230, extra: 0 }); };
          const T = v(1, 0, d.range(0.9, 1.08)), L = v(-1, 0, 0.9), R = levels.map((u, k) => Array.from({ length: N }, (_, i) => v(u + d.range(-0.1, 0.1), turn + (i + (k % 2) / 2 + d.range(-0.16, 0.16)) * 6.2832 / N, d.range(0.8, 1.2))));
          for (let i = 0; i < N; i++) { const e = (i + 1) % N; b.tri(T, R[0][e], R[0][i]); b.tri(L, R[R.length - 1][i], R[R.length - 1][e]); for (let k = 0; k + 1 < R.length; k++) { const A = R[k], B = R[k + 1]; if (k % 2 === 0) { b.tri(A[i], A[e], B[i]); b.tri(A[e], B[e], B[i]); } else { b.tri(A[i], A[e], B[e]); b.tri(A[i], B[e], B[i]); } } }
        };
        ball(p.x, y + 5.5 * s, p.z, 2.5 * s, 2.9 * s, 6, [0.62, 0, -0.62], 0.86); const N = 5, from = d.next() * 6.28;
        for (let i = 0; i < N; i++) { const a = from + (i + d.range(-0.25, 0.25)) * 6.2832 / N, o = d.range(1.5, 2.1) * s, r = d.range(0.95, 1.5) * s; ball(p.x + Math.cos(a) * o, y + (5.2 + d.range(-1.3, 2.1)) * s, p.z + Math.sin(a) * o, r, r * d.range(0.8, 1.05), 5, [0.45, -0.45], d.range(0.86, 1.16)); }
      }
    }
    // Railways: the bed, and the walls or girders that carry it.
    for (const t of railways(city).tracks) for (let i = 0; i + 1 < t.posts.length; i += 3) {
      const p = t.posts[i], q = t.posts[Math.min(i + 3, t.posts.length - 1)]; if (!here((p.x + q.x) / 2, (p.z + q.z) / 2)) continue; const P = (o: typeof p, u: number, v: number): V3 => [o.x + o.rx * u, o.y + v, o.z + o.rz * u], bed = look(0x5e5248, 61, 0.95), wall = t.bridge ? look(0x86938c, 61, 0.7) : look(0x8b877e, 61, 0.95);
      b.quad(P(p, -p.left, -0.2), P(p, p.right, -0.2), P(q, q.right, -0.2), P(q, -q.left, -0.2), bed); const low = (o: typeof p) => t.bridge ? -1.5 : Math.min(-0.3, o.ground - o.y - 0.5);
      if (p.openR) b.quad(P(p, p.right, 0.1), P(p, p.right, low(p)), P(q, q.right, low(q)), P(q, q.right, 0.1), wall); if (p.openL) b.quad(P(p, -p.left, low(p)), P(p, -p.left, 0.1), P(q, -q.left, 0.1), P(q, -q.left, low(q)), wall);
    }
    viaducts(b, city, here); return b.mesh();
  };
  // To simplify a lattice is to tear it: each distance has bars that are wide enough for it.
  const signs = (m: MeshData, x: number, z: number, size: number, fat: number) => { const b = new Builder(x, z); landmarks(b, city, x, z, size, true, fat); return b.idx.length ? concat([m, b.mesh()]) : m; };
  return (job: AfarJob): AfarResult => {
    const { x, z } = job;
    if ("parts" in job) { const m = reduced(joined(job.parts), 1.5, 0.8); return { blocks: [], whole: { built: buildVirtualMesh(signs(m, x * DISTRICT, z * DISTRICT, DISTRICT, 1.7), { name: `d_${x}_${z}`, error: 2.2, weights: WEIGHTS }), rays: shell(reduced(m, 4, 0.8), data.mean) }, triangles: m.index.length / 3 }; }
    const N = QUARTER / BLOCK, parts: Placed[] = [], blocks: AfarResult["blocks"] = []; let triangles = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const X = x * N + i, Z = z * N + j; if (!city.tile(Math.floor(X * BLOCK / 256), Math.floor(Z * BLOCK / 256))) continue;
      const mesh = block(X, Z); if (!mesh.index.length) continue; parts.push({ x: i * BLOCK, z: j * BLOCK, mesh }); triangles += mesh.index.length / 3;
      blocks.push({ x: X, z: Z, built: buildVirtualMesh(signs(mesh, X * BLOCK, Z * BLOCK, BLOCK, 0.4), { name: `b_${X}_${Z}`, error: 0.4, weights: WEIGHTS }), rays: shell(reduced(mesh, 0.5, 0.2), data.mean) });
    }
    if (!parts.length) return { blocks, triangles };
    const all = reduced(joined(parts), 0.5, 0.5), slim = reduced(all, 1.5, 0.8);
    return { blocks, whole: { built: buildVirtualMesh(signs(all, x * QUARTER, z * QUARTER, QUARTER, 0.9), { name: `q_${x}_${z}`, error: 0.8, weights: WEIGHTS }), rays: shell(slim, data.mean) }, slim, triangles };
  };
};
