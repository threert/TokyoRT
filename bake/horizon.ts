// node bake/horizon.ts <dir of GSI tiles, zoom 10> <out>: the land round the city as far as it can be seen, 100 km and more:
// the plain, the mountains in the west with Mt. Fuji, the bay and the sea. Heights and colours are those of the Geospatial
// Information Authority of Japan. The earth is round: Fuji stands 600 m lower behind the horizon than the map says.
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";

const [dir, out = "city"] = process.argv.slice(2), Z = 10, N = 256, names = readdirSync(dir).map(f => /^d_(\d+)_(\d+)\.png$/.exec(f)).filter(m => !!m).map(m => [+m[1], +m[2]]), tx0 = Math.min(...names.map(n => n[0])), tx1 = Math.max(...names.map(n => n[0])), ty0 = Math.min(...names.map(n => n[1])), ty1 = Math.max(...names.map(n => n[1])), W = (tx1 - tx0 + 1) * N, H = (ty1 - ty0 + 1) * N;
const height = new Float32Array(W * H).fill(NaN), colour = new Float32Array(W * H * 3);
await Promise.all(names.map(async ([x, y]) => {
  const d = await sharp(join(dir, `d_${x}_${y}.png`)).removeAlpha().raw().toBuffer(), f = join(dir, `p_${x}_${y}.jpg`), p = existsSync(f) ? await sharp(f).removeAlpha().raw().toBuffer() : undefined;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 3, q = ((y - ty0) * N + j) * W + (x - tx0) * N + i, v = d[o] * 65536 + d[o + 1] * 256 + d[o + 2]; height[q] = v === 8388608 ? NaN : (v > 8388608 ? v - 16777216 : v) * 0.01; if (p) for (let k = 0; k < 3; k++) colour[q * 3 + k] = (p[o + k] / 255) ** 2.2; }
}));
// The city's metres: from Shinjuku, x east, z south.
const LON = 139.7005, LAT = 35.6896, X = 90770, Y = 110950, BOUNDS = [-5700, -5760, 12410, 8070], pixel = (x: number, z: number): [number, number] => { const lon = LON + x / X, lat = (LAT - z / Y) * Math.PI / 180, n = 2 ** Z; return [((lon + 180) / 360 * n - tx0) * N, ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2 * n - ty0) * N]; };
const at = (x: number, z: number) => { const [u, v] = pixel(x, z), i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= W || j >= H) return NaN; return height[j * W + i]; };
const tint = (x: number, z: number) => { const [u, v] = pixel(x, z), s = [0, 0, 0]; let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = Math.floor(u) + a, j = Math.floor(v) + b; if (i < 0 || j < 0 || i >= W || j >= H) continue; const o = (j * W + i) * 3; if (Number.isNaN(height[j * W + i])) continue; for (let k = 0; k < 3; k++) s[k] += colour[o + k]; n++; } return s.map(c => c / Math.max(1, n)); };

await MeshoptSimplifier.ready;
const pos: number[] = [], col: number[] = [], idx: number[] = [], ROUND = 0.87 / (2 * 6371e3);
/** Rings of squares, coarser the further they are; each reaches a little under the one inside. */
const rings: [number, number, number, number][] = [[0, 26000, 250, 9], [25000, 62000, 330, 26], [60000, 118000, 400, 55]];
for (const [inner, outer, step, error] of rings) {
  const n = Math.ceil(outer / step), grid = new Int32Array((2 * n + 1) ** 2).fill(-1), P: number[] = [], I: number[] = [], C: number[] = [], w = 2 * n + 1;
  const point = (i: number, j: number) => { const k = (j + n) * w + i + n; if (grid[k] >= 0) return grid[k]; const x = i * step + 3355 * (outer < 3e4 ? 1 : 0), z = j * step + 1155 * (outer < 3e4 ? 1 : 0), h = at(x, z), sea = Number.isNaN(h), r2 = x * x + z * z, [r, g, b] = sea ? [0, 0, 0] : tint(x, z); P.push(x, (sea ? 0 : Math.max(0.5, h)) - r2 * ROUND, z); C.push(r, g, b, sea ? 1 : 0); return grid[k] = P.length / 3 - 1; };
  for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) {
    const x = (i + 0.5) * step + 3355 * (outer < 3e4 ? 1 : 0), z = (j + 0.5) * step + 1155 * (outer < 3e4 ? 1 : 0), r = Math.hypot(x, z); if (r > outer || (inner && r < inner - step)) continue; if (x > BOUNDS[0] + step && x < BOUNDS[2] - step && z > BOUNDS[1] + step && z < BOUNDS[3] - step) continue;
    const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1); I.push(a, d, c, a, c, b);
  }
  const p = Float32Array.from(P), c = Float32Array.from(C), [index] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(I), p, 3, c, 4, [6, 6, 6, 12].map(k => k * error / outer / 2), null, 0, error, ["ErrorAbsolute", "LockBorder"]);
  const map = new Map<number, number>(), down = inner ? -(inner * inner) * ROUND * 0.02 - 4 : -6; for (const v of index) { let k = map.get(v); if (k === undefined) { map.set(v, k = pos.length / 3); pos.push(P[v * 3], P[v * 3 + 1] + down, P[v * 3 + 2]); col.push(...C.slice(v * 4, v * 4 + 4)); } idx.push(k); } console.log(`ring to ${outer / 1000} km: ${I.length / 3} triangles, ${index.length / 3} kept`);
}
// The sea beyond, to where it meets the sky.
{ const n = 48, R = [112000, 150000], first = pos.length / 3; for (const r of R) for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, -r * r * ROUND - 30, z); col.push(0, 0, 0, 1); } for (let i = 0; i < n; i++) { const e = (i + 1) % n; idx.push(first + i, first + n + e, first + n + i, first + i, first + e, first + n + e); } }
const nor = new Float32Array(pos.length); for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], u = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), v = [0, 1, 2].map(k => pos[c + k] - pos[a + k]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) nor[q + k] += m[k]; }
for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; for (let k = 0; k < 3; k++) nor[i + k] /= l; }
const files = [Float32Array.from(pos), nor, Float32Array.from(col), Uint32Array.from(idx)]; writeFileSync(join(out, "horizon.bin"), Buffer.concat([Buffer.from(Uint32Array.of(pos.length / 3, idx.length).buffer), ...files.map(f => Buffer.from(f.buffer, f.byteOffset, f.byteLength))])); console.log(`${pos.length / 3} points, ${idx.length / 3} triangles, up ${nor.filter((v, i) => i % 3 === 1 && v > 0).length}`);
