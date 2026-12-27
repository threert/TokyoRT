// node tools/spot.mjs <city dir> x,z …: the open pavement nearest to each place, and which way the street runs there.
import { readFileSync } from "node:fs";
const [dir, ...places] = process.argv.slice(2), { walk: w, tops: t } = JSON.parse(readFileSync(`${dir}/net.json`)), walk = readFileSync(`${dir}/walk.bin`), tops = readFileSync(`${dir}/tops.bin`);
const kind = (x, z) => walk[Math.floor(z - w.z0) * w.w + Math.floor(x - w.x0)] ?? 0, top = (x, z) => tops[Math.floor((z - t.z0) / t.step) * t.w + Math.floor((x - t.x0) / t.step)] ?? 0;
for (const p of places) {
  const [x, z] = p.split(",").map(Number); let best = [Infinity]; for (let j = -90; j <= 90; j++) for (let i = -90; i <= 90; i++) { const X = x + i, Z = z + j, d = Math.hypot(i, j); if (d >= best[0] || kind(X, Z) !== 1) continue; let ok = true; for (let a = 0; a < 6.3 && ok; a += 0.8) if (top(X + 4 * Math.cos(a), Z + 4 * Math.sin(a)) || !kind(X + 1.5 * Math.cos(a), Z + 1.5 * Math.sin(a))) ok = false; if (ok) best = [d, X, Z]; }
  const [, X, Z] = best, far = []; for (let a = 0; a < 360; a += 5) { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); let d = 0; while (d < 300 && !top(X + c * d, Z + s * d)) d += 2; far.push([d, a]); } far.sort((a, b) => b[0] - a[0]);
  console.log(p, "->", X, Z, "open:", far.slice(0, 8).map(([d, a]) => `${a}° ${d} m → ${(X + Math.cos(a * Math.PI / 180) * 30).toFixed(0)},${(Z + Math.sin(a * Math.PI / 180) * 30).toFixed(0)}`).join("  "));
}
