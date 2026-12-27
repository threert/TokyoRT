// A sculpted part as a mesh with the city's vertex data.
import { mesh, ready as sculptReady } from "@threert/sculpt";
import type { MeshData } from "@threert/three/virtual";
import { matOf } from "../mats.ts";
import type { Piece } from "./index.ts";

export const ready = sculptReady;
export function pieceMesh(piece: Piece): MeshData {
  if (piece.mesh) return piece.mesh();
  const cell = piece.cell ?? 0.01, m = mesh(piece.field!, { cell, reach: Math.max(0.05, cell * 8), /* The shade in its corners stays in its corners: at the usual weight a flat panel took the shade of whichever corner was left, and half the city looked soiled. */ maskWeight: cell * 15 });
  // A triangle is of one stuff: where two meet, the vertices there are doubled, so that a simpler mesh keeps the line.
  let index = m.index; const id = new Map<number, number>(), from: number[] = [], kind: number[] = [], out = new Uint32Array(index.length);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = index.subarray(t, t + 3), p = m.paint[b] === m.paint[c] ? m.paint[b] : m.paint[a];
    for (let k = 0; k < 3; k++) { const v = index[t + k], key = v * 256 + p; let j = id.get(key); if (j === undefined) { id.set(key, j = from.length); from.push(v); kind.push(p); } out[t + k] = j; }
  }
  index = out; const N = from.length, position = new Float32Array(N * 3), normal = new Float32Array(N * 3), surf = new Uint8Array(N * 4), paint = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) { const v = from[i], a = matOf(kind[i]); position.set(m.position.subarray(v * 3, v * 3 + 3), i * 3); normal.set(m.normal.subarray(v * 3, v * 3 + 3), i * 3); surf.set([...a.tint, a.layer], i * 4); paint.set([a.rough, m.cavity[v], m.edge[v], a.extra], i * 4); }
  if (piece.back) {
    const keep: number[] = [];
    for (let t = 0; t < index.length; t += 3) { const [a, b, c] = index.subarray(t, t + 3); if (normal[a * 3 + 2] + normal[b * 3 + 2] + normal[c * 3 + 2] > -2.4) keep.push(a, b, c); }
    index = Uint32Array.from(keep);
  }
  const own = { position, normal, surf, paint, index };
  return piece.films ? joined(own, piece.films()) : own;
}
export function joined(a: MeshData, b: MeshData): MeshData {
  const both = <T extends Float32Array | Uint8Array | Uint32Array>(x: T, y: ArrayLike<number>): T => { const o = new (x.constructor as any)(x.length + y.length); o.set(x); o.set(y, x.length); return o; }, n = a.position.length / 3;
  return { position: both(a.position as Float32Array, b.position), normal: both(a.normal as Float32Array, b.normal!), surf: both(a.surf as Uint8Array, b.surf!), paint: both(a.paint as Uint8Array, b.paint!), ...((a.uv || b.uv?.some(v => v)) && { uv: both(a.uv ?? new Float32Array(n * 2), b.uv ?? new Float32Array(b.position.length / 3 * 2)) }), index: both(a.index as Uint32Array, Array.from(b.index as ArrayLike<number>, i => i + n)) };
}
