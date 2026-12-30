// The kit as it is seen from afar: each part with few triangles, for the merged tiles and for what rays meet.
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";
import type { MeshData } from "@threert/three/virtual";
import { FACADE, SIGN } from "../layers.ts";

const S = MeshoptSimplifier as any;
export const ready = S.ready as Promise<void>;

// A table of indices plus one. Open addressing only chooses a candidate.
// Comparing the original fields preserves seams, first-use order and signed zero.
const table = (n: number) => new Uint32Array(2 ** Math.ceil(Math.log2(Math.max(2, n * 1.5))));
const mix = (x: number, y: number, z: number) => {
  const h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
  return h ^ (h >>> 16);
};
function weld(m: MeshData, uv: Float32Array, bare: boolean, remap: Uint32Array) {
  const p = m.position, surf = m.surf!, paint = m.paint!, ids = table(remap.length), mask = ids.length - 1, from: number[] = [];
  const equal = (i: number, j: number) => {
    if (p[i*3] !== p[j*3] || p[i*3+1] !== p[j*3+1] || p[i*3+2] !== p[j*3+2]) return false;
    if (bare) return true;
    const a = i * 4, b = j * 4, kind = surf[a + 3];
    for (let k = 0; k < 4; k++) if (surf[a + k] !== surf[b + k]) return false;
    if (kind !== SIGN && kind !== FACADE) return true;
    if (uv[i*2] !== uv[j*2] || uv[i*2 + 1] !== uv[j*2 + 1]) return false;
    if (kind === SIGN) return paint[a + 1] === paint[b + 1];
    for (let k = 0; k < 4; k++) if (paint[a + k] !== paint[b + k]) return false;
    return true;
  };
  for (let i = 0; i < remap.length; i++) {
    let k = mix(p[i*3] * 8192, p[i*3+1] * 8192, p[i*3+2] * 8192) & mask;
    while (ids[k] && !equal(i, from[ids[k] - 1])) k = (k + 1) & mask;
    if (!ids[k]) ids[k] = from.push(i);
    remap[i] = ids[k] - 1;
  }
  return from;
}
/** A mesh within `error` metres of another. Parts smaller than the error go; colours count, normals hardly do. */
export function reduced(m: MeshData, error: number, colour = 0.03, /** Also across seams: fewest triangles, but what is thin loses its back and then itself. Else only between them, or as if there were no colours. */ how: "hard" | "soft" | "bare" = "hard"): MeshData {
  const n = m.position.length / 3, w = 10, uvs = m.uv ?? new Float32Array(n * 2), a = new Float32Array(n * w), remap = new Uint32Array(n);
  // Seams of normals are closed: afar a crease is as good as its bevel.
  const from = weld(m, uvs, how === "bare", remap), count = from.length;
  const pos = new Float32Array(count * 3);
  from.forEach((i, j) => { pos.set(m.position.subarray(i * 3, i * 3 + 3), j * 3); for (let c = 0; c < 3; c++) { a[j * w + c] = m.normal[i * 3 + c]; a[j * w + 3 + c] = m.surf![i * 4 + c] / 255; } a[j * w + 6] = m.surf![i * 4 + 3] / 32; a[j * w + 7] = m.paint![i * 4 + 3] / 255; if (m.surf![i * 4 + 3] === SIGN) { a[j * w + 8] = uvs[i * 2]; a[j * w + 9] = uvs[i * 2 + 1]; } });
  let index = m.index.map(i => remap[i]);
  const weights = how === "bare" ? new Array(w).fill(0) : [error * 0.08, error * 0.08, error * 0.08, colour, colour, colour, colour, 0, error * 2, error * 2];
  for (const flags of [["ErrorAbsolute", "Prune"], ["ErrorAbsolute", "Prune", "Permissive"]].slice(0, how === "hard" ? 2 : 1)) index = S.simplifyWithAttributes(index, pos, 3, a.subarray(0, count * w), w, weights, new Uint8Array(count), 0, error, flags)[0];
  const used = new Uint32Array(count), list: number[] = [], out = new Uint32Array(index.length);
  for (let i = 0; i < index.length; i++) {
    const v = index[i];
    if (!used[v]) used[v] = list.push(from[v]);
    out[i] = used[v] - 1;
  }
  // Corners that lost their bevels need the normals of their faces.
  const flat = facet({ position: pick(m.position, list, 3), normal: pick(m.normal, list, 3), surf: pick(m.surf!, list, 4), paint: pick(m.paint!, list, 4), uv: pick(uvs, list, 2), index: out });
  return flat;
}
/** Connected pieces with their axis-aligned extents, including vertices within one rounding cell. */
function components(m: MeshData, scale: number) {
  const P = m.position, I = m.index, n = P.length / 3;
  const up = new Uint32Array(n), ids = table(n), mask = ids.length - 1;
  const find = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) {
    const x = Math.round(P[i*3] * scale), y = Math.round(P[i*3+1] * scale), z = Math.round(P[i*3+2] * scale);
    let k = mix(x, y, z) & mask;
    while (ids[k]) {
      const j = (ids[k] - 1) * 3;
      if (Math.round(P[j] * scale) === x && Math.round(P[j+1] * scale) === y && Math.round(P[j+2] * scale) === z) break;
      k = (k + 1) & mask;
    }
    if (!ids[k]) ids[k] = i + 1;
    up[i] = ids[k] - 1;
  }
  for (let t = 0; t < I.length; t += 3) { up[find(I[t + 1])] = find(I[t]); up[find(I[t + 2])] = find(I[t]); }
  const box = new Float32Array(n * 6).fill(-Infinity); for (const i of I) { const r = find(i) * 6; for (let c = 0; c < 3; c++) { box[r + c] = Math.max(box[r + c], -P[i * 3 + c]); box[r + 3 + c] = Math.max(box[r + 3 + c], P[i * 3 + c]); } }
  return { find, box };
}
/** What rays meet of the walls and the ground of a cell. Long pieces are kept to a centimetre, for light starts on what is drawn;
 *  what is fixed to them (letters, frames, hinges) as well as its size asks for, and screws and thin things a hand long not at all.
 *  With more than `most` triangles all of it gets coarser: they lie in memory beside every other cell that is near. */
export function met(m: MeshData, most = 130_000, close: readonly [number,number][] = []): MeshData[] {
  const P = m.position, I = m.index, n = P.length / 3, { find, box } = components(m, 2000);
  const piles: { error: number; index: number[] }[] = [{ error: 0.012, index: [] }, { error: 0.025, index: [] }, { error: 0.045, index: [] }];
  const details: number[] = [];
  let run=0;
  for (let t = 0; t < I.length; t += 3) {
    while(run<close.length && t>=close[run][1])run++;
    if(run<close.length && t>=close[run][0]){
      details.push(I[t],I[t+1],I[t+2]);
      continue;
    }
    const r = find(I[t]) * 6, x = box[r] + box[r+3], y = box[r+1] + box[r+4], z = box[r+2] + box[r+5], long = Math.max(x, y, z), wide = Math.max(Math.min(x, y), Math.min(z, Math.max(x, y))), glows = m.surf![I[t] * 4 + 3] === 41;
    if (long < 0.3 && wide < 0.12 && !glows) continue; piles[long > 12 ? 0 : long > 2.5 ? 1 : 2].index.push(I[t], I[t + 1], I[t + 2]);
  }
  const used = ({ index }: { index: number[] }): MeshData => { const ids = new Map<number, number>(), list: number[] = [], to = Uint32Array.from(index, v => { let k = ids.get(v); if (k === undefined) { ids.set(v, k = list.length); list.push(v); } return k; }); return { position: pick(P, list, 3), normal: pick(m.normal, list, 3), surf: pick(m.surf!, list, 4), paint: pick(m.paint!, list, 4), uv: pick(m.uv ?? new Float32Array(n * 2), list, 2), index: to }; };
  let out = piles.map(p => p.index.length ? reduced(used(p), p.error) : undefined);
  for (let k = 1.6; k < 5 && out.reduce((a, l) => a + (l?.index.length ?? 0) / 3, 0) > most; k *= 1.6) out = out.map((l, i) => l && l.index.length ? reduced(l, piles[i].error * (i ? k : Math.min(k, 2)), 0.01) : l);
  // Keep these receivers and blockers at the scale of the light source.
  // In particular a shelf must stop light from the bulb one level above.
  if(details.length)out.push(reduced(used({index:details}),.002,.002));
  return out.filter(l => l && l.index.length) as MeshData[];
}
/** What of it still throws a shadow that is seen from a hundred metres: without what is thinner than `wide` in two directions (frames, rails,
 *  pipes, cables) and what is small. No collapse of edges takes these away, and there are thousands on a street. Lamps stay. */
export function bulk(m: MeshData, wide: number): MeshData {
  const P = m.position, I = m.index, n = P.length / 3, { find, box } = components(m, 500);
  const index: number[] = []; for (let t = 0; t < I.length; t += 3) { const r = find(I[t]) * 6, x = box[r] + box[r+3], y = box[r+1] + box[r+4], z = box[r+2] + box[r+5], l = Math.max(x, y, z), w = Math.max(Math.min(x, y), Math.min(z, Math.max(x, y))); if ((w >= wide && l >= wide * 3) || m.surf![I[t] * 4 + 3] === 41) index.push(I[t], I[t + 1], I[t + 2]); }
  return { ...m, index: Uint32Array.from(index) };
}
/** How much of a view a mesh covers from the front, from the side and from above, in squares of `g` metres. */
export function outline(m: MeshData, box: number[], g: number): number {
  const P = m.position, I = m.index; let sum = 0;
  for (const [a, b] of [[0, 1], [0, 2], [2, 1]]) {
    const w = Math.ceil((box[a + 3] - box[a]) / g) + 2, h = Math.ceil((box[b + 3] - box[b]) / g) + 2, map = new Uint8Array(w * h), X = (v: number) => (P[v + a] - box[a]) / g + 0.5, Y = (v: number) => (P[v + b] - box[b]) / g + 0.5;
    for (let t = 0; t < I.length; t += 3) {
      const i = I[t] * 3, j = I[t + 1] * 3, k = I[t + 2] * 3, x0 = X(i), x1 = X(j), x2 = X(k), y0 = Y(i), y1 = Y(j), y2 = Y(k), s = Math.sign((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)); if (!s) continue;
      for (let q = Math.max(0, Math.floor(Math.min(y0, y1, y2))), Q = Math.min(h - 1, Math.max(y0, y1, y2)); q <= Q; q++) for (let p = Math.max(0, Math.floor(Math.min(x0, x1, x2))), R = Math.min(w - 1, Math.max(x0, x1, x2)); p <= R; p++) {
        const u = p + 0.5, v = q + 0.5; if (s * ((x1 - x0) * (v - y0) - (u - x0) * (y1 - y0)) >= 0 && s * ((x2 - x1) * (v - y1) - (u - x1) * (y2 - y1)) >= 0 && s * ((x0 - x2) * (v - y2) - (u - x2) * (y0 - y2)) >= 0) map[q * w + p] = 1;
      }
    }
    for (const v of map) sum += v;
  }
  return sum;
}
/** Triangles that a part may have for rays: a bin fewer than a stair, and a cable along a wall next to none. */
export const allowed = (name: string, size: number[]) => { if (name.startsWith("tree.")) return 2400; if (name.startsWith("car.")) return 1600; const [, wide, long] = [...size].sort((a, b) => a - b), most = Math.min(500, 30 + 220 * wide * Math.min(long, 3)); /* Behind a window there are few rays. */ return Math.max(24, name.startsWith("in.") ? most * 0.4 : most); };
/** A part as light meets it: with as few triangles as still throw its shadow. A railing, a post, a bicycle are all of tubes that
 *  are thinner than the five centimetres that do for a wall; without them a thing seems to float. */
export function shadowing(m: MeshData, { keeps = 0.82, most = 640, /** Never more than this, whatever it costs its outline. */ cap = Infinity } = {}): MeshData {
  const P = m.position, box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const i of m.index) for (let c = 0; c < 3; c++) { const v = P[i * 3 + c]; if (v < box[c]) box[c] = v; if (v > box[c + 3]) box[c + 3] = v; }
  const long = Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2]), g = Math.max(0.01, long / 400), all = outline(m, box, g); let best = reduced(m, 0.05); for (const e of [0.05, 0.07, 0.1, 0.14]) if (best.index.length / 3 > cap) best = reduced(m, e, 0, "bare"); let had = outline(best, box, g) / all; if (had >= keeps) return best;
  for (const e of [0.05, 0.03, 0.02, 0.014, 0.01, 0.007, 0.005]) {
    let n = reduced(m, e, 0.03, "soft"); if (n.index.length / 3 > most) n = reduced(m, e, 0, "bare"); if (n.index.length / 3 > most) break;
    const has = outline(n, box, g) / all; if (has > had) { best = n; had = has; } if (has >= keeps) break;
  }
  return best;
}
const pick = (a: Float32Array | Uint8Array, list: number[], k: number): any => { const o = new (a.constructor as Float32ArrayConstructor)(list.length * k); list.forEach((v, i) => { for (let c = 0; c < k; c++) o[i * k + c] = a[v * k + c]; }); return o; };
/** Vertices split where a triangle's plane is far from their normal. */
function facet(m: Required<MeshData>): MeshData {
  const pos: number[] = [], nor: number[] = [], surf: number[] = [], paint: number[] = [], uv: number[] = [], index: number[] = [], ids = new Map<string, number>();
  for (let t = 0; t < m.index.length; t += 3) {
    const v = m.index.subarray(t, t + 3), p = [...v].map(i => m.position.subarray(i * 3, i * 3 + 3));
    const ux = p[1][0] - p[0][0], uy = p[1][1] - p[0][1], uz = p[1][2] - p[0][2], vx = p[2][0] - p[0][0], vy = p[2][1] - p[0][1], vz = p[2][2] - p[0][2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) continue;
    nx /= l; ny /= l; nz /= l;
    for (const i of v) {
      const keep = m.normal[i * 3] * nx + m.normal[i * 3 + 1] * ny + m.normal[i * 3 + 2] * nz > 0.94, q = (c: number) => Math.round(c * 50);
      const k = keep ? `${i}` : `${i}|${q(nx)}|${q(ny)}|${q(nz)}`;
      let j = ids.get(k);
      if (j === undefined) { ids.set(k, j = pos.length / 3); pos.push(...m.position.subarray(i * 3, i * 3 + 3)); if (keep) nor.push(...m.normal.subarray(i * 3, i * 3 + 3)); else nor.push(nx, ny, nz); surf.push(...m.surf.subarray(i * 4, i * 4 + 4)); paint.push(...m.paint.subarray(i * 4, i * 4 + 4)); uv.push(m.uv[i * 2], m.uv[i * 2 + 1]); }
      index.push(j);
    }
  }
  return { position: Float32Array.from(pos), normal: Float32Array.from(nor), surf: Uint8Array.from(surf), paint: Uint8Array.from(paint), uv: Float32Array.from(uv), index: Uint32Array.from(index) };
}

/** What a part that lies flat in a wall looks like from the front, as a few rectangles: windows, doors, shutters. It is
 *  drawn into a grid of `cell` metres, and equal neighbours are joined. */
export function flat(m: MeshData, cell = 0.045): MeshData {
  const P = m.position, I = m.index; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const i of I) { x0 = Math.min(x0, P[i * 3]); x1 = Math.max(x1, P[i * 3]); y0 = Math.min(y0, P[i * 3 + 1]); y1 = Math.max(y1, P[i * 3 + 1]); }
  const w = Math.max(1, Math.round((x1 - x0) / cell)), h = Math.max(1, Math.round((y1 - y0) / cell)), sx = (x1 - x0) / w, sy = (y1 - y0) / h, depth = new Float32Array(w * h).fill(-Infinity), who = new Int32Array(w * h).fill(-1);
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]], ax = P[a * 3], ay = P[a * 3 + 1], bx = P[b * 3], by = P[b * 3 + 1], cx = P[c * 3], cy = P[c * 3 + 1], area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (area <= 1e-10) continue;
    for (let j = Math.max(0, Math.floor((Math.min(ay, by, cy) - y0) / sy)); j < Math.min(h, Math.ceil((Math.max(ay, by, cy) - y0) / sy)); j++) for (let i = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / sx)); i < Math.min(w, Math.ceil((Math.max(ax, bx, cx) - x0) / sx)); i++) {
      const x = x0 + (i + 0.5) * sx, y = y0 + (j + 0.5) * sy, u = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area, v = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area, q = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || q < -1e-6) continue;
      const z = u * P[a * 3 + 2] + v * P[b * 3 + 2] + q * P[c * 3 + 2], k = j * w + i; if (z > depth[k]) { depth[k] = z; who[k] = a; }
    }
  }
  const key = (i: number) => i < 0 ? "" : `${m.surf![i * 4 + 3]},${m.surf![i * 4] >> 4},${m.surf![i * 4 + 1] >> 4},${m.surf![i * 4 + 2] >> 4}`, keys = Array.from(who, key), done = new Uint8Array(w * h), pos: number[] = [], nor: number[] = [], surf: number[] = [], paint: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = keys[j * w + i]; if (!k || done[j * w + i]) continue;
    const ok = (a: number, b: number) => keys[b * w + a] === k && !done[b * w + a]; let e = i + 1; while (e < w && ok(e, j)) e++;
    let f = j + 1; for (; f < h; f++) { let all = true; for (let a = i; a < e && all; a++) all = ok(a, f); if (!all) break; }
    let z = 0; for (let b = j; b < f; b++) for (let a = i; a < e; a++) { done[b * w + a] = 1; z += depth[b * w + a]; } z /= (e - i) * (f - j);
    const v = who[j * w + i], base = pos.length / 3;
    for (const [a, b] of [[i, j], [e, j], [e, f], [i, f]]) { pos.push(x0 + a * sx, y0 + b * sy, z); nor.push(0, 0, 1); surf.push(...m.surf!.subarray(v * 4, v * 4 + 4)); paint.push(...m.paint!.subarray(v * 4, v * 4 + 4)); uv.push(0, 0); }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { position: Float32Array.from(pos), normal: Float32Array.from(nor), surf: Uint8Array.from(surf), paint: Uint8Array.from(paint), uv: Float32Array.from(uv), index: Uint32Array.from(index) };
}

/** A plant that is a few pixels high: `most` of its leaves, each as much larger as there are fewer of them. */
export function sparse(m: MeshData, most: number): MeshData {
  const all = m.index.length / 3; if (all <= most) return m; const P = m.position, area = new Float64Array(all); let sum = 0;
  for (let t = 0; t < all; t++) { const [a, b, c] = [0, 1, 2].map(k => m.index[t * 3 + k] * 3), u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]); sum += area[t] = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; }
  // One out of every equal share of the whole area, from the first to the last leaf.
  const picked: number[] = []; let run = 0; for (let t = 0; t < all; t++) { const before = Math.floor(run / sum * most + 0.5); run += area[t]; if (Math.floor(run / sum * most + 0.5) > before) picked.push(t); }
  const from = picked.flatMap(t => [...m.index.subarray(t * 3, t * 3 + 3)]), position = pick(P, from, 3) as Float32Array, grow = Math.sqrt(sum / picked.reduce((s, t) => s + area[t], 0));
  let low = Infinity; for (let i = 1; i < P.length; i += 3) low = Math.min(low, P[i]);
  for (let i = 0; i < position.length; i += 9) for (let c = 0; c < 3; c++) { const mid = (position[i + c] + position[i + 3 + c] + position[i + 6 + c]) / 3; for (const k of [0, 3, 6]) { const v = mid + (position[i + k + c] - mid) * grow; position[i + k + c] = c === 1 ? Math.max(low, v) : v; } }
  return { position, normal: pick(m.normal, from, 3), surf: pick(m.surf!, from, 4), paint: pick(m.paint!, from, 4), uv: pick(m.uv ?? new Float32Array(P.length / 3 * 2), from, 2), index: Uint32Array.from(from, (_, i) => i) };
}
