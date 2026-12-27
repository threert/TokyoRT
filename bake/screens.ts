// node bake/screens.ts <tiles dir> <out> [metres of the raster]: where the big screens and lit boards hang: on walls that
// face the busy crossings, on the fronts along the streets round them, and on roofs beside them and the expressways.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { City, Dice, ROAD, roofAt } from "./city/data.ts";
import { highways } from "./city/highway.ts";
import { replaced } from "./city/landmarks.ts";
import { HUBS } from "./hubs.ts";

const [tiles, out = "city", raster = "1"] = process.argv.slice(2), city = new City(tiles); city.number(); const R = city.rasterize(+raster), at = (x: number, z: number) => { const i = Math.floor((x - R.x0) / R.step), j = Math.floor((z - R.z0) / R.step); return i < 0 || j < 0 || i >= R.w || j >= R.h ? -1 : j * R.w + i; };
/** x, y, z of the middle, the way it faces, width, height, kind (0 a screen, 1 a board on a wall, 2 one on a roof), and a number of its own. */
const rows: number[][] = [], taken = new Map<number, number>();
type Wall = { x: number; z: number; nx: number; nz: number; l: number; q: ReturnType<City["around"]>[number]["buildings"][number]; /** How far up the wall goes. */ high: number };
function* walls(x: number, z: number, r: number): Generator<Wall> {
  for (const t of city.around(x - r, z - r, x + r, z + r)) for (const q of t.buildings) {
    if (Math.hypot(q.x - x, q.z - z) > r + 40 || q.height < 9 || replaced(q)) continue; const p = q.polygons[0][0], n = p.length / 2; let area = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], dx = p[j * 2] - ax, dz = p[j * 2 + 1] - az, l = Math.hypot(dx, dz); if (l < 5) continue; const s = Math.sign(area) || 1, nx = dz / l * s, nz = -dx / l * s, tops = [0.15, 0.5, 0.85].map(f => roofAt(q, ax + dx * f - nx * 1.2, az + dz * f - nz * 1.2)), high = Math.min(q.height, Math.min(...tops) - q.base); if (high < 9) continue; yield { x: ax + dx / 2, z: az + dz / 2, nx, nz, l, q, high }; }
  }
}
/** Metres to the next house before a wall, up to `far`, and whether a street lies there. */
function front(w: Wall, far: number, y: number): [number, boolean] { let road = false; for (let d = 1.5; d < far; d += 1.5) { const i = at(w.x + w.nx * d, w.z + w.nz * d); if (i < 0) return [d, road]; if (R.building[i] && R.building[i] !== w.q.id && R.top[i] / 10 > y) return [d, road]; if (R.ground[i] === ROAD) road = true; } return [far, road]; }
const put = (w: Wall, wide: number, high: number, y: number, kind: number, d: Dice, off = 0) => { rows.push([w.x + w.nx * off, y, w.z + w.nz * off, w.nx, w.nz, wide, high, kind, d.next()].map(v => +v.toFixed(3))); taken.set(w.q.id, (taken.get(w.q.id) ?? 0) + 1); };
for (const { x, z, r, busy } of HUBS) {
  if (!city.around(x, z, x, z).length) continue; const best: { w: Wall; score: number; high: number }[] = [];
  for (const w of walls(x, z, r)) { const dx = x - w.x, dz = z - w.z, D = Math.hypot(dx, dz), faces = (w.nx * dx + w.nz * dz) / (D || 1); if (w.l < 8 || D > 170 || faces < 0.35 || w.high < 14) continue; const [open, road] = front(w, 45, w.q.base + 12); if (!road || open < 16) continue; best.push({ w, high: w.high, score: faces * Math.min(w.l, 22) * Math.min(open, 45) / (40 + D) * (w.high > 22 ? 1.2 : 1) }); }
  best.sort((a, b) => b.score - a.score); let n = 0;
  for (const { w, high } of best) {
    if (n >= Math.round(12 * busy) + 2) break; if (taken.has(w.q.id)) continue; const d = new Dice(w.x, w.z, 11), tall = d.chance(0.2) && high > 24, wide = tall ? Math.min(w.l * 0.6, 7) : Math.min(w.l * 0.86, 20), h = Math.min(tall ? wide * 1.75 : wide * 0.58, high * 0.62), y = w.q.base + Math.min(high - h / 2 - 1.2, Math.max(8 + h / 2, Math.min(high * 0.55, 20)));
    if (h < 3.4) continue; put(w, wide, h, y, 0, d); n++;
  }
  // Boards on the fronts of the streets, on most houses once and on some twice.
  for (const w of walls(x, z, r)) {
    const d = new Dice(w.x, w.z, 12), high = w.high, D = Math.hypot(w.x - x, w.z - z); if (D > r || !d.chance(0.5 * busy * (1.25 - D / r))) continue; if ((taken.get(w.q.id) ?? 0) > 1) continue; const [open, road] = front(w, 26, w.q.base + 9); if (!road || open < 8) continue;
    if (d.chance(0.38) && high < 48 && high > 12 && w.l > 6) { const wide = Math.min(w.l * 0.9, d.range(8, 15)), h = Math.min(wide * 0.62, d.range(4, 7.5)); put(w, wide, h, w.q.base + high + 1.5 + h / 2, 2, d, -0.7); }
    else if (high > 13) { const wide = Math.min(w.l * 0.8, d.range(4, 9)), h = Math.min(wide * d.pick([0.6, 0.75, 1.15]), high * 0.4), y = w.q.base + d.range(Math.min(8 + h / 2, high - h / 2 - 1), high - h / 2 - 1); if (h > 2.2) put(w, wide, h, y, 1, d); }
  }
}
// Beside the expressways boards stand on the roofs, turned to the drivers.
let along = 0; for (const way of highways(city).ways) { let left = 30; for (let k = 1; k < way.posts.length; k++) {
  const a = way.posts[k - 1], b = way.posts[k], l = Math.hypot(b.x - a.x, b.z - a.z); left -= l; if (left > 0 || l < 0.1) continue; const d = new Dice(b.x, b.z, 13); left = d.range(50, 130); let pick: Wall | undefined, most = 0;
  for (const w of walls(b.x, b.z, 45)) { const dx = b.x - w.x, dz = b.z - w.z, D = Math.hypot(dx, dz), f = (w.nx * dx + w.nz * dz) / (D || 1), up = w.q.base + w.high - b.y; if (taken.has(w.q.id) || D < 9 || D > 45 || f < 0.55 || w.l < 7 || up < -3 || up > 22) continue; const s = f * Math.min(w.l, 14) / (10 + Math.abs(up - 5)); if (s > most) { most = s; pick = w; } }
  if (pick) { const wide = Math.min(pick.l * 0.92, d.range(9, 15)), h = Math.min(wide * 0.5, 6.5); put(pick, wide, h, pick.q.base + pick.high + 1.6 + h / 2, 2, d, -0.7); along++; }
} }
writeFileSync(join(out, "screens.json"), JSON.stringify(rows)); console.log(`${rows.filter(r => r[7] === 0).length} screens, ${rows.filter(r => r[7] === 1).length} boards on walls, ${rows.filter(r => r[7] === 2).length} on roofs, ${along} of them by the expressways`);
