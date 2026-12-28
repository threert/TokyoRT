// People on foot: each goes its way along the pavements of the map, keeps clear of walls and of the others, waits for
// green before it crosses, and stands meanwhile, some with a phone. In rain they put up umbrellas.
import { hypot } from "./hypot.ts";
import { HUBS } from "../bake/hubs.ts";
import { CROSSING, Near, SHARED, WALK, random, type Net } from "./net.ts";
import type { Traffic } from "./traffic.ts";

export type Person = {
  who: number; x: number; z: number; y: number; heading: number; goal: number; v: number; pace: number; step: number; size: number; tint: number; wait: number; live: boolean;
  /** Where it wants to go and how fast, as it last chose. */ way: number; want: number; /** The body stands still. */ still: boolean; /** Seconds in this state. */ since: number; phone: boolean;
  /** How much rain it takes before the umbrella goes up, more than 1 for those without one; how far that is open. */ hardy: number; cover: number; canopy: number; seed: number;
};
const COATS = [0x6a6c70, 0x3a3c42, 0xb7a88f, 0x7d8896, 0x5a4b40, 0xcfc9bc, 0x46505c, 0x7a3f38, 0x4f5b48, 0x24324a, 0x8f8a80, 0x9c5a4a, 0x2a2c30];
const CANOPIES = [0xdfe7ea, 0xdfe7ea, 0xdfe7ea, 0xdfe7ea, 0x15171c, 0x15171c, 0x1d2a44, 0x7c1f28, 0x3d4a3a, 0x8b7a5e, 0x355f7c];
const TURNS = [0, 0.35, -0.35, 0.8, -0.8, 1.35, -1.35, 2, -2];
const turned = (a: number, b: number) => { const d = (a - b) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d; };

export class Crowd {
  readonly people: Person[] = []; readonly near = new Near(3); /** Strength of the rain. */ rain = 0; /** Where the viewer is: x, z, and height. */ readonly eye = [0, 0, 1e6]; /** Share of the people who are about at this hour. */ lively = 1;
  private readonly net: Net; private readonly rnd = random(31); private readonly reach: number; private readonly walkers: { speed: number; seconds: number; dyed?: boolean }[]; private frame = 0; private readonly bag: number[];
  /** How many sorts of people there are. */ get kinds() { return this.walkers.length; }
  constructor(net: Net, walkers: { speed: number; seconds: number; /** How common. */ share?: number; /** Its clothes come in other colours. */ dyed?: boolean }[], count = 260, reach = 140) {
    this.net = net; this.reach = reach; this.walkers = walkers; this.bag = walkers.flatMap((w, i) => Array<number>(Math.round((w.share ?? 1) * 10)).fill(i));
    for (let i = 0; i < count; i++) this.people.push({ who: this.bag[Math.floor(this.rnd() * this.bag.length)], x: 0, z: 0, y: 0, heading: 0, goal: 0, v: 0, pace: 1, step: 0, size: 1, tint: 0xffffff, wait: 0, live: false, way: 0, want: 0, still: false, since: 0, phone: false, hardy: 0, cover: 0, canopy: 0, seed: this.rnd() });
  }
  /** How many are wanted round here. */
  private wanted(x: number, z: number) { let b = 0.42; for (const { x: cx, z: cz, r, busy: q } of HUBS) { const d = hypot(x - cx, z - cz); if (d < r * 1.6) b = Math.max(b, q * Math.min(1, (r * 1.6 - d) / (r * 0.6))); } return Math.round(this.people.length * b * this.lively); }
  private open(x: number, z: number, from: number, heading: number): boolean {
    const k = this.net.kind(x, z); if (k === WALK || k === SHARED) return true; if (k !== CROSSING) return false; if (from === CROSSING) return true;
    // At the kerb: only with the light, or with nobody coming where there is none.
    const j = this.net.junctionAt(x, z); return j < 0 || this.net.walks(j, heading) === 2;
  }
  private enter(p: Person, x: number, z: number, from: number, to: number): boolean {
    for (let k = 0; k < 24; k++) {
      const r = from + (to - from) * Math.sqrt(this.rnd()), a = this.rnd() * 6.283, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, kind = this.net.kind(px, pz); if (kind !== WALK && !(kind === SHARED && this.rnd() < 0.3)) continue;
      let clear = true; this.near.each(px, pz, 1, i => { const o = this.people[i]; if (o.live && hypot(o.x - px, o.z - pz) < 0.9) clear = false; }); if (!clear) continue;
      // Along the pavement: the way that stays on it longest.
      let best = 0, h = 0; for (let q = 0; q < 12; q++) { const b = q * Math.PI / 6 + this.rnd() * 0.3; let d = 0; while (d < 14 && this.net.kind(px + Math.cos(b) * d, pz + Math.sin(b) * d) === kind) d++; if (d + this.rnd() * 3 > best) { best = d; h = b; } }
      const hardy = this.rnd() < 0.14 ? 2 : 0.08 + this.rnd() * 0.3;
      Object.assign(p, { x: px, z: pz, heading: h, goal: h, way: h, pace: 0.84 + this.rnd() * 0.36, step: this.rnd(), size: 0.92 + this.rnd() * 0.1, tint: this.rnd() * +(this.walkers[p.who].dyed ?? true) > 0.12 ? COATS[Math.floor(this.rnd() * COATS.length)] : -1, v: 1, want: 1, wait: 0, live: true, still: false, since: 9, phone: this.rnd() < 0.45, hardy, cover: this.rain > hardy ? 1 : 0, canopy: CANOPIES[Math.floor(this.rnd() * CANOPIES.length)], y: this.net.height(px, pz) + (kind === WALK ? 0.15 : 0) }); this.near.add(this.people.indexOf(p), px, pz); return true;
    }
    return false;
  }
  update(x: number, z: number, dt: number, traffic?: Traffic) {
    const { net, near, people } = this, first = this.frame === 0, EACH = 7, now = this.frame++ % EACH; if (now === 0 || first) { near.clear(); people.forEach((p, i) => { if (p.live) near.add(i, p.x, p.z); }); }
    let count = 0, spare: Person[] | undefined; const wanted = this.wanted(x, z);
    for (const p of people) { if (!p.live) { (spare ??= []).push(p); continue; } const d = hypot(p.x - x, p.z - z); if (d > this.reach * 1.12 || (count > wanted && d > this.reach * 0.6)) { p.live = false; continue; } count++; }
    // After a jump the place fills at once.
    if (spare) { const empty = count < wanted * 0.25; let born = 0; for (const p of spare) { if (count >= wanted || born >= (empty ? 400 : 4)) break; if (this.enter(p, x, z, empty ? 2 : this.reach * 0.72, this.reach)) count++; born++; } }
    for (let i = 0; i < people.length; i++) { const p = people[i]; if (!p.live) continue; if (first || i % EACH === now) this.steer(p, i, dt * EACH, traffic); this.go(p, dt); }
  }
  /** Looks where to go next: some eight times a second. */
  private steer(p: Person, i: number, dt: number, traffic?: Traffic) {
    const { net, near, people } = this, here = net.kind(p.x, p.z); let best = Infinity, way = p.heading, found = false;
    // Whoever is close: once, for all directions.
    const xs: number[] = []; near.each(p.x, p.z, 2.6, o => { if (o === i) return; const q = people[o]; if (q.live) xs.push(q.x - p.x, q.z - p.z); });
    // Whoever looks on stands there as well, and is given more room: a back before the lens is no view of a street.
    const ex = this.eye[0] - p.x, ez = this.eye[1] - p.z, met = Math.abs(ex) < 4.5 && Math.abs(ez) < 4.5 && Math.abs(this.eye[2] - p.y) < 2.4;
    for (let n = 0; n < TURNS.length; n++) {
      const t = TURNS[n], h = p.goal + t, c = Math.cos(h), s = Math.sin(h); let cost = Math.abs(t) * 1.1 + Math.abs(turned(h, p.heading)) * 0.5; if (cost >= best) continue;
      // Room for the shoulders, now and in two steps.
      if (!this.open(p.x + c * 0.7, p.z + s * 0.7, here, h)) continue;
      if (!this.open(p.x + c * 1.5, p.z + s * 1.5, here, h)) cost += 1.4; if (!this.open(p.x + c * 3.2, p.z + s * 3.2, here, h)) cost += 0.7;
      for (let e = -0.45; e < 1; e += 0.9) if (!net.kind(p.x + c * 0.8 - s * e, p.z + s * 0.8 + c * e)) cost += 0.7;
      for (let k = 0; k < xs.length; k += 2) { const f = xs[k] * c + xs[k + 1] * s, side = Math.abs(xs[k + 1] * c - xs[k] * s); if (f > 0 && f < 2.4 && side < 0.6) cost += (1 - f / 2.6) * (1.3 - side) * 1.6; }
      if (met) { const f = ex * c + ez * s, side = Math.abs(ez * c - ex * s); if (f > 0 && side < 1.7) cost += (1 - f / 6.4) * (2.4 - side) * 1.4; }
      if (cost < best) { best = cost; way = h; found = true; }
    }
    let speed = this.walkers[p.who].speed * p.pace; if (!found) { speed = 0; p.wait += dt; if (p.wait > 14 + p.pace * 20 || here === 0) { p.goal += 1.6 + this.rnd() * 3; p.wait = 0; } } else p.wait = 0;
    // The light is about to change, or it rains: quicker.
    if (here === CROSSING) { const j = net.junctionAt(p.x, p.z); if (j >= 0 && net.walks(j, p.heading) < 2) speed *= 1.35; } if (this.rain > 0.2 && p.cover < 0.5) speed *= 1.15;
    if (found && here === SHARED && traffic) traffic.each(p.x, p.z, 7, c => { if (c.live && c.v > 1 && !(c.fy > p.y + 3) && hypot(c.fx - p.x, c.fz - p.z) < 5) speed *= 0.4; });
    for (let k = 0; k < xs.length; k += 2) { const d = hypot(xs[k], xs[k + 1]); if (d < 0.62 && d > 1e-3) { const q = (0.62 - d) * 0.5, nx = p.x - xs[k] / d * q, nz = p.z - xs[k + 1] / d * q; if (net.kind(nx, nz)) { p.x = nx; p.z = nz; } } }
    if (met) { const d = hypot(ex, ez), q = Math.min(0.25, (1.7 - d) * 0.5); if (q > 0 && d > 1e-3) { const nx = p.x - ex / d * q, nz = p.z - ez / d * q; if (net.kind(nx, nz)) { p.x = nx; p.z = nz; } } }
    p.way = way; p.want = speed; p.goal += turned(way, p.goal) * Math.min(1, dt * 0.35) + (this.rnd() - 0.5) * dt * 0.12;
  }
  private go(p: Person, dt: number) {
    const { net } = this, w = this.walkers[p.who]; p.since += dt; p.heading += turned(p.way, p.heading) * Math.min(1, dt * (p.still ? 1.5 : 4.5)); p.v += (p.want - p.v) * Math.min(1, dt * 5);
    // Where one foot passes the other the body is nearest to standing: there it stops, and from there it starts.
    const pass = Math.min(Math.abs(p.step - 0.25), Math.abs(p.step - 0.75)) < 0.04; if (p.still) { if (p.want > 0.3 && p.since > 0.25) { p.still = false; p.since = 0; p.step = p.step < 0.5 ? 0.25 : 0.75; } } else if (p.want < 0.2 && p.v < 0.35 && pass) { p.still = true; p.since = 0; p.v = 0; }
    const up = this.rain > p.hardy ? 1 : 0; p.cover += Math.max(-dt * 2, Math.min(dt * 2, up - p.cover));
    if (!p.still) {
      const nx = p.x + Math.cos(p.heading) * p.v * dt, nz = p.z + Math.sin(p.heading) * p.v * dt; if (net.kind(nx, nz) || !net.kind(p.x, p.z)) { p.x = nx; p.z = nz; }
      // The walk goes on as fast as the ground passes, so that feet stay where they stand.
      p.step = (p.step + Math.max(p.v, 0.3) / (w.speed * p.size) * dt / w.seconds) % 1;
    }
    const y = net.height(p.x, p.z) + (net.kind(p.x, p.z) === WALK ? 0.15 : 0); p.y += (y - p.y) * Math.min(1, dt * 9);
  }
}
