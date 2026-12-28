// Trains on the lines that the survey's tracks make: each runs from one end to the other. All of them are on their way
// all the time; those near the eye are given bodies.
import { hypot } from "./hypot.ts";
import { random, type Net } from "./net.ts";

/** A line with the metres at each of its points. */
type Line = { pts: Float32Array; at: Float32Array; length: number; tint: number; fast: boolean };
type Run = { line: Line; s: number; v: number; way: 1 | -1; cars: number; /** Which of the bodies it has, or -1. */ seat: number; stop: number };
export type Wagon = { kind: number; tint: number; x: number; y: number; z: number; /** Unit vector to its front. */ dx: number; dy: number; dz: number; live: boolean };
const TINTS: [RegExp, number][] = [[/新幹線/, 0x1c4fa8], [/山手線/, 0x7fc342], [/京浜東北|根岸/, 0x1ea7dc], [/緩行|総武/, 0xf0c018], [/中央/, 0xf15a22], [/小田急/, 0x1673c4], [/西武/, 0x2a5fb0], [/埼京/, 0x1a9a7a], [/湘南|東海道|東北|高崎|宇都宮/, 0xe8752a], [/常磐/, 0x1fae9d], [/横須賀/, 0x1d4a8f], [/東急|東横|目黒/, 0xd0202e], [/京王|井の頭/, 0xd6186f], [/京急/, 0xd01f2a], [/りんかい/, 0x1c6bb5], [/ゆりかもめ/, 0x2a6fae]], CAR = 19.98, BOGIE = 6.9, REACH = 1700;

export class Trains {
  readonly wagons: Wagon[] = []; private readonly runs: Run[] = []; private readonly rnd = random(5); private readonly cars: number; private readonly seats: (Run | undefined)[]; private wait = 0;
  constructor(net: Net, seats = 12, cars = 10) {
    this.cars = cars; this.seats = Array(seats).fill(undefined); for (let i = 0; i < seats * cars; i++) this.wagons.push({ kind: 0, tint: 0, x: 0, y: 0, z: 0, dx: 1, dy: 0, dz: 0, live: false });
    let k = 0; for (const r of net.rails) {
      const n = r.pts.length / 3, at = new Float32Array(n); for (let i = 1; i < n; i++) at[i] = at[i - 1] + hypot(r.pts[i * 3] - r.pts[i * 3 - 3], r.pts[i * 3 + 1] - r.pts[i * 3 - 2], r.pts[i * 3 + 2] - r.pts[i * 3 - 1]);
      if (at[n - 1] < 520 || !r.name) continue; const line: Line = { pts: Float32Array.from(r.pts), at, length: at[n - 1], tint: TINTS.find(t => t[0].test(r.name))?.[1] ?? 0x7fc342, fast: /新幹線/.test(r.name) }, count = Math.max(1, Math.round(line.length / 1500)), way = k++ % 2 ? 1 : -1;
      for (let j = 0; j < count; j++) this.runs.push({ line, s: line.length * (j + 0.15 + this.rnd() * 0.6) / count, v: 12, way, cars, seat: -1, stop: 0 });
    }
  }
  private place(l: Line, s: number, out: { x: number; y: number; z: number }) { const n = l.at.length; let a = 0, b = n - 1; while (b - a > 1) { const m = a + b >> 1; if (l.at[m] <= s) a = m; else b = m; } const t = (s - l.at[a]) / (l.at[b] - l.at[a] || 1), p = l.pts; out.x = p[a * 3] + (p[b * 3] - p[a * 3]) * t; out.y = p[a * 3 + 1] + (p[b * 3 + 1] - p[a * 3 + 1]) * t; out.z = p[a * 3 + 2] + (p[b * 3 + 2] - p[a * 3 + 2]) * t; }
  update(dt: number, x: number, z: number) {
    const f = { x: 0, y: 0, z: 0 }, g = { x: 0, y: 0, z: 0 };
    for (const r of this.runs) { if (r.stop > 0) r.stop -= dt; else { r.v += ((r.line.fast ? 24 : 15) - r.v) * Math.min(1, dt * 0.2); r.s += r.v * dt * r.way; } const long = r.cars * CAR; if (r.way > 0 ? r.s - long > r.line.length : r.s + long < 0) { r.s = r.way > 0 ? 0 : r.line.length; r.stop = 5 + this.rnd() * 25; } }
    // The nearest have bodies. Whoever has one keeps it until another is a good deal nearer.
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.4; const near: { r: Run; d: number }[] = []; for (const r of this.runs) { this.place(r.line, Math.min(r.line.length, Math.max(0, r.s - r.way * r.cars * CAR / 2)), f); const d = hypot(f.x - x, f.z - z) * (r.seat >= 0 ? 0.8 : 1); if (d < REACH) near.push({ r, d }); }
      near.sort((a, b) => a.d - b.d); const keep = new Set(near.slice(0, this.seats.length).map(q => q.r)); this.seats.forEach((r, i) => { if (r && !keep.has(r)) { r.seat = -1; this.seats[i] = undefined; for (let k = 0; k < this.cars; k++) this.wagons[i * this.cars + k].live = false; } });
      for (const r of keep) if (r.seat < 0) { const i = this.seats.indexOf(undefined); if (i >= 0) { this.seats[i] = r; r.seat = i; } }
    }
    for (const r of this.seats) if (r) for (let i = 0; i < r.cars; i++) {
      const { line } = r, w = this.wagons[r.seat * this.cars + i], m = r.s - r.way * (i + 0.5) * CAR, a = m + BOGIE * r.way, b = m - BOGIE * r.way; w.live = Math.min(a, b) > 0.5 && Math.max(a, b) < line.length - 0.5; if (!w.live) continue; w.kind = i === 0 || i === r.cars - 1 ? 0 : i % 3 === 1 ? 2 : 1; w.tint = line.tint;
      this.place(line, a, f); this.place(line, b, g); const L = hypot(f.x - g.x, f.y - g.y, f.z - g.z) || 1, k = i === r.cars - 1 ? -1 : 1; w.x = (f.x + g.x) / 2; w.y = (f.y + g.y) / 2; w.z = (f.z + g.z) / 2; w.dx = (f.x - g.x) / L * k; w.dy = (f.y - g.y) / L * k; w.dz = (f.z - g.z) / L * k;
    }
  }
}
