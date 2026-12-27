// node tools/eyes.mjs <city dir> <how many> <seed> x0,z0,x1,z1 > cams.json: places where somebody could stand and take a picture, by chance
// alone: on a pavement or a crossing, eyes 1.6 m over the ground, along the street or a little across it, through the lens of a
// telephone or a small camera. For blind tests against photographs: nobody chooses, so nobody chooses the good ones.
import { readFileSync } from "node:fs";
const [dir, count, seed, area] = process.argv.slice(2), { walk: w, tops: t } = JSON.parse(readFileSync(`${dir}/net.json`)), walk = readFileSync(`${dir}/walk.bin`), tops = readFileSync(`${dir}/tops.bin`), [x0, z0, x1, z1] = area.split(",").map(Number);
let s = +seed >>> 0; const rnd = () => { s = s + 0x6d2b79f5 | 0; let v = Math.imul(s ^ s >>> 15, s | 1); v ^= v + Math.imul(v ^ v >>> 7, v | 61); return ((v ^ v >>> 14) >>> 0) / 4294967296; }, range = (a, b) => a + (b - a) * rnd(), bell = () => rnd() + rnd() - 1;
const kind = (x, z) => { const i = Math.floor(x - w.x0), j = Math.floor(z - w.z0); return i < 0 || j < 0 || i >= w.w || j >= w.h ? 0 : walk[j * w.w + i]; }, top = (x, z) => tops[Math.floor((z - t.z0) / t.step) * t.w + Math.floor((x - t.x0) / t.step)] ?? 0;
const free = (x, z, a, most = 200) => { const c = Math.cos(a), q = Math.sin(a); let d = 0; while (d < most && !top(x + c * d, z + q * d)) d += 1; return d; }, r2 = v => Math.round(v * 100) / 100;
// The weather of a day has dice of its own: as many photographs are taken under a white sky as under a blue one, nearly.
let sky = +seed ^ 0x5bd1e995; const day = () => { sky = Math.imul(sky ^ sky >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((sky ^ sky >>> 13) >>> 0) / 4294967296; }, weather = () => day() < 0.56 ? { cover: r2(0.05 + 0.33 * day()), mist: r2(0.4 + 0.6 * day()) } : { cover: r2(0.6 + 0.36 * day()), mist: r2(0.6 + 0.8 * day()) };
const cameras = {}; let tries = 0;
for (let n = 0; n < +count && tries < 2e5;) {
  tries++; const x = range(x0, x1), z = range(z0, z1); if (!kind(x, z)) continue; let clear = true; for (let k = 0; k < 8; k++) if (!kind(x + Math.cos(k * 0.785) * 1.4, z + Math.sin(k * 0.785) * 1.4)) clear = false; if (!clear || top(x, z)) continue;
  // The street runs where one sees furthest both ways; somebody with a camera looks down it, or turns to what is on the other side.
  let along = 0, far = 0; for (let k = 0; k < 36; k++) { const a = k * Math.PI / 36, d = Math.min(free(x, z, a), 120) + Math.min(free(x, z, a + Math.PI), 120); if (d > far) { far = d; along = a; } }
  const a = along + (rnd() < 0.5 ? Math.PI : 0) + bell() * (rnd() < 0.75 ? 0.45 : 1.25); if (free(x, z, a) < 14 || Math.min(free(x, z, a - 0.35), free(x, z, a + 0.35)) < 3.5) continue;
  const up = range(-0.03, 0.09), name = `e${String(++n).padStart(3, "0")}`; cameras[name] = { set: "eyes", eye: [r2(x), r2(z), 1.6], look: [r2(x + Math.cos(a) * 20), r2(z + Math.sin(a) * 20), r2(1.6 + Math.tan(up) * 20)], fov: Math.round(range(36, 50)), light: { hour: r2(range(9.5, 15.5)), ...weather() } };
}
console.log(JSON.stringify({ light: { hour: 13, cover: 0.25, mist: 3 }, cameras }, null, 1));
