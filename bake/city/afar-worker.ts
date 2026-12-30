// The city as it is seen from half a kilometre and more, and where no cells are baked from the street as well: volumes with their
// balconies and parapets, walls that the shader opens windows in, the ground by the outlines of the map, the trees that stand there
// with fewer and larger leaves. A job is a square of 512 m: its sixteen blocks, and one mesh for all of them from most of a kilometre on,
// in which a tree is a tuft.
import { closeSync, openSync, readSync } from "node:fs";
import { createDecoded, cutMesh, decodeStep, type MeshData, type MeshRecord } from "@threert/three/virtual";
import { buildVirtualMesh, ready, type Built } from "@threert/three/virtual/build";
import { CALM, EMISSIVE, FACADE, POSTERS, SIGN, TUFT, layer } from "../layers.ts";
import { Builder, concat, look, placedMesh, type Look, type V3 } from "./build.ts";
import { distant } from "./building.ts";
import { City, Dice, type Shared, type Sign } from "./data.ts";
import { ready as farReady, reduced, sparse } from "./far.ts";
import { viaducts } from "./highway.ts";
import { landmarks, replaced } from "./landmarks.ts";
import { plain } from "./plain.ts";
import { railways } from "./rail.ts";
import { shell, type Shell } from "./shell.ts";
import { COLORS, fontFor } from "./signs.ts";
import { grown, prop } from "./street.ts";
import { write } from "./text.ts";

export const BLOCK = 128, QUARTER = 512, DISTRICT = 2048;
export type Afar = { built: Built; /** The crowns of its trees: a crowd, simplified in its own way. */ leaves?: Built; rays: Shell };
/** A quarter, or a district made of the quarters in `bin`. */
export type AfarJob = { x: number; z: number } | { x: number; z: number; bin: string; quarters: { x: number; z: number; mesh: MeshRecord }[] };
export type AfarResult = { blocks: ({ x: number; z: number } & Afar)[]; whole?: Afar; triangles: number };
type Placed = { x: number; z: number; mesh: MeshData };
/** What `paint` is of a wall are numbers, and one is as good as another. */
const WEIGHTS = { normal: 0.3, surf: 0.8, paint: 0.02 };
/** From six metres of error on, no line between two materials is kept: else a district never gets simpler than its streets, and the beginning
 *  of all of them is read at the start. A builder that does not know `blend` leaves it out. */
const COARSE = { weights: WEIGHTS, blend: 6 };
/** What a crown is from most of a kilometre on. */
const LEAF: Record<string, [number, number, number]> = { zelkova: [86, 92, 48], ginkgo: [150, 124, 46], mast: [58, 82, 40], camphor: [74, 92, 46], oak: [58, 82, 40], cherry: [92, 88, 46] };
/** Leaves of a crown along a street, and in a park, where they stand by the hundred. */
export const SPRAYS = 450, WOODS = 220;
/** What a street has besides: poles, lamps, signals, machines that sell drinks. */
const STANDS = new Set([1, 2, 3, 4, 6, 9]), STANDING = /^(road\.(pole|light|signal|pedsignal|transformer|stop|limit|noparking)|lamp\.pole|prop\.(vending|recycling|busstop|postbox))$/;

/** Meshes at places, as one. */
const joined = (parts: Placed[]) => concat(parts.map(({ x, z, mesh }) => { const position = mesh.position.slice(); for (let i = 0; i < position.length; i += 3) { position[i] += x; position[i + 2] += z; } return { ...mesh, position }; }));

/** One set of numbers for all walls that touch, that of the largest. The simplifier takes two walls with numbers of their own for two
 *  materials, and never moves the line between those: a house of four could not become a box, nor a box nothing. From two kilometres
 *  nobody counts the bays, and the shader sees by itself which way a wall runs. */
function alike(m: MeshData): MeshData {
  const n = m.position.length / 3, P = m.position, surf = m.surf!.slice(), paint = m.paint!.slice(), uv = m.uv!.slice(), up = Uint32Array.from({ length: n }, (_, i) => i), find = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, wall = (i: number) => surf[i * 4 + 3] === FACADE;
  const at = new Map<string, number>(); for (let i = 0; i < n; i++) if (wall(i)) { const k = `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`, o = at.get(k); if (o === undefined) at.set(k, i); else up[find(i)] = find(o); }
  const sizes = new Map<number, Map<string, { area: number; of: number }>>(), T = m.index, faces = (f: (a: number, b: number, c: number) => void) => { for (let t = 0; t < T.length; t += 3) if (wall(T[t]) && wall(T[t + 1]) && wall(T[t + 2])) f(T[t], T[t + 1], T[t + 2]); };
  faces((a, b, c) => { up[find(b)] = find(a); up[find(c)] = find(a); });
  faces((a, b, c) => { const u = [0, 1, 2].map(k => P[b * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map(k => P[c * 3 + k] - P[a * 3 + k]), area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]), key = `${uv[a * 2]},${uv[a * 2 + 1]},${paint.subarray(a * 4, a * 4 + 4)},${surf.subarray(a * 4, a * 4 + 3)}`, root = find(a); let s = sizes.get(root); if (!s) sizes.set(root, s = new Map()); const e = s.get(key); if (e) e.area += area; else s.set(key, { area, of: a }); });
  const best = new Map([...sizes].map(([root, s]) => [root, [...s.values()].reduce((a, b) => b.area > a.area ? b : a).of]));
  for (let i = 0; i < n; i++) if (wall(i)) { const o = best.get(find(i)); if (o === undefined) continue; for (let c = 0; c < 4; c++) { surf[i * 4 + c] = m.surf![o * 4 + c]; paint[i * 4 + c] = m.paint![o * 4 + c]; } for (const c of [0, 1]) uv[i * 2 + c] = m.uv![o * 2 + c]; }
  return { ...m, surf, paint, uv };
}
/** A mesh that was baked, as it is with some error. */
function cutOf(f: number, r: MeshRecord, error: number): MeshData {
  const d = createDecoded(r, r.steps.length); r.steps.forEach((s, k) => { const b = new Uint8Array(s.bytes); readSync(f, b, 0, s.bytes, r.offset + s.offset); decodeStep(r, k, b, d); }); return cutMesh(d, error);
}

/** A lit case with its letters on it, or a picture. One that stands out from the wall has both on either side. */
function sign(b: Builder, s: Sign) {
  const d = new Dice(s.x, s.y, s.z), [ground, ink] = COLORS[s.color] ?? COLORS[2], out = s.style === 1 && !!s.text, w = s.w / 2, h = s.h / 2, [tx, tz] = out ? [s.nx, s.nz] : [s.nz, -s.nx], [nx, nz] = out ? [-s.nz, s.nx] : [s.nx, s.nz], x = s.x + s.nx * (out ? 0.15 + w : 0.3), z = s.z + s.nz * (out ? 0.15 + w : 0.3), D = 0.09;
  const P = (a: number, v: number, o: number): V3 => [x + tx * a + nx * o, s.y + v, z + tz * a + nz * o], side = look(0x8a8c8c, layer.paint, 0.6), face = s.text ? look(ground, EMISSIVE, 0.4, 0.14) : side;
  for (const f of out ? [1, -1] : [1]) {
    if (s.text) {
      b.quad(P(-w * f, -h, D * f), P(w * f, -h, D * f), P(w * f, h, D * f), P(-w * f, h, D * f), face);
      const g = new Builder(b.ox, b.oz); write(g, { o: [x + nx * f * (D + 0.03), 0, z + nz * f * (D + 0.03)], tx: tx * f, tz: tz * f, nx: nx * f, nz: nz * f }, s.text, 0, s.y, s.w * 0.92, s.h * (s.h > s.w * 1.4 ? 0.94 : 0.8), { font: fontFor(s.text, d), look: look(ink, EMISSIVE, 0.4, 0.2), raise: 0, vertical: s.h > s.w * 1.4 }); if (g.idx.length) b.add(reduced(g.mesh(), 0.03, 0.1));
      continue;
    }
    // Boards much longer than wide carry several pictures.
    const across = s.w > s.h, n = Math.max(1, Math.round(Math.max(s.w / s.h, s.h / s.w) * 0.85));
    for (let i = 0; i < n; i++) { const [a0, a1, c0, c1] = across ? [-w + s.w * i / n, -w + s.w * (i + 1) / n, -h, h] : [-w, w, -h + s.h * i / n, -h + s.h * (i + 1) / n], k = s.w * s.h > 12 ? CALM + d.int(POSTERS - CALM) : d.int(POSTERS), r = (a1 - a0) / (c1 - c0), cu = r < 1 ? (1 - r) / 2 : 0, cv = r > 1 ? (1 - 1 / r) / 2 : 0; b.quad(P(a0, c0, D), P(a1, c0, D), P(a1, c1, D), P(a0, c1, D), { ...look(0xffffff, SIGN, 0.4), extra: 90, cavity: k }, k, [cu, cv, 1 - cu, 1 - cv]); }
  }
  for (const f of [1, -1]) { b.quad(P(w * f, -h, D * f), P(w * f, -h, -D * f), P(w * f, h, -D * f), P(w * f, h, D * f), side); b.quad(P(-w * f, h * f, D), P(w * f, h * f, D), P(w * f, h * f, -D), P(-w * f, h * f, -D), side); }
  if (!out) b.quad(P(w, -h, -D), P(-w, -h, -D), P(-w, h, -D), P(w, h, -D), side);
}

export default async (data: { tiles: string; shared: Shared; mean: number[][]; /** The kit as it is from afar. */ kit: Map<string, MeshData> }) => {
  await ready; await farReady; const city = new City(data.tiles, data.shared), thin = new Map<string, MeshData>();
  const crown = (kind: string, most: number) => { const k = `${kind} ${most}`; let m = thin.get(k); if (!m) thin.set(k, m = sparse(data.kit.get(`leaf.${kind}`)!, most)); return m; };
  const block = (x: number, z: number): { mesh: MeshData; /** Its trees as they are from further off. */ tufts?: MeshData; leaves?: MeshData } => {
    const x0 = x * BLOCK, z0 = z * BLOCK, b = new Builder(x0, z0), tufts = new Builder(x0, z0), leaves: MeshData[] = [], here = (px: number, pz: number) => px >= x0 && px < x0 + BLOCK && pz >= z0 && pz < z0 + BLOCK;
    { const g = new Builder(x0, z0); plain(g, city, BLOCK); if (g.idx.length) b.add(reduced(g.mesh(), 0.03, 0.1)); }
    for (const t of city.around(x0, z0, x0 + BLOCK, z0 + BLOCK)) {
      for (const q of t.buildings) if (here(q.x, q.z) && !replaced(q)) distant(b, city, q);
      for (const s of t.signs) if (here(s.x, s.z) && s.w * s.h > 0.8) sign(b, s);
      const street = new Builder(x0, z0); for (const p of t.props) if (STANDS.has(p.kind) && here(p.x, p.z)) prop(street, city, p);
      for (const p of street.placed) if (STANDING.test(p.piece)) b.add(placedMesh(data.kit.get(p.piece)!, p));
      for (const p of t.props) if (p.kind === 0 && here(p.x, p.z)) {
        const d = new Dice(p.x, p.z, p.kind), { kind, size, turn: way, gone, tint } = grown(p, d), y = city.ground(p.x, p.z), s = size.sy, c = LEAF[kind.replace(/\d+$/, "")]; if (gone) continue;
        const at = { piece: kind, x: p.x - x0, y: y - 0.03, z: p.z - z0, turn: way, ...size, tint: 0xffffff, seed: 0 }; b.add(placedMesh(data.kit.get(`tree.${kind}`)!, at)); leaves.push(placedMesh(crown(kind, p.variant > 1 ? WOODS : SPRAYS), { ...at, tint }));
        // From further off a ball for its middle, dark below, and tufts that stand out of it.
        const ball = (X: number, Y: number, Z: number, r: number, h: number, N: number, levels: number[], shade: number) => {
          const turn = d.next() * 6.28, v = (u: number, a: number, q: number) => { const k = Math.sqrt(Math.max(0, 1 - u * u)), n: V3 = [Math.cos(a) * k, u, Math.sin(a) * k], t = shade * (0.7 + 0.3 * u) * d.range(0.86, 1.14); return tufts.vertex(X + n[0] * r * q, Y + n[1] * h * q, Z + n[2] * r * q, ...n, { tint: c.map(x => Math.min(255, Math.round(x * t))) as [number, number, number], layer: TUFT, rough: 230, extra: 0 }); };
          const T = v(1, 0, d.range(0.9, 1.08)), L = v(-1, 0, 0.9), R = levels.map((u, k) => Array.from({ length: N }, (_, i) => v(u + d.range(-0.1, 0.1), turn + (i + (k % 2) / 2 + d.range(-0.16, 0.16)) * 6.2832 / N, d.range(0.8, 1.2))));
          for (let i = 0; i < N; i++) { const e = (i + 1) % N; tufts.tri(T, R[0][e], R[0][i]); tufts.tri(L, R[R.length - 1][i], R[R.length - 1][e]); for (let k = 0; k + 1 < R.length; k++) { const A = R[k], B = R[k + 1]; if (k % 2 === 0) { tufts.tri(A[i], A[e], B[i]); tufts.tri(A[e], B[e], B[i]); } else { tufts.tri(A[i], A[e], B[e]); tufts.tri(A[i], B[e], B[i]); } } }
        };
        ball(p.x, y + 5.5 * s, p.z, 2.5 * s, 2.9 * s, 6, [0.62, 0, -0.62], 0.86); const N = 5, from = d.next() * 6.28;
        for (let i = 0; i < N; i++) { const a = from + (i + d.range(-0.25, 0.25)) * 6.2832 / N, o = d.range(1.5, 2.1) * s, r = d.range(0.95, 1.5) * s; ball(p.x + Math.cos(a) * o, y + (5.2 + d.range(-1.3, 2.1)) * s, p.z + Math.sin(a) * o, r, r * d.range(0.8, 1.05), 5, [0.45, -0.45], d.range(0.86, 1.16)); }
      }
    }
    // Railways: the bed, and the walls or girders that carry it.
    for (const t of railways(city).tracks) for (let i = 0; i + 1 < t.posts.length; i += 3) {
      const p = t.posts[i], q = t.posts[Math.min(i + 3, t.posts.length - 1)]; if (!here((p.x + q.x) / 2, (p.z + q.z) / 2)) continue; const P = (o: typeof p, u: number, v: number): V3 => [o.x + o.rx * u, o.y + v, o.z + o.rz * u], bed = look(0x5e5248, layer.gravel, 0.95), wall = t.bridge ? look(0x86938c, 61, 0.7) : look(0x8b877e, layer.concreteWorn, 0.95);
      b.quad(P(p, -p.left, -0.2), P(p, p.right, -0.2), P(q, q.right, -0.2), P(q, -q.left, -0.2), bed); const low = (o: typeof p) => t.bridge ? -1.5 : Math.min(-0.3, o.ground - o.y - 0.5);
      if (p.openR) b.quad(P(p, p.right, 0.1), P(p, p.right, low(p)), P(q, q.right, low(q)), P(q, q.right, 0.1), wall); if (p.openL) b.quad(P(p, -p.left, low(p)), P(p, -p.left, 0.1), P(q, -q.left, 0.1), P(q, -q.left, low(q)), wall);
    }
    viaducts(b, city, here); return { mesh: b.mesh(), ...(leaves.length && { tufts: tufts.mesh(), leaves: concat(leaves) }) };
  };
  // To simplify a lattice is to tear it: each distance has bars that are wide enough for it.
  const signs = (m: MeshData, x: number, z: number, size: number, fat: number) => { const b = new Builder(x, z); landmarks(b, city, x, z, size, true, fat); return b.idx.length ? concat([m, b.mesh()]) : m; };
  return (job: AfarJob): AfarResult => {
    const { x, z } = job;
    if ("bin" in job) { const f = openSync(job.bin, "r"), m = reduced(alike(joined(job.quarters.map(q => ({ x: q.x * QUARTER - x * DISTRICT, z: q.z * QUARTER - z * DISTRICT, mesh: cutOf(f, q.mesh, 1.5) })))), 1.5, 0.8); closeSync(f); return { blocks: [], whole: { built: buildVirtualMesh(signs(m, x * DISTRICT, z * DISTRICT, DISTRICT, 1.7), { name: `d_${x}_${z}`, error: 2.2, ...COARSE }), rays: shell(reduced(m, 4, 0.8), data.mean) }, triangles: m.index.length / 3 }; }
    const N = QUARTER / BLOCK, parts: Placed[] = [], blocks: AfarResult["blocks"] = []; let triangles = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const X = x * N + i, Z = z * N + j; if (!city.tile(Math.floor(X * BLOCK / 256), Math.floor(Z * BLOCK / 256))) continue;
      const { mesh, tufts, leaves } = block(X, Z); if (!mesh.index.length) continue; const all = tufts ? concat([mesh, tufts]) : mesh; parts.push({ x: i * BLOCK, z: j * BLOCK, mesh: all }); triangles += (mesh.index.length + (leaves?.index.length ?? 0)) / 3;
      blocks.push({ x: X, z: Z, built: buildVirtualMesh(signs(mesh, X * BLOCK, Z * BLOCK, BLOCK, 0.4), { name: `b_${X}_${Z}`, error: 0.07, weights: WEIGHTS }), ...(leaves && { leaves: buildVirtualMesh(leaves, { name: `l_${X}_${Z}`, aggregate: 0.3, finest: 0.3 }) }), rays: shell(reduced(all, 0.35, 0.2), data.mean) });
    }
    if (!parts.length) return { blocks, triangles };
    const all = reduced(joined(parts), 0.5, 0.4), slim = reduced(all, 1.5, 0.8);
    return { blocks, whole: { built: buildVirtualMesh(signs(all, x * QUARTER, z * QUARTER, QUARTER, 0.9), { name: `q_${x}_${z}`, error: 0.6, ...COARSE }), rays: shell(slim, data.mean) }, triangles };
  };
};
