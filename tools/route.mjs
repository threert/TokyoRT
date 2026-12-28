// node tools/route.mjs <name> clip            the VIEW that plays a route of tools/route.json live, as one line for a recorder
// node tools/route.mjs <name> cameras [n]     n places along it as cameras for tools/bench.mjs (CAMS=…)
// node tools/route.mjs <name> cells [near]    the cells within `near` metres of it, as ONLY for bake/city.ts, and how many
// A route is a few places with the height over the ground, the speed there and what is looked at. A clip wants keys that lie equal times
// apart: they are found by driving along it.
import { readFileSync } from "node:fs";
const [name, what, more] = process.argv.slice(2), all = JSON.parse(readFileSync(new URL("route.json", import.meta.url), "utf8")), r = all[name], P = (typeof r.points === "string" ? all[r.points].points : r.points).map((p, i, l) => { let fov = p.fov; for (let k = i; fov === undefined; k--) fov = l[k].fov; return [...p.at, p.up, ...p.look, fov, p.speed]; });
const spline = (t, d) => { const i = Math.min(P.length - 2, Math.floor(t)), f = t - i, b = P[i][d], c = P[i + 1][d], a = P[i - 1]?.[d] ?? 2 * b - c, e = P[i + 2]?.[d] ?? 2 * c - b, D = k => Math.max(1e-3, Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1])) ** 0.5, h1 = D(i), h0 = i ? D(i - 1) : h1, h2 = i + 2 < P.length ? D(i + 1) : h1;
  // Centripetal: long and short stretches side by side make no loops.
  const m1 = h1 * ((b - a) / h0 - (c - a) / (h0 + h1) + (c - b) / h1), m2 = h1 * ((c - b) / h1 - (e - b) / (h1 + h2) + (e - c) / h2), g = f * f, q = g * f; return (2 * q - 3 * g + 1) * b + (q - 2 * g + f) * m1 + (-2 * q + 3 * g) * c + (q - g) * m2; };
const at = t => [0, 1, 2, 3, 4, 5, 6].map(d => spline(t, d)), speed = t => { const i = Math.min(P.length - 2, Math.floor(t)); return P[i][7] + (P[i + 1][7] - P[i][7]) * (t - i); };
const way = [[0, 0, 0]]; { let s = 0, T = 0, p = at(0); const N = 4000, end = P.length - 1; for (let k = 1; k <= N; k++) { const t = end * k / N, q = at(t), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); s += d; T += d / speed(t); way.push([t, s, T]); p = q; } }
const [, length, time] = way.at(-1), when = T => { let a = 0, c = way.length - 1; while (c - a > 1) { const m = (a + c) >> 1; if (way[m][2] < T) a = m; else c = m; } const f = (T - way[a][2]) / (way[c][2] - way[a][2] || 1); return way[a][0] + (way[c][0] - way[a][0]) * f; }, round = v => +v.toFixed(2);
if (what === "clip") {
  const n = Math.round(time / 1.1), keys = Array.from({ length: n + 1 }, (_, i) => at(when(time * i / n)).map(round));
  console.error(`${length.toFixed(0)} m in ${time.toFixed(1)} s`); const { signal, hour, weather, turns, hold, whole, clear } = r, show = r.show?.map(({ bar, ...a }) => ({ at: round(bar * 128 / 60), ...a })), bars = time * 60 / 128 + (hold ?? 0), hours = r.hours?.map(([bar, h]) => [round(Math.min(1, bar / bars) * 1e4) / 1e4, h]);
  console.log(JSON.stringify({ base: "/street", mode: "rise", clip: { name, bars: +bars.toFixed(3), signal, hour, hours, weather, turns, show, whole, hold, clear, ease: [false, false], keys }, lead: 9, hour: hour[0], cover: weather.cover, mist: weather.mist, move: { people: 420, reach: 110, cars: 200 }, pixels: 1.3, hybrid: { denoiser: "dlss-rr", renderScale: r.scale ?? 0.5833 }, log: 2000, ...JSON.parse(process.env.MORE ?? "{}") }));
} else if (what === "cameras") {
  const n = +(more ?? 10), light = { hour: r.hour[0], ...r.weather }, cameras = {}; for (let i = 0; i < n; i++) { const k = at(when(time * (i + 0.5) / n)).map(round); cameras[`${name}${String(i).padStart(2, "0")}`] = { set: name, eye: k.slice(0, 3), look: k.slice(3, 6), fov: round(k[6]), reach: k[2] > 20 ? 420 : 260 }; }
  console.log(JSON.stringify({ light, cameras }, null, 1));
} else {
  const near = +(more ?? 380), C = 64, box = [Infinity, Infinity, -Infinity, -Infinity], seen = new Set(); for (const [t] of way.filter((_, i) => i % 20 === 0)) { const [x, z] = at(t), n = Math.ceil(near / C); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const a = Math.floor(x / C) + i, c = Math.floor(z / C) + j, dx = Math.max(a * C - x, 0, x - a * C - C), dz = Math.max(c * C - z, 0, z - c * C - C); if (Math.hypot(dx, dz) < near) { seen.add(`${a},${c}`); box[0] = Math.min(box[0], a); box[1] = Math.min(box[1], c); box[2] = Math.max(box[2], a); box[3] = Math.max(box[3], c); } } }
  console.log(`box ${box.join()} ${(box[2] - box[0] + 1) * (box[3] - box[1] + 1)} cells, of them near ${seen.size}`);
  // Rows of blocks, two cells wide each way.
  const rows = new Map(); for (const k of seen) { const [a, c] = k.split(",").map(v => Math.floor(+v / 2)), q = rows.get(c) ?? [a, a]; rows.set(c, [Math.min(q[0], a), Math.max(q[1], a)]); } console.log([...rows].sort((p, q) => p[0] - q[0]).map(([c, [a, b]]) => `${a * 2},${c * 2},${b * 2 + 1},${c * 2 + 1}`).join(" "));
}
