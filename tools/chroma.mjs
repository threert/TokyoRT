// node tools/chroma.mjs <our views> <photographs> [ids,…]: how strong the colours are, ours against photographs, hue by hue.
// Chroma in CIELAB. For each picture the share of pixels above a chroma, and how strong the strongest tenth of each hue is; then the median of the pictures.
import { readdirSync } from "node:fs";
import sharp from "sharp";
const [ours, theirs, ids] = process.argv.slice(2), only = ids && new Set(ids.split(","));
const HUES = { red: [0, 50], orange: [50, 85], yellow: [85, 110], green: [110, 200], blue: [230, 310] };
const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4)), f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
async function look(file) {
  const { data } = await sharp(file).resize(960, 540, { fit: "cover" }).removeAlpha().raw().toBuffer({ resolveWithObject: true }), n = data.length / 3, over = [30, 45, 60].map(() => 0), by = Object.fromEntries(Object.keys(HUES).map(k => [k, []]));
  for (let i = 0; i < n; i++) {
    const r = lin[data[i * 3]], g = lin[data[i * 3 + 1]], b = lin[data[i * 3 + 2]], x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
    const A = 500 * (x - y), B = 200 * (y - z), c = Math.hypot(A, B), h = (Math.atan2(B, A) * 180 / Math.PI + 360) % 360;
    [30, 45, 60].forEach((t, k) => { if (c > t) over[k]++; }); if (c > 22) for (const [k, [u, v]] of Object.entries(HUES)) if (h >= u && h < v) by[k].push(c);
  }
  return { over: over.map(v => 100 * v / n), top: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length > n * 0.0008 ? v.sort((p, q) => p - q)[Math.floor(v.length * 0.9)] : undefined])) };
}
const middle = v => { v = v.filter(x => x !== undefined).sort((a, b) => a - b); return v.length ? v[v.length >> 1].toFixed(1).padStart(6) : "     –"; };
for (const [name, dir, pick] of [["ours", ours, false], ["photographs", theirs, true]]) {
  const files = readdirSync(dir).filter(x => /\.(png|jpe?g)$/.test(x) && (!pick || !only || only.has(x.replace(/\..*/, "")))), all = await Promise.all(files.map(x => look(dir + "/" + x)));
  console.log(name.padEnd(12), String(files.length).padStart(3), " share over 30/45/60 %:", [0, 1, 2].map(k => middle(all.map(a => a.over[k]))).join(""), "  strong tenth:", Object.keys(HUES).map(k => k + middle(all.map(a => a.top[k]))).join("  "));
}
