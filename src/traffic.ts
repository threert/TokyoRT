// Cars on the lanes: each keeps its distance from the one ahead (the intelligent driver model, Treiber et al. 2000),
// stops at red lights and before whoever is in its way, and turns as a car does, its back wheels following its front.
import { hypot } from "./hypot.ts";
import { Near, random, type Lane, type Net } from "./net.ts";
import { halfWidth, inBody, Parking } from "./clearance.ts";
import type { Contact } from "./placement.ts";

export type Kind = { piece: string; /** Its skin is a picture. */ skin?: boolean; /** A lamp on its roof: so high, so far to the front. */ cab?: [number, number]; length: number; weight: number; tints: number[]; bus?: boolean };
export type Car = {
  kind: number; tint: number; lane: number; /** Lane of the road, from the kerb. */ side: number; s: number; v: number; /** The lanes after this one, and the side it takes on each. */ route: number[]; sides: number[];
  /** What is left of the way over from the last lane. */ ex: number; ez: number; /** Front axle, back axle. */ fx: number; fz: number; bx: number; bz: number; ox: number; oz: number;
  stuck: number; live: boolean; born: number; /** Metres it may go before the lights, the queue or a full crossing stop it; how fast whoever is there drives. */ gap: number; lead: number; /** Who goes first: the higher. */ rank: number; /** Why it stands, and for whom. */ why: string; who: number; /** Metres to the line before the crossing, while it has not passed that. */ line: number; /** Height of the road under its axles where that is a bridge, else NaN. */ fy: number; by: number; /** Metres a second more each second, as it last chose; metres gone; how it turns, one over metres; the side it is about to turn to. */ a: number; gone: number; bend: number; turns: -1 | 0 | 1; /** More than 0: in the end it waits for a red light. */ red: number;
  /** Who drives: seconds and metres they leave to the next, how fast against the others, how far from the middle of the lane. */ headway: number; room: number; pace: number; aside: number;
};
export const KINDS: Kind[] = [
  { piece: "tesla", length: 4.79, weight: 1.4, tints: [0xf4f3ee, 0xf4f3ee, 0x101214, 0x101214, 0x5f666b, 0xa30b14, 0x1b3a63, 0xf4f3ee] },
  { piece: "eclass", cab: [1.46, -0.25], length: 4.94, weight: 1.2, tints: [0x101319, 0x101319, 0x15202e, 0xe9e9e6] },
  { piece: "eighties", cab: [1.34, -0.2], length: 4.75, weight: 1.2, tints: [0x15202e, 0x15202e, 0x0d0e10, 0xd9a514, 0x1f5a3c] },
  { piece: "eclass", length: 4.94, weight: 2.1, tints: [0x16181b, 0x16181b, 0xe9e9e6, 0xb9bdc0, 0x5e6367, 0x1d2b45] }, { piece: "audi", length: 4.52, weight: 1.3, tints: [0xe9e9e6, 0x16181b, 0x5e6367, 0x1d3557, 0xb9bdc0] },
  { piece: "nv", length: 4.45, weight: 3.6, tints: [0xeeeeea, 0xeeeeea, 0xeeeeea, 0xb9bdc0, 0x16181b, 0x2b2d31, 0x2c3e57] }, { piece: "carry", length: 3.45, weight: 1.8, tints: [0xeeeeea, 0xeeeeea, 0xb9bdc0, 0xc9ccc8, 0x8fb0bd] },
  { piece: "fit", length: 4.02, weight: 2.8, tints: [0xe9e9e6, 0xe9e9e6, 0xb9bdc0, 0x16181b, 0x5e6367, 0x7fa0b4, 0x243a5c, 0x8a5a78] }, { piece: "march", length: 3.86, weight: 1.7, tints: [0xe9e9e6, 0xb9bdc0, 0x9c2a22, 0xc9b98f, 0x16181b, 0x5e6367] },
  { piece: "swift", length: 3.92, weight: 1.8, tints: [0xe9e9e6, 0x8f1d1b, 0x243a5c, 0x16181b, 0xb9bdc0, 0xc46a1c] }, { piece: "axela", length: 4.52, weight: 1.1, tints: [0x7a1420, 0xe9e9e6, 0x16181b, 0x5e6367, 0x243a5c] },
  { piece: "cx", length: 4.61, weight: 2.4, tints: [0xe9e9e6, 0x16181b, 0x16181b, 0xb9bdc0, 0x7a1420, 0x4a5148, 0x2b3a4d] },
  { piece: "truck", length: 6.4, weight: 0, tints: [0xf2f2ee, 0xdfe5e8, 0xe6e2d4, 0xc6ccd0] }, { piece: "canter", length: 6.45, weight: 0, tints: [0xf2f2ee, 0xf2f2ee, 0xdfe5e8, 0x2c4a6e, 0x9fb6a8] },
  { piece: "nv", cab: [1.72, 0.35], length: 4.45, weight: 2.8, tints: [0x15202e, 0x0d0e10, 0x15202e] },
];

/** Points of the way ahead: this many, two metres apart. */
const AHEAD = 15, STEP = 2, HALF = 1.05;

// A conservative footprint of the body, without the mirrors. Four
// separating axes catch nose-to-door contacts that axle distances miss.
function touches(x: number, z: number, ux: number, uz: number, length: number, q: Car, other: number) {
  const dx = x - (q.fx + q.bx) * 0.5, dz = z - (q.fz + q.bz) * 0.5;
  if (dx * dx + dz * dz > (length * 0.5 + other * 0.5 + 1) ** 2) return false;
  const vx = (q.fx - q.bx) / (other * 0.58), vz = (q.fz - q.bz) / (other * 0.58);
  const along = Math.abs(ux * vx + uz * vz), across = Math.abs(ux * vz - uz * vx), half = 0.84;
  return Math.abs(dx * uz - dz * ux) < half * (1 + along) + other * 0.5 * across
    && Math.abs(dx * vz - dz * vx) < half * (1 + along) + length * 0.5 * across
    && Math.abs(dx * ux + dz * uz) < (length + other * along) * 0.5 + half * across
    && Math.abs(dx * vx + dz * vz) < (other + length * along) * 0.5 + half * across;
}

export class Traffic {
  private readonly parking: Parking;
  /** Only the interactive walker has a body. A free or mounted camera
   * must still be able to fly through the traffic simulation. */
  walking = false;
  readonly kinds: readonly Kind[];
  readonly cars: Car[] = [];
  private readonly net: Net; private readonly rnd = random(77); private readonly near = new Near(12); private readonly at = new Float32Array(5); /** Who decides in this frame: one of so many. */ private turnOf = 0; private readonly queue = new Map<number, number[]>();
  private pool: [number, number][] = []; private sum = 0; private hx = Infinity; private hz = Infinity;
  /** x, z of the points ahead of every car, and how many of them it can reach. */ private readonly ways: Float32Array; private readonly reachable: Uint8Array;
  readonly count: number; readonly reach: number;
  /** The viewer: x, z and height, how fast they go, the height of the ground under them. Whoever stands on the road is not driven through. */ readonly eye = { x: 0, y: 1e6, z: 0, vx: 0, vy: 0, vz: 0, ground: 0 };
  /** Which way the viewer looks, and the radius of a round of the road before them that is kept free: 0 for none. A film sets it, for a camera on the road: nobody drives into that round, whoever is in it goes on. */ readonly view = { x: 0, z: 0, clear: 0 };
  constructor(net: Net, count = 130, reach = 320, kinds: readonly Kind[] = KINDS) { this.kinds = kinds; this.net = net; this.parking = new Parking(net); this.count = count; this.reach = reach; this.ways = new Float32Array(count * AHEAD * 2); this.reachable = new Uint8Array(count); for (let i = 0; i < count; i++) this.cars.push({ kind: 0, tint: 0, lane: 0, side: 0, s: 0, v: 0, route: [], sides: [], ex: 0, ez: 0, fx: 0, fz: 0, bx: 0, bz: 0, ox: 0, oz: 0, stuck: 0, live: false, born: 0, gap: 60, lead: 0, rank: 0, why: "", who: -1, line: -1, red: 0, fy: NaN, by: NaN, a: 0, gone: 0, bend: 0, turns: 0, headway: 1.25, room: 2.2, pace: 1, aside: 0 }); }

  /** How far a road turns off at the end of another, in radians: to the right is more than 0. */
  private turn(a: Lane, b: Lane) { const n = a.line.length, h = Math.atan2(b.line[4] - b.line[1], b.line[3] - b.line[0]) - Math.atan2(a.line[n - 2] - a.line[n - 5], a.line[n - 3] - a.line[n - 6]); return Math.atan2(Math.sin(h), Math.cos(h)); }
  /** Apply new spaces while cells are being prepared, before the cars
   * parked there become visible. A lane can have been occupied before
   * its road furniture arrived. Recycle only conflicting vehicles. */
  reserve(each: (visit: (space: Contact) => void) => void) {
    this.parking.reset(each);
    if (this.parking.empty) return;
    for (const c of this.cars) {
      if (!c.live) continue;
      const length = this.kinds[c.kind].length, wheel = length * 0.58;
      if (this.parking.occupied((c.fx + c.bx) / 2, (c.fz + c.bz) / 2, c.fy,
        (c.fx - c.bx) / wheel, (c.fz - c.bz) / wheel, length / 2, halfWidth(length))) c.live = false;
    }
  }
  /** Slide along a stopped or passing vehicle, as along a shop wall.
   * The front-axle index can be one travel step behind the picture. */
  pushWalker(at: { x: number; z: number }, radius: number) {
    let pushed = false;
    this.near.each(at.x, at.z, 14, i => {
      const c = this.cars[i];
      if (!c.live || !Number.isNaN(c.fy) && Math.abs(c.fy - this.net.height(at.x, at.z)) > 2) return;
      const length = this.kinds[c.kind].length, wheel = length * 0.58;
      if (inBody(at, (c.fx + c.bx) / 2, (c.fz + c.bz) / 2, (c.fx - c.bx) / wheel,
        (c.fz - c.bz) / wheel, length, radius, true)) pushed = true;
    });
    return pushed;
  }
  private meetsWalker(x: number, z: number, y: number, u: number, v: number, length: number) {
    if (!this.walking || !inBody(this.eye, x, z, u, v, length, 0.28)) return false;
    return Math.abs(this.eye.y - 1.64 - (Number.isNaN(y) ? this.eye.ground : y)) < 2;
  }
  /** Plans the way three lanes ahead. Whoever turns left does it from the kerb, whoever turns right from the middle. */
  private plan(c: Car, ahead = 3) {
    const { net } = this;
    while (c.route.length < ahead) {
      const k = c.route.length, from = k ? c.route[k - 1] : c.lane, side = k ? c.sides[k - 1] : c.side, l = net.lanes[from], last = l.lanes - 1; let sum = 0, any = 0;
      // Through traffic avoids blind alleys. When a sharp bend is the
      // only exit, follow it up to 135 degrees instead of disappearing.
      const limit = l.next.length === 1 ? Math.PI * 0.75 : 2.1;
      const through = l.next.length > 1 && l.next.some(i => net.lanes[i].next.length && Math.abs(this.turn(l, net.lanes[i])) <= limit);
      const w = l.next.map(i => {
        const q = net.lanes[i], a = Math.abs(this.turn(l, q));
        if (a > limit || through && !q.next.length) return 0;
        const v = (a < 0.65 ? 6 : 1.4) * (q.wide ? 3 : l.wide ? 0.5 : 1);
        any += v;
        return v;
      }), fits = l.next.map(i => { const a = this.turn(l, net.lanes[i]); return a < -0.65 ? side === 0 : a > 0.65 ? side === last : true; });
      w.forEach((v, i) => { if (fits[i]) sum += v; }); const all = !sum; if (all) sum = any; if (!sum) return;
      let t = this.rnd() * sum, next = -1; for (let i = 0; i < w.length; i++) if (w[i] && (all || fits[i]) && (t -= w[i]) <= 1e-9) { next = l.next[i]; break; } if (next < 0) return;
      // The side of the next road that is nearest to where this one ends.
      const n = net.lanes[next], a = this.turn(l, n), at = this.at; let over = a < -0.65 ? 0 : a > 0.65 ? n.lanes - 1 : 0; if (Math.abs(a) <= 0.65) { net.place(l, l.length, side, at); const x = at[0], z = at[1]; let d = Infinity; for (let q = 0; q < n.lanes; q++) { net.place(n, 0, q, at); const e = hypot(at[0] - x, at[1] - z); if (e < d) { d = e; over = q; } } }
      c.route.push(next); c.sides.push(this.parking.side(n, over));
    }
  }
  /** Puts a car on a lane between two distances from the eye. */
  private enter(c: Car, x: number, z: number, from: number, to: number): boolean {
    const { lanes } = this.net;
    // Lanes that are in reach, the wide roads' first: looked up again when the eye has moved.
    if (hypot(x - this.hx, z - this.hz) > 40) { this.hx = x; this.hz = z; this.pool = []; this.sum = 0; lanes.forEach((l, i) => { const p = l.line, n = p.length; if (l.length < 8 || /* Who begins in a blind alley stands at its end for good. */ !l.next.length || Math.min(hypot(p[0] - x, p[1] - z), hypot(p[n - 3] - x, p[n - 2] - z)) > to) return; this.sum += l.length * l.lanes * (l.wide ? 8 : 0.5); this.pool.push([i, this.sum]); }); }
    for (let k = 0; k < 16 && this.pool.length; k++) {
      const t0 = this.rnd() * this.sum; let a0 = 0, b0 = this.pool.length - 1; while (a0 < b0) { const m = a0 + b0 >> 1; if (this.pool[m][1] < t0) a0 = m + 1; else b0 = m; }
      const i = this.pool[a0][0], l = lanes[i];
      const s = this.rnd() * l.length, side = this.parking.side(l, Math.floor(this.rnd() * l.lanes)), a = this.at; this.net.place(l, s, side, a); const e = hypot(a[0] - x, a[1] - z); if (e < from || e > to) continue;
      // Nobody begins in the middle of a crossing, where others come the other way round.
      if (s < 12 && this.net.arms[l.from] > 2 || l.inner) continue;
      // Whoever comes into the picture from afar mostly comes this way: the others would only thin it out.
      if (from > 0 && a[2] * (x - a[0]) + a[3] * (z - a[1]) < e * 0.2 && this.rnd() < 0.75) continue;
      let clear = true; this.near.each(a[0], a[1], 12, o => { const q = this.cars[o]; if (q.live && hypot(q.fx - a[0], q.fz - a[1]) < 11 && !(Math.abs(q.fy - a[4]) > 3) && Number.isNaN(q.fy) === Number.isNaN(a[4])) clear = false; }); if (!clear) continue;
      // Two of one make are seldom seen together, and hardly ever in one colour.
      const beside: [number, number, number][] = []; this.near.each(a[0], a[1], 55, o => { const q = this.cars[o]; if (q.live && q !== c) beside.push([q.kind, q.tint, hypot(q.fx - a[0], q.fz - a[1])]); });
      for (let tries = 0; tries < 6; tries++) { let t = this.rnd() * this.kinds.reduce((s, q) => s + q.weight, 0); c.kind = 0; for (let q = 0; q < this.kinds.length; q++) { if ((t -= this.kinds[q].weight) <= 0) { c.kind = q; break; } } const g = this.kinds[c.kind]; c.tint = g.tints[Math.floor(this.rnd() * g.tints.length)]; if (!beside.some(([k, tint, far]) => this.kinds[k].piece === g.piece && (tint === c.tint || g.piece === "truck" || g.piece === "canter" ? true : far < 26))) break; }
      const g = this.kinds[c.kind], middle = g.length * 0.29;
      const cx = a[0] - a[2] * middle, cz = a[1] - a[3] * middle;
      if (this.meetsWalker(cx, cz, a[4], a[2], a[3], g.length)
        || this.parking.occupied(cx, cz, a[4], a[2], a[3], g.length / 2, halfWidth(g.length))) continue;
      { const h = this.rnd(); c.headway = 0.85 + 1.3 * h * h; c.room = 1.3 + 2.6 * this.rnd() ** 2; c.pace = 0.84 + 0.3 * this.rnd(); c.aside = (this.rnd() + this.rnd() - 1) * 0.32; } c.lane = i; c.side = side; c.s = s; c.v = l.speed * 0.6; c.ex = c.ez = 0; c.fx = c.ox = a[0]; c.fz = c.oz = a[1]; c.bx = a[0] - a[2] * g.length * 0.58; c.bz = a[1] - a[3] * g.length * 0.58; c.stuck = 0; c.live = true; c.born = this.net.time; c.route.length = c.sides.length = 0; c.gap = 60; c.fy = c.by = a[4]; c.a = 0; c.bend = 0; c.turns = 0; this.plan(c);
      // Planning reuses the lane sample to look several junctions ahead.
      // The next driver must see the actual front axle, even on this first frame.
      this.near.add(this.cars.indexOf(c), c.fx, c.fz);
      return true;
    }
    return false;
  }
  /** Moves everything on. `walkers` says who stands on the road, `y` how high the viewer is. */
  update(x: number, z: number, dt: number, walkers?: Near, person?: (id: number) => [number, number], y = 1e6) {
    const { eye } = this; if (dt > 0) { eye.vx = (x - eye.x) / dt; eye.vz = (z - eye.z) / dt; eye.vy = (y - eye.y) / dt; } eye.x = x; eye.y = y; eye.z = z; eye.ground = y < 1e5 ? this.net.height(x, z) : 0;
    const { net, cars, near, queue, at, ways, reachable } = this, first = net.time === 0; near.clear(); queue.clear(); net.taken.clear();
    // A queue waiting for the viewer must not evaporate in front of them.
    cars.forEach((c, i) => {
      if (!c.live) return;
      const far = hypot(c.fx - x, c.fz - z);
      const stalled = c.stuck > (far > 120 ? 30 : 90);
      if (far > this.reach * 1.15 || stalled && (far > 60 || (c.fx - x) * this.view.x + (c.fz - z) * this.view.z < -4)) {
        c.live = false; c.stuck = 0; return;
      }
      near.add(i, c.fx, c.fz);
      net.takes((c.fx + c.bx) / 2, (c.fz + c.bz) / 2);
      const k = c.lane * 8 + c.side, l = queue.get(k);
      if (l) l.push(i); else queue.set(k, [i]);
    });
    let born = 0; for (const c of cars) if (!c.live && (first || born++ < 2)) this.enter(c, x, z, first ? 0 : this.reach * 0.6, this.reach);
    for (const l of queue.values()) l.sort((a, b) => cars[a].s - cars[b].s);
    // A car looks about it at every third frame; between those it goes on as it chose.
    const EACH = 3; this.turnOf = (this.turnOf + 1) % EACH; const mine = (i: number) => first || i % EACH === this.turnOf;
    // First, each by itself: the queue, the lights, and whether there is room behind the crossing.
    cars.forEach((c, i) => {
      if (!c.live || !mine(i)) return; const l = net.lanes[c.lane], g = this.kinds[c.kind], row = queue.get(c.lane * 8 + c.side), k = row?.indexOf(i) ?? -1, left = l.length - c.s; c.gap = 60; c.lead = l.speed; c.why = "free"; c.who = -1;
      if (row && k >= 0 && k + 1 < row.length) { const o = cars[row[k + 1]]; c.gap = o.s - c.s - this.kinds[o.kind].length - 0.4; c.lead = o.v; c.why = "queue"; c.who = row[k + 1]; }
      else for (let q = 0, d = left; q < c.route.length && d < 50; d += net.lanes[c.route[q++]].length) { const f = queue.get(c.route[q] * 8 + c.sides[q]); if (f) { const o = cars[f[0]]; c.gap = d + o.s - this.kinds[o.kind].length - 0.4; c.lead = o.v; c.why = "queue"; c.who = f[0]; break; } }
      const arms = net.arms[l.to]; let light = 2; c.line = arms > 2 && left < 30 ? left - (l.light >= 0 ? l.wide ? 9 : 6 : 4.5) : -1;
      if (l.light >= 0) { const n = l.line.length, stop = left - (l.wide ? 9 : 6); light = net.state(l.light, Math.atan2(l.line[n - 2] - l.line[n - 5], l.line[n - 3] - l.line[n - 6])); if (light < 2 && stop > -1.5 && (light === 0 || stop > c.v * c.v / 5) && stop < c.gap) { c.gap = Math.max(0.05, stop); c.lead = 0; c.why = "red"; c.who = -1; } }
      // Nobody drives onto a crossing that they cannot leave: behind it there must be room for the whole car.
      if (c.line > -1 && left < 24 && c.route.length) { const stop = c.line; { let d = 0, q = 0, before = 0; const over = (n: Lane) => n.wide ? 9 : 6; for (; q < c.route.length; q++) { const n = net.lanes[c.route[q]], f = queue.get(c.route[q] * 8 + c.sides[q]); /* Whoever is between the lights already needs room there first. */ if (n.inner) { f?.forEach(i => { before += this.kinds[cars[i].kind].length + 2; }); continue; } if (f) { const o = cars[f[0]]; if (o.v < (before ? 4 : 1.5) && d + o.s - this.kinds[o.kind].length < g.length + over(n) + before) { if (stop < c.gap) { c.gap = Math.max(0.05, stop); c.lead = 0; c.why = "full"; c.who = f[0]; } } break; } d += n.length; if (d > g.length + over(n)) break; } } }
      // On the crossing already, waiting for long, on the main road, straight on: in this order they go first.
      const on = c.s < 12 && net.arms[l.from] > 2 || arms > 2 && left < 3, way = c.route.length ? this.turn(l, net.lanes[c.route[0]]) : 0, turns = Math.abs(way) > 0.65; c.turns = left < 45 && turns ? way > 0 ? 1 : -1 : c.s < 10 ? c.turns : 0; c.rank = (on ? 8 : 0) + (c.stuck > 10 ? 4 : 0) + (l.wide ? 2 : 0) + (turns ? 0 : 1) + i * 1e-4;
      // The way ahead, as far as it gets.
      const far = c.line > -0.5 && c.line < 6 && c.why !== "red" && c.why !== "full" ? 30 : Math.min(c.gap, 5 + c.v * 1.7 + c.v * c.v * 0.12); let n = 0, s = c.s, lane = l, side = c.side, ex = c.ex, ez = c.ez, q = 0;
      for (; n < AHEAD && (n === 0 || (n - 0.5) * STEP < far + 1); n++) { while (s > lane.length && q < c.route.length) { net.place(lane, lane.length, side, at); const px = at[0] + ex, pz = at[1] + ez; s -= lane.length; lane = net.lanes[c.route[q]]; side = c.sides[q++]; net.place(lane, 0, side, at); ex = px - at[0]; ez = pz - at[1]; } net.place(lane, Math.min(s, lane.length), side, at); const o = (i * AHEAD + n) * 2; ways[o] = at[0] + ex; ways[o + 1] = at[1] + ez; const fade = Math.exp(-STEP / 4.2); ex *= fade; ez *= fade; s += STEP; }
      reachable[i] = n;
    });
    cars.forEach((c, i) => {
      if (!c.live) return; const g = this.kinds[c.kind]; if (mine(i)) this.decide(c, i, walkers, person);
      this.go(c, g, dt);
    });
  }
  /** How hard it brakes or pulls: for whoever is ahead or in its way. */
  private decide(c: Car, i: number, walkers?: Near, person?: (id: number) => [number, number]) {
    const { net, cars, near, ways, reachable } = this;
    const l = net.lanes[c.lane], g = this.kinds[c.kind], left = l.length - c.s, mine = i * AHEAD * 2, cs = c.fx - c.bx, sn = c.fz - c.bz, L = hypot(cs, sn) || 1, hx = cs / L, hz = sn / L; let { gap, lead } = c, top = l.speed;
    if (left < 14 && c.route.length) { const n = net.lanes[c.route[0]]; if (Math.abs(this.turn(l, n)) > 0.65) top = Math.min(top, 4.2); else if (!l.wide && l.next.length > 1) top = Math.min(top, 6); }
    const stop = (d: number, v: number, why: string, who: number) => { if (d < gap) { gap = Math.max(0.05, d); lead = v; c.why = why; c.who = who; } };
    // A short street may end within sight of the crossing. Bring its
    // last car to a stop and let ordinary queue retirement handle it.
    if (!c.route.length && hypot(c.fx - this.eye.x, c.fz - this.eye.z) < 60)
      stop(left - g.length * 0.21, 0, "end", -1);
    // Brake before reaching a parked car, even on a single-lane road.
    if (!this.parking.empty) for (let k = 1; k < reachable[i]; k++) {
      const x = ways[mine + k * 2], z = ways[mine + k * 2 + 1];
      const dx = x - ways[mine + k * 2 - 2], dz = z - ways[mine + k * 2 - 1];
      const d = hypot(dx, dz);
      if (d > 0 && this.parking.occupied(x, z, c.fy, dx / d, dz / d, STEP / 2, halfWidth(g.length))) {
        stop(k * STEP - g.length * 0.21 - 1, 0, "parked", -1);
        break;
      }
    }
    near.each(c.fx, c.fz, 26, o => {
      if (o === i) return; const q = cars[o]; if (!q.live || c.who === o && c.why === "queue" || Number.isNaN(q.fy) !== Number.isNaN(c.fy) || Math.abs(q.fy - c.fy) > 3) return; const h = this.kinds[q.kind], wide = HALF * 2 - 0.15, theirs = o * AHEAD * 2;
      // Whose body is on whose way: that one is waited for.
      const on = (from: number, n: number, b: Car, length: number, clear: number) => { const ux = (b.fx - b.bx) / (length * 0.58), uz = (b.fz - b.bz) / (length * 0.58); for (let k = 0; k < n; k++) for (let e = 0; e < 5; e++) { const d = length * (0.18 - e * 0.25), dx = b.fx + ux * d - ways[from + k * 2], dz = b.fz + uz * d - ways[from + k * 2 + 1]; if (dx * dx + dz * dz < clear * clear) return k; } return -1; };
      // Before the line: whoever is on the crossing in its way leaves that first.
      const waits = c.line > -0.5 && q.rank >= 8 && o !== i, before = (d: number) => waits ? Math.min(d, c.line) : d;
      const body = on(mine, reachable[i], q, h.length, wide * 0.93), me = on(theirs, reachable[o], c, g.length, wide * 0.93), along = ((q.fx - q.bx) * hx + (q.fz - q.bz) * hz) / (h.length * 0.58), v = Math.max(0, q.v * along);
      if (body >= 0 && !(me >= 0 && c.rank > q.rank)) { if (body > 0 || (q.fx - c.fx) * hx + (q.fz - c.fz) * hz > 0) stop(along > 0.8 ? body * STEP - g.length * 0.2 - 1 : before(body * STEP - g.length * 0.2 - 1), waits && along < 0.8 ? 0 : v, "body", o); return; }
      if (me >= 0) return;
      // Where the ways meet: the lower rank lets the other pass, unless it is through long before.
      const clear = wide * wide; for (let k = 0; k < reachable[i]; k++) for (let e = 0; e < reachable[o]; e++) { const dx = ways[mine + k * 2] - ways[theirs + e * 2], dz = ways[mine + k * 2 + 1] - ways[theirs + e * 2 + 1]; if (dx * dx + dz * dz >= clear) continue; if (c.rank > q.rank || (k * STEP + g.length) / Math.max(2.5, c.v) + 1 < e * STEP / Math.max(1, q.v)) return; stop(along > 0.8 ? k * STEP - g.length * 0.2 - 1.2 : before(k * STEP - g.length * 0.2 - 1.2), along > 0.8 ? v : 0, "way", o); return; }
    });
    // People on the way.
    if (walkers && person && !l.up && (!l.wide || left < 16 || c.s < 14)) walkers.each(c.fx, c.fz, 14, o => { const [px, pz] = person(o); for (let k = 0; k < Math.min(reachable[i], 7); k++) if (hypot(px - ways[mine + k * 2], pz - ways[mine + k * 2 + 1]) < 1.35) { if ((px - c.fx) * hx + (pz - c.fz) * hz > 0.2) stop(k * STEP - g.length * 0.2 - 1, 0, "walker", -1); break; } });
    // The viewer, where the roof of a car would reach them now or in the two seconds to come: whoever comes down to the road finds it free.
    const { eye, view } = this, R = view.clear, floor = Number.isNaN(c.fy) ? eye.ground : c.fy; if (eye.y - floor > -1 && eye.y - floor < 12 && Math.abs(eye.x - c.fx) < 40 && Math.abs(eye.z - c.fz) < 40) for (let t = 0; t <= 2; t += 0.5) {
      const x = eye.x + eye.vx * t, z = eye.z + eye.vz * t, up = eye.y + eye.vy * t - floor; if (up < -1 || up > 3.8) continue;
      for (let k = 0; k < reachable[i]; k++) if (hypot(x - ways[mine + k * 2], z - ways[mine + k * 2 + 1]) < 1.9) { if ((x - c.fx) * hx + (z - c.fz) * hz > 0.2) stop(k * STEP - g.length * 0.2 - 1, Math.max(0, eye.vx * hx + eye.vz * hz), "viewer", -1); break; }
      if (R > 0) { const u = x + view.x * (R + 1), w = z + view.z * (R + 1); if (hypot(u - c.fx, w - c.fz) > R) for (let k = 0; k < reachable[i]; k++) if (hypot(u - ways[mine + k * 2], w - ways[mine + k * 2 + 1]) < R) { stop(k * STEP - g.length * 0.2 - 1, Math.max(0, eye.vx * hx + eye.vz * hz), "viewer", -1); break; } }
    }
    const want = c.room + Math.max(0, c.v * c.headway + c.v * (c.v - lead) / (2 * Math.sqrt(1.6 * 2.6))), a = 1.6 * (1 - (c.v / Math.max(0.5, top * c.pace)) ** 4 - (want / Math.max(0.3, gap)) ** 2);
    c.a = Math.max(-7, a); c.red = c.why === "red" ? 40 : c.who >= 0 ? Math.max(0, cars[c.who].red - 1) : 0;
  }
  private go(c: Car, g: Kind, dt: number) {
    const { net, at } = this;
    c.v = Math.max(0, c.v + c.a * dt);
    const advance = c.v * dt;
    // Sample first. Even if the move crosses a junction, a blocked car
    // keeps its old lane, route, odometer and axles together.
    let s = c.s + advance, lane = c.lane, side = c.side, ex = c.ex, ez = c.ez, crossed = 0;
    while (s >= net.lanes[lane].length) {
      if (crossed >= c.route.length) {
        // Several sub-metre connectors can fit inside one slow frame.
        this.plan(c, crossed + 1);
        if (crossed >= c.route.length) {
          if (hypot(c.fx - this.eye.x, c.fz - this.eye.z) < 60) { c.v = 0; c.stuck += dt; }
          else c.live = false;
          return;
        }
      }
      const from = net.lanes[lane];
      net.place(from, from.length, side, at);
      ex += at[0]; ez += at[1]; s -= from.length;
      lane = c.route[crossed]; side = c.sides[crossed++];
      net.place(net.lanes[lane], 0, side, at);
      ex -= at[0]; ez -= at[1];
    }
    net.place(net.lanes[lane], s, side, at);
    const y = at[4];
    const fade = Math.exp(-advance / 4.2), lie = c.aside + 0.09 * Math.sin((c.gone + advance) / 23 + c.aside * 40);
    const fx = at[0] + ex * fade - at[3] * lie, fz = at[1] + ez * fade + at[2] * lie;
    const wheel = g.length * 0.58, dx = fx - c.bx, dz = fz - c.bz, d = hypot(dx, dz) || 1, hx = dx / d, hz = dz / d;
    // The driver looks ahead every third frame at 2 m intervals. Check
    // each intermediate pose as well, including corners on tight turns.
    const x = fx - hx * wheel * 0.5, z = fz - hz * wheel * 0.5;
    let blocked = this.meetsWalker(x, z, y, hx, hz, g.length)
      || this.parking.occupied(x, z, y, hx, hz, g.length * 0.5, halfWidth(g.length));
    if (!blocked && advance > 0) this.near.each(fx, fz, 11, i => {
      const car = this.cars[i];
      if (blocked || car === c || !car.live || Number.isNaN(car.fy) !== Number.isNaN(y) || Math.abs(car.fy - y) > 3) return;
      // Two corners that have caught each other would hold up the whole crossing for good: after a while who goes first scrapes by.
      blocked = !(c.stuck > 12 && c.rank > car.rank) && touches(x, z, hx, hz, g.length, car, this.kinds[car.kind].length);
    });
    if (blocked) {
      c.v = 0;
      c.stuck += dt;
      return;
    }
    c.stuck = c.v < 0.15 ? c.red ? c.stuck : c.stuck + dt : Math.max(0, c.stuck - dt * 2);
    c.gone += advance;
    c.s = s; c.lane = lane; c.side = side;
    c.ex = ex * fade; c.ez = ez * fade;
    if (crossed) {
      c.route.splice(0, crossed); c.sides.splice(0, crossed);
      this.plan(c);
    }
    c.fx = fx; c.fz = fz;
    const ox = c.fx - c.ox, oz = c.fz - c.oz;
    // The angle between where the front wheels go and where the car points, over the distance between the axles.
    if (c.v > 0.3) { const o = hypot(ox, oz); if (o > 1e-3) c.bend += (Math.max(-0.2, Math.min(0.2, (hx * oz - hz * ox) / o / wheel)) - c.bend) * Math.min(1, dt * 6); } c.ox = c.fx; c.oz = c.fz;
    c.bx = c.fx - hx * wheel; c.bz = c.fz - hz * wheel; if (Number.isNaN(y)) { c.fy = c.by = NaN; } else { c.by = Number.isNaN(c.by) ? y : c.by + (c.fy - c.by) * Math.min(1, c.v * dt / wheel); c.fy = y; }
  }
  /** Cars near a place, for whoever is about to step on the road. */
  each(x: number, z: number, r: number, f: (c: Car) => void) { this.near.each(x, z, r, i => f(this.cars[i])); }
}
