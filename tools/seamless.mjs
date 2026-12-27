// node tools/seamless.mjs <in dir/prefix> <out dir> <name> <x> <y> <side>: a square out of the middle of a scanned slab, its edges
// melted into one another, so that it repeats. Shares of the picture's width.
import { mkdirSync } from "node:fs"; import { createRequire } from "node:module"; const sharp = createRequire(import.meta.resolve("../engine/package.json"))("sharp");
const [from, dir, name, x, y, side] = process.argv.slice(2), S = 1024, E = 128, T = S + E; mkdirSync(`${dir}/${name}`, { recursive: true });
for (const k of ["diff", "nor_gl", "rough", "ao"]) {
  const { width: W } = await sharp(`${from}_${k}.jpg`).metadata(), { data, info } = await sharp(`${from}_${k}.jpg`).extract({ left: Math.round(x * W), top: Math.round(y * W), width: Math.round(side * W), height: Math.round(side * W) }).resize(T, T).removeAlpha().raw().toBuffer({ resolveWithObject: true }), C = info.channels, out = Buffer.alloc(S * S * C);
  const at = (i, j, c) => data[(j * T + i) * C + c], s = t => t * t * (3 - 2 * t);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = i < E ? s(i / E) : 1, v = j < E ? s(j / E) : 1; for (let c = 0; c < C; c++) { const a = at(i, j, c) * u + (i < E ? at(i + S, j, c) * (1 - u) : 0), b = j < E ? at(i, j + S, c) * u + (i < E ? at(i + S, j + S, c) * (1 - u) : 0) : 0; out[(j * S + i) * C + c] = Math.round(a * v + b * (1 - v)); } }
  await sharp(out, { raw: { width: S, height: S, channels: C } }).jpeg({ quality: 95 }).toFile(`${dir}/${name}/${name}_${k}_2k.jpg`);
}
