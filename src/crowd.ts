// People on foot: each goes its way along the pavements of the map and keeps clear of walls and of the others. Whoever
// wants to get over a road goes up to the kerb, stands there until it is green, some with a phone, and others stand
// behind. In rain they put up umbrellas.
import { hypot } from "./hypot.ts";
import { HUBS } from "../bake/hubs.ts";
import { CROSSING, Near, SHARED, WALK, random, type Net } from "./net.ts";
import type { Traffic } from "./traffic.ts";
import { cloth, dye } from "./wardrobe.ts";

export type Person = {
  who: number; x: number; z: number; y: number; heading: number; goal: number; v: number; pace: number; step: number; size: number; tint: number; wait: number; live: boolean;
  /** Where it wants to go and how fast, as it last chose. */ way: number; want: number; /** The body stands still. */ still: boolean; /** Seconds in this state. */ since: number; phone: boolean;
  /** How much rain it takes before the umbrella goes up, more than 1 for those without one; how far that is open. */ hardy: number; cover: number; canopy: number; seed: number;
  /** The way over a road that it has chosen, and the lights there, or -1. */ over?: { way: number; lights: number; /** It has left the pavement. */ off: boolean }; /** Seconds until it looks for one again. */ look: number;
};
const CANOPIES = [0xdfe7ea, 0xdfe7ea, 0xdfe7ea, 0xdfe7ea, 0x15171c, 0x15171c, 0x1d2a44, 0x7c1f28, 0x3d4a3a, 0x8b7a5e, 0x355f7c];
/** How far one walks to a kerb, and how wide a road can be, in metres. */
const KERB = 9, ROAD = 34;
/** How many stand about away from the crossings where all go at once, against how many do there: those were made where most people cross. */
const ELSEWHERE = 0.5, AROUND = 60;
/** How busy a place is, 0 to 1. */
const busy = (x: number, z: number) => { let b = 0.42; for (const { x: cx, z: cz, r, busy: q } of HUBS) { const d = hypot(x - cx, z - cz); if (d < r * 1.6) b = Math.max(b, q * Math.min(1, (r * 1.6 - d) / (r * 0.6))); } return b; };
const TURNS = [0, 0.35, -0.35, 0.8, -0.8, 1.35, -1.35, 2, -2];
const turned = (a: number, b: number) => { const d = (a - b) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d; };

export class Crowd {
  readonly people: Person[] = []; readonly near = new Near(3); /** Strength of the rain. */ rain = 0; /** Where the viewer is: x, z, and height. */ readonly eye = [0, 0, 1e6]; /** Share of the people who are about at this hour. */ lively = 1;
  private readonly net: Net; private readonly rnd = random(31); private readonly reach: number; private readonly walkers: { speed: number; seconds: number; colours?: readonly number[] }[]; private frame = 0; private readonly bag: number[];
  /** How many sorts of people there are. */ get kinds() { return this.walkers.length; }
  constructor(net: Net, walkers: { speed: number; seconds: number; /** How common. */ share?: number; /** Of what model. */ name?: string; /** Its clothes come in other colours. */ dyed?: boolean }[], count = 260, reach = 140) {
    this.net = net; this.reach = reach; this.walkers = walkers.map(({ speed, seconds, name = "", dyed = true }) => ({ speed, seconds, colours: dyed ? cloth(name) : undefined })); this.bag = walkers.flatMap((w, i) => Array<number>(Math.round((w.share ?? 1) * 10)).fill(i));
    for (let i = 0; i < count; i++) this.people.push({ who: this.bag[Math.floor(this.rnd() * this.bag.length)], x: 0, z: 0, y: 0, heading: 0, goal: 0, v: 0, pace: 1, step: 0, size: 1, tint: 0xffffff, wait: 0, live: false, way: 0, want: 0, still: false, since: 0, phone: false, hardy: 0, cover: 0, canopy: 0, seed: this.rnd(), look: 0 });
  }
  /** How many are wanted round here. */
  private wanted(x: number, z: number) { return Math.round(this.people.length * busy(x, z) * this.lively); }
  /** A way over the road for somebody on the pavement, ahead or to a side: up to the kerb, across, and pavement again. */
  private way(p: Person): Person["over"] {
    const { net } = this; let best = Infinity, over: Person["over"];
    for (let q = -6; q <= 6; q++) {
      const way = p.goal + q * 0.28, c = Math.cos(way), s = Math.sin(way); let kerb = 0, end = 0;
      for (let d = 0.6; d < KERB + ROAD && !end; d += 0.6) {
        const k = net.kind(p.x + c * d, p.z + s * d); if (!k || (!kerb && d > KERB)) break;
        if (k === CROSSING) kerb ||= d; else if (kerb) end = d;
      }
      const cost = Math.abs(q) * 0.28 + kerb * 0.1 + this.rnd() * 1.2; if (!end || cost >= best) continue;
      best = cost; over = { way, lights: net.lights(p.x + c * kerb, p.z + s * kerb), off: false };
    }
    return over;
  }
  /** Metres over the road to the pavement this way, or Infinity if there is none. */
  private ashore(p: Person, way: number): number {
    const c = Math.cos(way), s = Math.sin(way); let d = 0, k = CROSSING; while (d < 60 && k === CROSSING) { d += 0.8; k = this.net.kind(p.x + c * d, p.z + s * d); } return k && k !== CROSSING ? d : Infinity;
  }
  /** The way off the road for somebody on it: on ahead rather than back, unless that is much further. */
  private off(p: Person, way: number): number {
    if (this.ashore(p, way) < Infinity) return way; let best = Infinity, out = way;
    for (let q = -9; q < 9; q++) { const w = way + q * Math.PI / 9, d = this.ashore(p, w) + Math.abs(q) * 2.5; if (d < best) { best = d; out = w; } } return out;
  }
  /** Whether somebody who wants to get over stands now: at the kerb while it is red, or behind others who do. */
  private waits(p: Person, i: number): boolean {
    const { net, near, people } = this, { way, lights } = p.over!; if (lights < 0 || net.walks(lights, way) === 2) return false;
    const c = Math.cos(way), s = Math.sin(way); if (net.kind(p.x + c * 0.8, p.z + s * 0.8) === CROSSING) return true;
    let behind = false; near.each(p.x, p.z, 1, o => { const q = people[o]; if (o === i || !q.live || !q.over || q.want > 0) return; const x = q.x - p.x, z = q.z - p.z, ahead = x * c + z * s; if (ahead > 0.2 && ahead < 0.95 && Math.abs(z * c - x * s) < 0.45) behind = true; }); return behind;
  }
  private open(x: number, z: number, from: number, heading: number): boolean {
    const k = this.net.kind(x, z); if (k === WALK || k === SHARED) return true; if (k !== CROSSING) return false; if (from === CROSSING) return true;
    // At the kerb: only with the light, or with nobody coming where there is none.
    const j = this.net.lights(x, z); return j < 0 || this.net.walks(j, heading) === 2;
  }
  private enter(p: Person, x: number, z: number, from: number, to: number): boolean {
    for (let k = 0; k < 24; k++) {
      const r = from + (to - from) * Math.sqrt(this.rnd()), a = this.rnd() * 6.283, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, kind = this.net.kind(px, pz); if (kind !== WALK && !(kind === SHARED && /* Without a pavement there are cars; the busier the place, the fewer. */ this.rnd() < busy(px, pz) ** 2)) continue;
      if (this.rnd() > ELSEWHERE) { const j = this.net.junctionAt(px, pz, AROUND); if (j < 0 || !this.net.junctions[j].all) continue; }
      let clear = true; this.near.each(px, pz, 1, i => { const o = this.people[i]; if (o.live && hypot(o.x - px, o.z - pz) < 0.9) clear = false; }); if (!clear) continue;
      // Along the pavement: the way that stays on it longest.
      let best = 0, h = 0; for (let q = 0; q < 12; q++) { const b = q * Math.PI / 6 + this.rnd() * 0.3; let d = 0; while (d < 14 && this.net.kind(px + Math.cos(b) * d, pz + Math.sin(b) * d) === kind) d++; if (d + this.rnd() * 3 > best) { best = d; h = b; } }
      const hardy = this.rnd() < 0.14 ? 2 : 0.08 + this.rnd() * 0.3, { colours } = this.walkers[p.who], beside: number[] = []; if (colours) this.near.each(px, pz, 9, i => { const o = this.people[i]; if (o.live && o.who === p.who) beside.push(o.tint); });
      Object.assign(p, { x: px, z: pz, heading: h, goal: h, way: h, pace: 0.84 + this.rnd() * 0.36, step: this.rnd(), size: 0.92 + this.rnd() * 0.1, tint: colours && this.rnd() > 0.12 ? dye(colours, this.rnd(), beside) : -1, over: undefined, look: this.rnd() * 2, v: 1, want: 1, wait: 0, live: true, still: false, since: 9, phone: this.rnd() < 0.45, hardy, cover: this.rain > hardy ? 1 : 0, canopy: CANOPIES[Math.floor(this.rnd() * CANOPIES.length)], y: this.net.height(px, pz) + (kind === WALK ? 0.15 : 0) }); this.near.add(this.people.indexOf(p), px, pz); return true;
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
    /* The road is no place to stroll: whoever is on it goes straight over, and looks now and then whether that still leads to the pavement. */
    if (here === CROSSING && (!p.over?.off || (p.look -= dt) < 0)) { p.look = 1; p.over = { way: this.off(p, p.over?.way ?? p.goal), lights: -1, off: true }; }
    if (p.over) { if (here === CROSSING) p.over.off = true; else if (p.over.off) { p.over = undefined; p.look = 6 + this.rnd() * 12; } }
    else if (here === WALK && (p.look -= dt) < 0) { p.look = 2 + this.rnd() * 4; if (this.rnd() < 0.7) p.over = this.way(p); }
    if (p.over) { p.goal = p.over.way; if (!p.over.off && this.waits(p, i)) { p.way = p.goal; p.want = p.wait = 0; return; } }
    /* A crowd makes room, but pushes nobody off the kerb. */ const firm = (x: number, z: number) => { const k = net.kind(x, z); return k !== 0 && (k !== CROSSING || here === CROSSING); };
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
    let speed = this.walkers[p.who].speed * p.pace; if (!found) { speed = 0; p.wait += dt; if (p.wait > 14 + p.pace * 20 || here === 0) { p.goal += 1.6 + this.rnd() * 3; p.wait = 0; p.over = undefined; } } else p.wait = 0;
    // The light is about to change, or it rains: quicker.
    if (here === CROSSING) { const j = net.lights(p.x, p.z); if (j >= 0 && net.walks(j, p.heading) < 2) speed *= 1.35; } if (this.rain > 0.2 && p.cover < 0.5) speed *= 1.15;
    if (found && here === SHARED && traffic) traffic.each(p.x, p.z, 7, c => { if (c.live && c.v > 1 && !(c.fy > p.y + 3) && hypot(c.fx - p.x, c.fz - p.z) < 5) speed *= 0.4; });
    for (let k = 0; k < xs.length; k += 2) { const d = hypot(xs[k], xs[k + 1]); if (d < 0.62 && d > 1e-3) { const q = (0.62 - d) * 0.5, nx = p.x - xs[k] / d * q, nz = p.z - xs[k + 1] / d * q; if (firm(nx, nz)) { p.x = nx; p.z = nz; } } }
    if (met) { const d = hypot(ex, ez), q = Math.min(0.25, (1.7 - d) * 0.5); if (q > 0 && d > 1e-3) { const nx = p.x - ex / d * q, nz = p.z - ez / d * q; if (firm(nx, nz)) { p.x = nx; p.z = nz; } } }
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
