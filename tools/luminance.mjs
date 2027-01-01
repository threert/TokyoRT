// node tools/luminance.mjs <raw.png> <level> [out.jpg] [name:x,y,w,h …]: how bright the scene itself is, in candela a square metre, from a
// picture taken with VIEW.picture = { raw: true } and the `level` that src/still.ts tells. Parts are shares of the picture. The
// coloured copy steps through the decades: violet below 10, blue 30, cyan 100, green 300, yellow 1000, orange 3000, red 10 000, white above 30 000.
import { createRequire } from "node:module"; import { resolve } from "node:path";
const sharp = createRequire(resolve("engine/package.json"))("sharp");
/** Level ground at noon has 7.3 units of light from sun and sky (src/clock.ts) and some 85,000 lux on a clear day in spring. */
const CANDELA = 85000 / 7.3;
const [file, level, out, ...parts] = process.argv.slice(2), { data, info: { width: W, height: H } } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const at = Float32Array.from({ length: W * H }, (_, i) => { const l = [0, 1, 2].map(k => 2 ** (data[i * 3 + k] / 255 * 16 - 10)); return (0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]) / level * CANDELA; });
const sum = (name, x, y, w, h) => { const v = []; for (let j = Math.floor(y * H); j < (y + h) * H; j++) for (let i = Math.floor(x * W); i < (x + w) * W; i++) v.push(at[j * W + i]); v.sort((a, b) => a - b); const q = p => Math.round(v[Math.floor(p * (v.length - 1))]); console.log(name.padEnd(16), ["5%", q(0.05), "25%", q(0.25), "50%", q(0.5), "75%", q(0.75), "95%", q(0.95)].join(" ")); };
sum("all", 0, 0, 1, 1); for (const p of parts) { const [name, at] = p.split(":"); sum(name, ...at.split(",").map(Number)); }
if (out) { const steps = [[1, 20, 0, 40], [10, 90, 0, 160], [30, 30, 60, 230], [100, 0, 190, 220], [300, 20, 180, 50], [1000, 240, 220, 30], [3000, 250, 130, 20], [10000, 220, 20, 20], [30000, 255, 255, 255]], px = Buffer.alloc(W * H * 3); at.forEach((v, i) => { let k = 0; while (k < steps.length - 2 && v > steps[k + 1][0]) k++; const [a, ...c] = steps[k], [b, ...d] = steps[k + 1], t = Math.min(1, Math.max(0, Math.log(v / a) / Math.log(b / a))); for (let j = 0; j < 3; j++) px[i * 3 + j] = c[j] + (d[j] - c[j]) * t; }); await sharp(px, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 88 }).toFile(out); }
