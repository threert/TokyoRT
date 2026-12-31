// node bake/textures.ts <poly haven tex dir> <out dir>: the material layers as two texture arrays.
//   a: colour relative to the layer's mean (half is one), height     b: normal x, y (OpenGL), roughness, occlusion
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { writeSheet } from "./web-atlas.ts";
import { bc7 } from "./bc7.ts";
import { LAYERS, type Layer } from "./layers.ts";

const S = 1024;
type Maps = { rgb: Float32Array; h: Float32Array; rough: Float32Array; ao: Float32Array; nor?: Float32Array };
const clamp = (v: number, a = 0, b = 1) => Math.min(Math.max(v, a), b), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x: number, y: number, s: number) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s + 7, 1597334677);
  n = Math.imul(n ^ n >>> 13, 1274126177); n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
};
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** Value noise, 0 to 1, that repeats after one unit; `n` cells across. */
function noise(u: number, v: number, n: number, s: number, m = n) {
  const x = u * n, y = v * m, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
  const h = (k: number, l: number) => hash(mod(i + k, n), mod(j + l, m), s);
  return mix(mix(h(0, 0), h(1, 0), p), mix(h(0, 1), h(1, 1), p), q);
}
const fbm = (u: number, v: number, n: number, s: number, o = 4) => { let a = 0, w = 0; for (let k = 0, g = 1; k < o; k++, g *= 0.5) { a += g * noise(u, v, n << k, s + k * 17); w += g; } return a / w; };
/** Distance to scattered points, in cells. */
function cells(u: number, v: number, n: number, s: number) {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y);
  let d = 9, e = 9, id = 0;
  for (let k = -1; k <= 1; k++) for (let l = -1; l <= 1; l++) {
    const p = mod(i + k, n), q = mod(j + l, n), r = Math.hypot(i + k + hash(p, q, s) - x, j + l + hash(p, q, s + 1) - y);
    if (r < d) { e = d; d = r; id = hash(p, q, s + 2); } else if (r < e) e = r;
  }
  return [d, e, id];
}

type Point = { h: number; c: number | [number, number, number]; r: number; ao?: number };
/** `deep` is the metres that height one stands for. */
function draw(size: number, deep: number, f: (u: number, v: number) => Point): Maps {
  const m: Maps = { rgb: new Float32Array(S * S * 3), h: new Float32Array(S * S), rough: new Float32Array(S * S), ao: new Float32Array(S * S), nor: new Float32Array(S * S * 2) };
  for (let j = 0, o = 0; j < S; j++) for (let i = 0; i < S; i++, o++) {
    const p = f((i + 0.5) / S, (j + 0.5) / S), c = p.c;
    m.h[o] = p.h; m.rough[o] = p.r; m.ao[o] = p.ao ?? 1;
    for (let k = 0; k < 3; k++) m.rgb[o * 3 + k] = typeof c === "number" ? c : c[k];
  }
  const k = deep / (size / S * 2);
  for (let j = 0, o = 0; j < S; j++) for (let i = 0; i < S; i++, o++) {
    const at = (a: number, b: number) => m.h[mod(j + b, S) * S + mod(i + a, S)];
    // v runs up the wall: row 0 is the bottom.
    const x = (at(-1, 0) - at(1, 0)) * k, y = (at(0, -1) - at(0, 1)) * k, l = Math.hypot(x, y, 1);
    m.nor![o * 2] = x / l; m.nor![o * 2 + 1] = y / l;
  }
  return m;
}
/** Tiles or bricks `cols` by `rows` with a joint; each is a little different and not quite flat. */
function tiles(size: number, cols: number, rows: number, joint: number, o: { bond?: number; vary?: number; round?: number; gloss?: number; seed: number; tilt?: number; rough?: number; grout?: number; groutRough?: number; relief?: number }): Maps {
  const w = size / cols, h = size / rows, { bond = 0, vary = 0.08, round = 0.0015, gloss = 0.35, seed, tilt = 0.15, grout = 0.72, relief = 0 } = o;
  return draw(size, 0.002, (u, v) => {
    const row = Math.floor(v * rows), x = u * cols + (row % 2) * bond, col = mod(Math.floor(x), cols), fx = (x - Math.floor(x)) * w, fy = (v * rows - row) * h;
    const d = Math.min(fx, w - fx, fy, h - fy) - joint / 2, r = hash(col, row, seed), r2 = hash(col, row, seed + 1), r3 = hash(col, row, seed + 2);
    const inside = step(0, round, d), n = fbm(u, v, 48, seed + 5, 4), grain = fbm(u, v, 256, seed + 9, 2);
    const lean = ((fx / w - 0.5) * (r2 - 0.5) + (fy / h - 0.5) * (r3 - 0.5)) * tilt;
    const c = mix(grout * (0.85 + 0.3 * grain) * (0.8 + 0.4 * n), (1 + (r - 0.5) * vary * 2) * (0.96 + 0.08 * n), step(-0.0002, 0.0006, d));
    return { h: inside * (1 + lean) + (inside > 0.5 ? (n - 0.5) * (0.06 + relief) + (grain - 0.5) * relief : (grain - 0.5) * 0.25), c, r: mix(0.92, gloss + (r2 - 0.5) * 0.08 + n * 0.08, step(0, 0.0008, d)), ao: mix(0.6, 1, step(-0.001, 0.003, d)) };
  });
}

async function photo(dir: string, name: string, o: { deep?: number; /** Heights from the lowest half per cent to the highest, whatever single holes there are. */ even?: boolean; /** How much of its colour is left. */ hue?: number; /** Moved so that joints lie on the picture's edges, in pictures. */ roll?: [number, number]; /** How far its spots stand out from its mean. */ spots?: number } = {}): Promise<Maps> {
  const files = readdirSync(join(dir, name)), find = (k: string) => { const f = files.find(f => f.includes(`_${k}_`) && f.includes("2k")) ?? files.find(f => f.includes(`_${k}_`)); return f && join(dir, name, f); };
  const read = async (k: string, n: number) => { const f = find(k); return f ? await sharp(f).resize(S, S).flip().removeAlpha().toColourspace(n === 1 ? "b-w" : "srgb").raw().toBuffer() : undefined; };
  const [d, n, r, a] = await Promise.all([read("diff", 3), read("nor_gl", 3), read("rough", 1), read("ao", 1)]);
  const m: Maps = { rgb: new Float32Array(S * S * 3), h: new Float32Array(S * S).fill(0.5), rough: new Float32Array(S * S), ao: new Float32Array(S * S), nor: new Float32Array(S * S * 2) };
  const [rx, ry] = (o.roll ?? [0, 0]).map(r => Math.round(r * S));
  for (let p = 0; p < S * S; p++) {
    const i = p, from = ((Math.floor(p / S) + ry) % S) * S + (p % S + rx) % S;
    for (let k = 0; k < 3; k++) m.rgb[i * 3 + k] = (d![from * 3 + k] / 255) ** 2.2;
    if (o.hue !== undefined) { const l = 0.3 * m.rgb[i * 3] + 0.6 * m.rgb[i * 3 + 1] + 0.1 * m.rgb[i * 3 + 2]; for (let k = 0; k < 3; k++) m.rgb[i * 3 + k] = mix(l, m.rgb[i * 3 + k], o.hue); }
    m.h[i] = (0.3 * m.rgb[i * 3] + 0.6 * m.rgb[i * 3 + 1] + 0.1 * m.rgb[i * 3 + 2]);
    m.rough[i] = r ? r[from] / 255 : 0.9; m.ao[i] = a ? a[from] / 255 : 1;
    m.nor![i * 2] = n ? (n[from * 3] / 127.5 - 1) * (o.deep ?? 1) : 0; m.nor![i * 2 + 1] = n ? (n[from * 3 + 1] / 127.5 - 1) * (o.deep ?? 1) : 0;
  }
  if (o.spots !== undefined) { const mean = [0, 1, 2].map(k => { let t = 0; for (let i = 0; i < S * S; i++) t += m.rgb[i * 3 + k]; return t / (S * S); }); for (let i = 0; i < S * S * 3; i++) m.rgb[i] = mean[i % 3] + (m.rgb[i] - mean[i % 3]) * o.spots; }
  if (o.even) { const l = Float32Array.from(m.h).sort(), low = l[Math.floor(l.length * 0.005)], high = l[Math.floor(l.length * 0.995)]; for (let i = 0; i < m.h.length; i++) m.h[i] = clamp((m.h[i] - low) / (high - low)); }
  return m;
}

const size = Object.fromEntries(LAYERS) as Record<Layer, number>;
const make: Record<Layer, (dir: string) => Maps | Promise<Maps>> = {
  paint: () => draw(size.paint, 0.0006, (u, v) => { const n = fbm(u, v, 96, 1, 3), b = fbm(u, v, 6, 2, 4); return { h: n, c: 0.97 + 0.06 * b, r: 0.5 + 0.12 * b + 0.06 * n }; }),
  concrete: d => photo(d, "concrete_wall_008"),
  // Nothing on it that one would know again: the whole city has it on walls, lots and kerbs.
  concreteWorn: d => photo(d, "concrete_floor_worn_001", { even: true }),
  plaster: d => photo(d, "white_plaster_02"),
  lithin: d => photo(d, "white_stucco", { deep: 1.7 }),
  tile45x95: () => tiles(size.tile45x95, 5, 10, 0.005, { seed: 11, vary: 0.07, gloss: 0.32 }),
  tile45: () => tiles(size.tile45, 10, 10, 0.005, { seed: 21, vary: 0.06, gloss: 0.28 }),
  tileNicho: () => tiles(size.tileNicho, 4, 14, 0.007, { seed: 31, bond: 0.5, vary: 0.16, gloss: 0.55, relief: 0.12 }),
  tileBorder: () => tiles(size.tileBorder, 4, 20, 0.004, { seed: 41, bond: 0.5, vary: 0.13, gloss: 0.5, tilt: 0.6 }),
  brick: d => photo(d, "exterior_wall_cladding_02", { deep: 1.2, hue: 0.7 }),
  granite: d => photo(d, "granite_slab", { hue: 0.9, spots: 0.58 }),
  siding: d => photo(d, "exterior_wall_cladding_03", { deep: 1.2 }),
  corrugated: d => photo(d, "corrugated_iron_03", { deep: 1.2 }),
  asphalt: d => photo(d, "clean_asphalt", { deep: 1.4 }),
  asphaltWorn: d => photo(d, "asphalt_02"),
  paverBlock: d => photo(d, "pavement_06", { deep: 1.3, hue: 0.8, roll: [0.0557, 0.1093] }),
  paverSlab: d => photo(d, "concrete_pavement_02", { deep: 1.3, hue: 0.8, roll: [0, 0.9925] }),
  stonePave: d => photo(d, "concrete_pavement", { deep: 1.3, hue: 0.8, roll: [0, 0.3317] }),
  gravel: d => photo(d, "gravel_floor_02", { deep: 1.3 }),
  sheet: () => draw(size.sheet, 0.004, (u, v) => { const f = u * 2 - Math.floor(u * 2), lap = step(0.0, 0.012, f), n = fbm(u, v, 5, 131, 5), p = fbm(u, v, 3, 137, 3); return { h: lap * 0.6 + n, c: 0.82 + 0.3 * n - 0.2 * step(0.62, 0.8, p), r: 0.75 + 0.2 * n, ao: 0.8 + 0.2 * lap }; }),
  wood: d => photo(d, "oak_veneer_01", { hue: 0.8 }),
  soil: d => photo(d, "farm_soil", { deep: 1.5, hue: 0.75 }),
  bark: d => photo(d, "bark_brown_02", { deep: 1.2, hue: 0.42 }), barkZelkova: d => photo(d, "japanese_zelkova_bark", { deep: 1.5, hue: 0.75 }), barkCamphor: d => photo(d, "japanese_camphor_bark", { deep: 1.5, hue: 0.7 }), barkCherry: d => photo(d, "sakura_bark", { deep: 1.5, hue: 0.8 }),
  metal: () => draw(size.metal, 0.0003, (u, v) => { const b = fbm(u, v, 5, 171, 5), s = noise(u, v, 512, 173, 12), n = fbm(u, v, 90, 175, 2); return { h: n, c: 0.88 + 0.16 * b + 0.06 * (s - 0.5), r: 0.3 + 0.25 * b + 0.05 * s }; }),
  leaf: () => draw(size.leaf, 0.002, (u, v) => { const n = fbm(u, v, 30, 181, 4); return { h: n, c: [0.8 + 0.5 * n, 0.85 + 0.35 * n, 0.7 + 0.4 * n], r: 0.55 + 0.2 * n }; }),
  roofTile: () => draw(size.roofTile, 0.02, (u, v) => { const x = u * 4 - Math.floor(u * 4), y = v * 5 - Math.floor(v * 5), id = hash(Math.floor(u * 4), Math.floor(v * 5), 191), w = Math.sin(x * Math.PI * 2) * 0.5 + 0.5, n = fbm(u, v, 30, 193, 4); return { h: w * 0.8 + (1 - y) * 0.6, c: (0.85 + 0.25 * id) * (0.9 + 0.2 * n) * (0.5 + 0.5 * step(0, 0.07, 1 - y)), r: 0.45 + 0.2 * n, ao: 0.6 + 0.4 * step(0, 0.1, 1 - y) }; }),
};

const [dir, out, ...only] = process.argv.slice(2);
if (!dir || !existsSync(dir)) throw new Error("usage: node bake/textures.ts <poly haven tex dir> <out dir> [layers to make anew, the others stay]");
mkdirSync(out, { recursive: true });
const a = new Uint8Array(S * S * 4 * LAYERS.length), b = new Uint8Array(S * S * 4 * LAYERS.length), thumbs: { input: Buffer; left: number; top: number }[] = [];
if (only.length) { a.set(readFileSync(join(out, "layers-a.bin"))); b.set(readFileSync(join(out, "layers-b.bin"))); }
for (const [l, [name]] of LAYERS.entries()) {
  if (only.length && !only.includes(name)) continue;
  const m = await make[name](dir), mean = [0, 0, 0];
  for (let i = 0; i < S * S * 3; i++) mean[i % 3] += m.rgb[i] / (S * S);
  const at = l * S * S * 4, luminance = (mean[0] + mean[1] + mean[2]) / 3, own = name === "wood" || name === "leaf";
  let low = Infinity, high = -Infinity;
  for (const h of m.h) { low = Math.min(low, h); high = Math.max(high, h); }
  for (let i = 0; i < S * S; i++) {
    // Relative to the mean and stored as a square root, which keeps steps small in the dark.
    for (let k = 0; k < 3; k++) a[at + i * 4 + k] = Math.round(clamp(Math.sqrt(m.rgb[i * 3 + k] / (own ? luminance : mean[k]) / 4)) * 255);
    a[at + i * 4 + 3] = Math.round((m.h[i] - low) / (high - low || 1) * 255);
    b[at + i * 4] = Math.round((clamp(m.nor![i * 2], -1, 1) * 0.5 + 0.5) * 255); b[at + i * 4 + 1] = Math.round((clamp(m.nor![i * 2 + 1], -1, 1) * 0.5 + 0.5) * 255);
    b[at + i * 4 + 2] = Math.round(clamp(m.rough[i]) * 255); b[at + i * 4 + 3] = Math.round(clamp(m.ao[i]) * 255);
  }
  thumbs.push({ input: await sharp(a.subarray(at, at + S * S * 4), { raw: { width: S, height: S, channels: 4 } }).removeAlpha().flip().resize(256, 256).png().toBuffer(), left: l % 7 * 256, top: Math.floor(l / 7) * 512 });
  thumbs.push({ input: await sharp(b.subarray(at, at + S * S * 4), { raw: { width: S, height: S, channels: 4 } }).removeAlpha().flip().extract({ left: 0, top: 512, width: 512, height: 512 }).resize(256, 256).png().toBuffer(), left: l % 7 * 256, top: Math.floor(l / 7) * 512 + 256 });
}
// New files: the old ones may be linked from other directories.
for (const f of ["layers-a.bin", "layers-b.bin", "layers-a.bc7", "layers.json"]) rmSync(join(out, f), { force: true });
const preview = existsSync(join(out, "preview-only.json"));
if (preview) {
  await writeSheet(out, "layers-a", S, LAYERS.length, a);
  await writeSheet(out, "layers-b", S, LAYERS.length, b);
} else {
  writeFileSync(join(out, "layers-a.bin"), a); writeFileSync(join(out, "layers-b.bin"), b);
  // Colours go to the GPU packed; slopes and roughness have nothing to do with each other, and one line through them says neither.
  writeFileSync(join(out, "layers-a.bc7"), (await bc7(a, S, LAYERS.length)).bin);
}
writeFileSync(join(out, "layers.json"), JSON.stringify({ size: S, layers: LAYERS.map(l => l[0]), metres: LAYERS.map(l => l[1]), packed: preview ? [] : ["a"] }));
if (!preview && !only.length) await sharp({ create: { width: 7 * 256, height: Math.ceil(LAYERS.length / 7) * 512, channels: 3, background: "#000" } }).composite(thumbs).jpeg().toFile(join(out, "layers.jpg"));
