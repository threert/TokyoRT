// What hangs over a lane between its poles. On top the three lines of high voltage, under them those of the houses, and lowest what the
// companies of telephone, television and fibre have hung there one after another in fifty years: each a cable tied to a wire that carries
// it, each as slack as whoever hung it left it, with black boxes where they branch, rings of cable to spare, and thin lines to the houses.
import type { Builder, Look, V3 } from "./build.ts";
import { look } from "./build.ts";
import { Dice, ROAD, type City } from "./data.ts";
import { layer } from "../layers.ts";
import { floor } from "./street.ts";

const paint = (hex: number, r = 0.62): Look => look(hex, layer.paint, r), BLACK = paint(0x17181a), ALU = look(0x7d8184, layer.metal, 0.5, 0.5), SHEATH = [0x17181a, 0x1c1d20, 0x2a2b2c, 0x222a33, 0x4c4d4b], THIN = [0x1b1c1e, 0x1b1c1e, 0x8b8a83, 0x2b2c2e];
const FLOORS = 2.9;
type Rope = { h: number; side: number; r: number; sag: number };

/** From pole to pole. */
export function span(b: Builder, city: City, ax: number, az: number, bx: number, bz: number) {
  const L = Math.hypot(bx - ax, bz - az); if (L < 3 || L > 70) return;
  const dx = (bx - ax) / L, dz = (bz - az) / L, ya = floor(city, ax, az), yb = floor(city, bx, bz), d = new Dice(ax, az, bx), lane = new Dice(Math.floor(ax / 140), Math.floor(az / 140), 283);
  const on = (o: Rope, t: number, out = 0, up = 0): V3 => [ax + dx * L * t - dz * (o.side + out), ya + (yb - ya) * t + o.h + up - 4 * o.sag * t * (1 - t), az + dz * L * t + dx * (o.side + out)];
  const hang = (o: Rope, m: Look, sides: number, step = 2.6) => { const n = Math.max(6, Math.round(L / step)); b.wire(Array.from({ length: n + 1 }, (_, i) => on(o, i / n)), o.r, m, sides); };
  const curve = (p: V3, q: V3, slack: number, r: number, m: Look, sides = 3, n = 8) => b.wire(Array.from({ length: n + 1 }, (_, i): V3 => { const t = i / n; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - 4 * slack * t * (1 - t), p[2] + (q[2] - p[2]) * t]; }), r, m, sides);
  // High voltage, and the line for lightning over it that some districts have.
  for (const s of [-0.85, -0.27, 0.85]) hang({ h: 11.73, side: s, r: 0.0085, sag: L * d.range(0.011, 0.014) }, BLACK, 4);
  if (lane.chance(0.4)) hang({ h: 12.35, side: 0.02, r: 0.0055, sag: L * 0.009 }, ALU, 3);
  // For the houses: on a second arm, or one under the other on a rack.
  if (lane.chance(0.55)) for (const s of [-0.7, -0.27, 0.7]) hang({ h: 10.83, side: s, r: 0.0105, sag: L * d.range(0.014, 0.019) }, BLACK, 4);
  else for (let k = 0; k < 3; k++) hang({ h: 9.3 - k * 0.2, side: 0.17, r: 0.0105, sag: L * (0.015 + k * 0.0012) }, BLACK, 4);
  // What was hung since: more in some lanes than in others, less where the pole is new.
  const many = 2 + lane.int(4), ropes: Rope[] = [];
  for (let k = 0; k < many; k++) ropes.push({ h: 7.35 - k * 0.27 + d.range(-0.05, 0.05), side: (k % 3 === 2 ? -1 : 1) * d.range(0.13, 0.24), r: d.pick([0.009, 0.013, 0.019, 0.027]), sag: L * d.range(0.012, 0.03) });
  for (const [k, o] of ropes.entries()) {
    const m = paint(d.pick(SHEATH)), carrier: Rope = { ...o, h: o.h + o.r + 0.011, r: 0.0042 }; hang(o, m, o.r > 0.015 ? 6 : 5, 1.7); hang(carrier, ALU, 3);
    // Ties that hold it to its wire; or it is wound about it.
    const gap = d.pick([0.42, 0.55, 0.7]), n = Math.floor(L / gap); for (let i = 1; i < n; i++) { const t = i / n, p = on(o, t), w = o.r + 0.0035, q = (u: number, v: number, e: number): V3 => [p[0] - dz * u + dx * e, p[1] + v, p[2] + dx * u + dz * e]; for (const s of [-1, 1]) b.quad(q(s * w, -w, -s * 0.011), q(s * w, -w, s * 0.011), q(s * w * 0.5, o.r + 0.017, s * 0.011), q(s * w * 0.5, o.r + 0.017, -s * 0.011), BLACK); }
    // Where it branches: a box in the line, a step from the pole; and what is left over is hung up in rings.
    for (const e of [0, 1]) { const from = d.range(0.7, 2.3), t = e ? 1 - from / L : from / L, turn = Math.atan2(-dz, dx) + (e ? Math.PI : 0); if (L < 9) continue; const p = on(o, t);
      if (d.chance(k < 3 ? 0.5 : 0.28)) b.put(d.weigh([[3, "wire.closure"], [2, "wire.splice"]] as const), p[0], p[1] - o.r - 0.01, p[2], turn, { s: d.range(0.85, 1.1) });
      else if (d.chance(0.4)) b.put("wire.coil", p[0], p[1] - o.r, p[2], turn + d.range(-0.12, 0.12), { s: d.range(0.8, 1.15) }); }
  }
  // Down at the poles from one to the next, in a slack bow.
  for (const e of [0, 1]) { const x = e ? bx : ax, z = e ? bz : az, y = e ? yb : ya, side = d.chance(0.5) ? 1 : -1, w = e ? -1 : 1; for (let k = 0, n = 1 + d.int(3); k < n; k++) { const from = ropes[d.int(ropes.length)], h = from.h, out = side * d.range(0.14, 0.24); curve([x + dx * w * d.range(0.4, 1.2) - dz * from.side, y + h - 0.03, z + dz * w * 0.8 + dx * from.side], [x - dz * out, y + h - d.range(0.7, 1.7), z + dx * out], d.range(0.04, 0.16), d.range(0.0045, 0.008), paint(d.pick(THIN)), 4); } }
  // To the houses: from the pole, and from the wire on the way.
  const house = (x: number, z: number, side: number, along: number, far: number) => { for (let e = 0.8; e < far; e += 0.35) { const u = x - dz * side * e + dx * along * Math.min(1, e / 3), w = z + dx * side * e + dz * along * Math.min(1, e / 3); if (city.buildingAt(u, w)) return [u + dz * side * 0.3, w - dx * side * 0.3, u, w] as const; } return undefined; };
  for (const side of [-1, 1]) for (const t of [0, 1, ...(L > 12 ? [d.range(0.2, 0.42), d.range(0.58, 0.8)] : [])]) {
    const at = t === 0 || t === 1, n = at ? 1 + d.int(3) : d.chance(0.55) ? 1 : 0;
    for (let k = 0; k < n; k++) { const o = ropes[d.int(ropes.length)], power = at && k === 0, p: V3 = power ? [t ? bx : ax, (t ? yb : ya) + 8.95, t ? bz : az] : on(o, at ? (t ? 1 - 0.8 / L : 0.8 / L) : t), hit = house(p[0], p[2], side, d.range(-4, 4), 11); if (!hit) continue;
      const base = city.ground(hit[0], hit[1]), roof = city.topAt(hit[2], hit[3]) - 0.45, top = Math.min(roof, base + (power ? d.range(5.2, 7.4) : FLOORS + d.range(0.2, 3))); if (top < base + 2.7) continue; const dist = Math.hypot(hit[0] - p[0], hit[1] - p[2]); if (dist < 1.4) continue;
      // Never so low that a lorry takes it along.
      const slack = Math.min(dist * d.range(0.02, 0.05), 0.35), q: V3 = [hit[0], top, hit[1]], mid = (p[1] + q[1]) / 2 - slack; if (city.kindAt((p[0] + q[0]) / 2, (p[2] + q[2]) / 2) === ROAD && mid < base + 4.4) continue;
      const m = paint(d.pick(THIN)); if (power) for (const e of [-0.02, 0.02]) curve([p[0], p[1] + e, p[2]], [q[0], q[1] + e, q[2]], slack, 0.0048, BLACK); else curve(p, q, slack, d.pick([0.0028, 0.0034, 0.0042]), m); b.put("wire.anchor", q[0], q[1], q[2], Math.atan2(p[0] - q[0], p[2] - q[2])); } }
}
/** What sits on a pole with a transformer: its leads from the lines above, through a pair of cut-outs, and down to the lines of the houses. `a` is where the transformer hangs. */
export function leads(b: Builder, x: number, y: number, z: number, a: number, d: Dice) {
  const s = Math.sin(a), c = Math.cos(a), at = (u: number, v: number, w: number): V3 => [x + c * u + s * w, y + v, z - s * u + c * w];
  b.put("wire.cutouts", ...at(0, 9.55, 0.2), a);
  const bow = (p: V3, q: V3, out: number, r: number) => b.wire(Array.from({ length: 9 }, (_, i): V3 => { const t = i / 8, k = Math.sin(Math.PI * t) * out; return [p[0] + (q[0] - p[0]) * t + s * k, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t + c * k]; }), r, BLACK, 4);
  for (const u of [-1, 1]) { bow(at(u * 0.5, 11.7, 0.15), at(u * 0.3, 9.78, 0.3), d.range(0.1, 0.24), 0.006); bow(at(u * 0.3, 9.42, 0.3), at(u * 0.12, 8.72, 0.42), d.range(0.08, 0.2), 0.006); }
  for (const u of [-0.16, 0, 0.16]) bow(at(u * 0.6, 8.05, 0.72), at(u, 9.0 + u, 0.16), d.range(0.12, 0.3), 0.008);
}
