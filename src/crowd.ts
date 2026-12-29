// People on foot: each goes its way along the pavements of the map, keeps clear of walls and of the others, waits for
// green before it crosses, and stands meanwhile, some with a phone. In rain they put up umbrellas.
import { encounterBand,outerwear } from "./wardrobe.ts";
import { hypot } from "./hypot.ts";
import { HUBS } from "../bake/hubs.ts";
import { CROSSING, Near, SHARED, WALK, random, type Net } from "./net.ts";
import { catchments, destination, walkDistance, walkLines, type Trip, type WalkLine } from "./pedestrian.ts";
import type { Traffic } from "./traffic.ts";
import type { Promenades } from "./promenade.ts";
import { postCost, streetPosts } from "./posts.ts";

export type Person = {
  /** Increments when a reused slot gets a new pedestrian, even if clothes match. */ born: number;
  /** Present from joining the queue until both feet have reached the far pavement. */ trip?: Trip;
  /** Earliest time at which a further trip to the junction is wanted. */ returnAt?: number;
  who: number; x: number; z: number; y: number; heading: number; goal: number; v: number; pace: number; step: number; size: number; tint: number; wait: number; live: boolean;
  /** Where it wants to go and how fast, as it last chose. */ way: number; want: number; /** The body stands still. */ still: boolean; /** Seconds in this state. */ since: number; phone: boolean;
  /** How much rain it takes before the umbrella goes up, more than 1 for those without one; how far that is open. */ hardy: number; cover: number; canopy: number; seed: number;
};
const CANOPIES = [0xdfe7ea, 0xdfe7ea, 0xdfe7ea, 0xdfe7ea, 0x15171c, 0x15171c, 0x1d2a44, 0x7c1f28, 0x3d4a3a, 0x8b7a5e, 0x355f7c];
const TURNS = [0, 0.35, -0.35, 0.8, -0.8, 1.35, -1.35, 2, -2];
const turned = (a: number, b: number) => { const d = (a - b) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d; };

/** Rendering and headless street checks use the same gait and coat distribution.
 * Exclude legacy meshes whose simplified atlas breaks apart. */
export function walkerMix<T extends { name: string }>(models: T[]) {
  return models.map(p => {
    const dyed = /_[fm]$/.test(p.name);
    return { ...p, dyed, share: dyed ? 1 : /fisher|teacher/.test(p.name) ? 0 : 0.25 };
  });
}

export class Crowd {
  readonly people: Person[] = []; readonly near = new Near(3); /** Strength of the rain. */ rain = 0; /** Where the viewer is: x, z, and height. */ readonly eye = [0, 0, 1e6]; /** Share of the people who are about at this hour. */ lively = 1;
  private readonly lines: WalkLine[];
  private readonly routes: ReturnType<typeof catchments>;
  private readonly transfers: WalkLine[];
  private readonly station: ReturnType<typeof catchments>;
  private nextSteer = 0;
  private periods = 7;
  private readonly net: Net; private readonly rnd = random(31); private readonly reach: number; private readonly walkers: { name?: string; speed: number; seconds: number; dyed?: boolean }[]; private frame = 0; private readonly bag: number[];
  /** How many sorts of people there are. */ get kinds() { return this.walkers.length; }
  constructor(net: Net, walkers: { name?: string; speed: number; seconds: number; /** How common. */ share?: number; /** Its clothes come in other colours. */ dyed?: boolean }[], count = 260, reach = 140) {
    this.net = net; this.lines = walkLines(net); this.routes = catchments(net, this.lines);
    this.transfers = this.lines.filter(l => l.transfer);
    this.station = catchments(net, this.transfers);
    this.reach = reach; this.walkers = walkers; this.bag = walkers.flatMap((w, i) => Array<number>(Math.round((w.share ?? 1) * 10)).fill(i));
    for (let i = 0; i < count; i++) this.people.push({ born: 0, who: this.bag[Math.floor(this.rnd() * this.bag.length)], x: 0, z: 0, y: 0, heading: 0, goal: 0, v: 0, pace: 1, step: 0, size: 1, tint: 0xffffff, wait: 0, live: false, way: 0, want: 0, still: false, since: 0, phone: false, hardy: 0, cover: 0, canopy: 0, seed: this.rnd() });
  }
  /** How many are wanted round here. */
  private wanted(x: number, z: number) { let b = 0.42; for (const { x: cx, z: cz, r, busy: q } of HUBS) { const d = hypot(x - cx, z - cz); if (d < r * 1.6) b = Math.max(b, q * Math.min(1, (r * 1.6 - d) / (r * 0.6))); } return Math.round(this.people.length * b * this.lively); }
  private open(x: number, z: number, from: number, heading: number): boolean {
    const k = this.net.kind(x, z); if (k === WALK || k === SHARED) return true; if (k !== CROSSING) return false; if (from === CROSSING) return true;
    // At the kerb: only with the light, or with nobody coming where there is none.
    const j = this.net.junctionAt(x, z);
    // A measured crossing has separate flows. Join one before stepping off
    // the kerb, so a wandering walker cannot turn into a live traffic lane.
    return j < 0 || (!this.net.junctions[j].crossing && this.net.walks(j, heading) === 2);
  }
  private spawn(p: Person, px: number, pz: number, h: number, line?: WalkLine) {
    const hardy = this.rnd() < 0.14 ? 2 : 0.08 + this.rnd() * 0.3;
    const model=this.walkers[p.who],dyed=model.dyed??true;
    // Same cut on two people walking towards one another may meet
    // long after they join. Only pick the dye at birth, never in view.
    const neighbours:{who:number;tint:number;band?:number}[]=[],ux=Math.cos(h),uz=Math.sin(h);
    if(dyed)for(const o of this.people){
      if(o===p || !o.live)continue;
      const dx=o.x-px,dz=o.z-pz;
      if(dx*dx+dz*dz<9.6**2)neighbours.push(o);
      else if(o.who===p.who)
        neighbours.push({who:o.who,tint:o.tint,band:encounterBand(dx,dz,ux,uz,o.heading)});
    }
    Object.assign(p, {
      born: p.born + 1, x: px, z: pz, heading: h, goal: h, way: h, pace: 0.84 + this.rnd() * 0.36,
      step: line ? (this.rnd() < 0.5 ? 0.25 : 0.75) : this.rnd(), size: 0.92 + this.rnd() * 0.1,
      tint: outerwear(dyed?model.name??"":"",p.who,this.rnd()*+dyed>.12?this.rnd():-1,p.seed,neighbours),
      v: line ? 0 : 1, want: line ? 0 : 1, wait: 0, live: true, still: !!line, since: 9,
      phone: this.rnd() < 0.45, hardy, cover: this.rain > hardy ? 1 : 0,
      canopy: CANOPIES[Math.floor(this.rnd() * CANOPIES.length)],
      y: this.net.height(px, pz) + (this.net.kind(px, pz) === WALK ? 0.15 : 0)
    });
    p.returnAt = -1;
    p.trip = line ? { line, started: false, delay: 0.06 + this.rnd() * 0.4 } : undefined;
    this.near.add(this.people.indexOf(p), px, pz);
    return true;
  }
  private room(x: number, z: number, gap: number) {
    let clear = true;
    this.near.each(x, z, gap, i => {
      const o = this.people[i];
      if (o.live && (o.x - x) ** 2 + (o.z - z) ** 2 < gap * gap) clear = false;
    });
    return clear;
  }
  private enter(p: Person, x: number, z: number, from: number, to: number, lines: WalkLine[],
    avenue?: ReturnType<Promenades["access"]>, share=0): boolean {
    if (avenue && this.rnd()<share) {
      for (let k=0;k<16;k++) {
        let sense=this.rnd()<0.5 ? -1 : 1;
        const side=(this.rnd()-0.5)*6.7-sense*0.52;
        const a=avenue.point(this.rnd(),side);
        const d=hypot(a.x-x,a.z-z);
        if (d<from || d>to || !this.room(a.x,a.z,1.08)) continue;
        // After the initial population, most arrivals come from beyond
        // the active area and are headed in along the street.
        if (from>to*0.6 && this.rnd()<0.84) sense=(a.x-x)*a.tx+(a.z-z)*a.tz>0?-1:1;
        const legal=(t: number) => {
          const kind=this.net.kind(a.x+a.tx*t*sense,a.z+a.tz*t*sense);
          return kind===WALK || kind===SHARED;
        };
        if (!legal(0) || !legal(0.8) || !legal(1.8)) continue;
        this.spawn(p,a.x,a.z,Math.atan2(sense*a.tz,sense*a.tx)+(this.rnd()-0.5)*0.23);
        // Let a shopping trip last roughly one walk down the street
        // before a station crossing can attract it.
        if (p.seed<0.75) p.returnAt=this.net.time+Math.min(62,to*0.63);
        return true;
      }
    }
    // On arrival at a busy junction the previous light has already filled
    // the waiting areas. Subsequent arrivals walk up from outside the view.
    if (lines.length && this.rnd() < 0.78) {
      for (let i = 0; i < 18; i++) {
        const line = lines[Math.floor(this.rnd() * lines.length)];
        const depth = this.rnd() ** 1.3 * (line.transfer ? 10.7 : 5.2), side = (this.rnd() - 0.5) * 0.34;
        const px = line.x - line.dx * depth - line.dz * side, pz = line.z - line.dz * depth + line.dx * side;
        const d = hypot(px - x, pz - z);
        if (d < Math.max(from, 5) || d > to || !this.room(px, pz, 0.64)) continue;
        let clear = true;
        for (let s = 0; s <= depth; s += 0.45) {
          const k = this.net.kind(px + s * line.dx, pz + s * line.dz);
          if (k !== WALK && k !== SHARED) { clear = false; break; }
        }
        if (clear) return this.spawn(p, px, pz, line.angle + (this.rnd() - 0.5) * 0.38, line);
      }
    }
    for (let k = 0; k < 24; k++) {
      const r = from + (to - from) * Math.sqrt(this.rnd()), a = this.rnd() * 6.283, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, kind = this.net.kind(px, pz);
      if (kind !== WALK && !(kind === SHARED && this.rnd() < 0.3) || !this.room(px, pz, 0.9)) continue;
      // Along the pavement: the way that stays on it longest.
      let best = 0, h = 0; for (let q = 0; q < 12; q++) { const b = q * Math.PI / 6 + this.rnd() * 0.3; let d = 0; while (d < 14 && this.net.kind(px + Math.cos(b) * d, pz + Math.sin(b) * d) === kind) d++; if (d + this.rnd() * 3 > best) { best = d; h = b; } }
      return this.spawn(p, px, pz, h);
    }
    return false;
  }
  update(x: number, z: number, dt: number, traffic?: Traffic) {
    // Seven frames between decisions at full speed used to become 0.7 s
    // during a warm-up. A pole can be passed in that time. Adjust only at
    // a cycle boundary so that an uneven frame rate cannot starve a group.
    const { net, near, people } = this, first = this.frame++ === 0;
    const now = this.nextSteer;
    if (!now) this.periods = Math.min(7, Math.max(1, Math.round(.16 / Math.max(dt,.001))));
    const EACH = this.periods;
    this.nextSteer = (now+1)%EACH;
    if (!now || dt>.06) {
      near.clear();
      people.forEach((p,i)=>{ if (p.live) near.add(i,p.x,p.z); });
    }
    let count = 0, spare: Person[] | undefined; const wanted = this.wanted(x, z);
    for (const p of people) { if (!p.live) { (spare ??= []).push(p); continue; } const d = hypot(p.x - x, p.z - z); if (d > this.reach * 1.12 || (count > wanted && d > this.reach * 0.6)) { p.live = false; continue; } count++; }
    // After a jump the place fills at once.
    if (spare) { const empty = count < wanted * 0.25, lines = this.lines.filter(l => hypot(l.x - x, l.z - z) < this.reach + 5);
      const avenue = count<wanted && this.net.promenades?.access(x,z,this.reach);
      const distance = avenue ? lines.reduce((d,l)=>Math.min(d,hypot(x-l.x,z-l.z)),Infinity) : 0;
      const share = avenue ? avenue.strength*Math.min(0.45,0.06+distance/90) : 0;
      for (const l of this.transfers) if (lines.includes(l)) lines.push(l,l,l);
      let born=0;
      for (const p of spare) {
        if (count>=wanted || born>=(empty?400:4)) break;
        if (this.enter(p,x,z,empty?2:this.reach*0.72,this.reach,lines,avenue || undefined,share)) count++;
        born++;
      }
    }
    for (let i = 0; i < people.length; i++) { const p = people[i]; if (!p.live) continue; if (p.trip) this.cross(p, i, dt); else if (first || i % EACH === now) this.steer(p, i, dt * EACH, traffic); this.go(p, dt); }
    if (net.surveyed) net.clearCrossings(dt, id => people.some(p => p.live && p.trip?.started &&
      p.trip.line.junction === id && net.kind(p.x, p.z) === CROSSING));
  }
  /** Keep the opposing streams on different sides of the stripes and let a
   * queue start from the front. Once on the road, clear it even on amber. */
  private cross(p: Person, i: number, dt: number) {
    const { net, near, people } = this;
    const trip = p.trip!, { line } = trip, { dx, dz } = line;
    const x = p.x - line.x, z = p.z - line.z, s = dx * x + dz * z, offset = dx * z - dz * x;
    const here = net.kind(p.x, p.z);
    if (s >= line.length - 1.45 && here !== CROSSING) {
      p.trip = undefined;
      p.returnAt = net.time + 21 + 40 * p.seed;
      p.goal = p.way = line.angle + (p.seed - 0.5) * 0.8;
      return;
    }
    // A serrated kerb can put a second pavement cell immediately after
    // the first stripe. A person still at the near kerb must wait again.
    if (trip.started && here !== CROSSING && s < line.length / 2) trip.started = false;
    const light = net.walks(line.junction, line.angle);
    if (light === 2) trip.delay -= dt;
    const go = trip.started || (light === 2 && trip.delay <= 0);
    let speed = Math.max(1.42, this.walkers[p.who].speed * p.pace);
    if (trip.started && light !== 2) speed = Math.max(1.65, speed * 1.12);
    if (!go) speed = Math.min(speed, Math.max(0, -s * 1.8));
    let drift = 0, shiftX = 0, shiftZ = 0;
    near.each(p.x, p.z, 1.6, o => {
      if (i === o) return;
      const q = people[o]; if (!q.live) return;
      const u = q.x - p.x, v = q.z - p.z, f = u * dx + v * dz, side = v * dx - u * dz;
      // Merge two approaching files without letting a stationary pedestrian
      // slide through the person in front. Never push someone onto the road.
      const dist2 = u * u + v * v;
      if (dist2 < 0.54 * 0.54 && dist2 > 1e-7) {
        const dist = Math.sqrt(dist2), pressure = (0.54 - dist) * (q.still && !p.still ? 0.72 : 0.45) / dist;
        shiftX -= u * pressure; shiftZ -= v * pressure;
      }
      if (Math.abs(side) > 0.57 || f < -0.25 || f > 1.6) return;
      const gap = f - Math.sqrt(0.57 ** 2 - side ** 2);
      if (f > 0.05 && (q.trip?.line === line || (!go && Math.abs(side) < 0.46))) speed = Math.min(speed, Math.max(0, gap * 2.2 + q.v * 0.85));
      else if (gap < 0.55) drift += (side > 0 ? -1 : 1) * (0.57 - Math.abs(side)) * Math.min(1, 0.55 - gap);
    });
    if (shiftX || shiftZ) {
      const k = net.kind(p.x + shiftX, p.z + shiftZ);
      if (k === here) { p.x += shiftX; p.z += shiftZ; }
    }
    const ex = p.x - this.eye[0], ez = p.z - this.eye[1];
    if (Math.abs(this.eye[2] - p.y) < 2.4 && ex * ex + ez * ez < 6.25) {
      const side = ez * dx - ex * dz;
      drift += (side > 0 ? 1 : -1) * Math.max(0, 1.25 - Math.abs(side));
      const r = Math.max(0.01, hypot(ex, ez)), push = Math.max(0, Math.min(dt * 2.3, 1.23 - r)) / r;
      if (push && net.kind(p.x + ex * push, p.z + ez * push) === here) { p.x += ex * push; p.z += ez * push; }
    }
    p.goal = line.angle;
    p.way = line.angle + Math.max(-0.64, Math.min(0.64, drift - offset * 0.65));
    p.want = speed < 0.14 ? 0 : speed;
  }
  /** Looks where to go next: some eight times a second. */
  private steer(p: Person, i: number, dt: number, traffic?: Traffic) {
    const { net, near, people } = this, here = net.kind(p.x, p.z); let best = Infinity, way = p.heading, found = false;
    // Some people head between the station and the commercial street,
    // even if another crossing happens to be closer on this pavement.
    const ready = net.time >= (p.returnAt ?? 0);
    const transfer = ready && p.seed < 0.43 && walkDistance(this.station, p.x, p.z);
    const field = transfer ? this.station : this.routes;
    const distance = transfer || (p.seed < 0.76 && ready ? walkDistance(field, p.x, p.z) : 0);
    if (distance <= (transfer ? 16 : 8) && ready && (here === WALK || here === SHARED)) {
      const line = destination(transfer ? this.transfers : this.lines, p.x, p.z, p.heading);
      if (line) {
        p.trip = { line, started: false, delay: 0.07 + p.seed * 0.35 };
        this.cross(p, i, dt);
        return;
      }
    }
    // Whoever is close: once, for all directions.
    const xs: number[] = []; near.each(p.x, p.z, 2.6, o => { if (o === i) return; const q = people[o]; if (q.live) xs.push(q.x - p.x, q.z - p.z); });
    // Whoever looks on stands there as well, and is given more room: a back before the lens is no view of a street.
    const ex = this.eye[0] - p.x, ez = this.eye[1] - p.z, met = Math.abs(ex) < 4.5 && Math.abs(ez) < 4.5 && Math.abs(this.eye[2] - p.y) < 2.4;
    const posts = net.surveyed ? streetPosts.around(p.x,p.z) : undefined;
    const loads = net.deliveries?.around(p.x,p.z);
    for (let n = 0; n < TURNS.length; n++) {
      const t = TURNS[n], h = p.goal + t, c = Math.cos(h), s = Math.sin(h); let cost = Math.abs(t) * 1.1 + Math.abs(turned(h, p.heading)) * 0.5;
      // Compare progress on the pavement, not straight-line distance through a shop.
      if (distance) {
        const away = walkDistance(field, p.x + c * 2.4, p.z + s * 2.4);
        cost += (away ? Math.max(-3, away - distance) : 3) * 1.07;
      }
      if (cost >= best) continue;
      if (posts) {
        cost += postCost(posts,p.x,p.z,c,s);
        if (cost>=best) continue;
      }
      if(loads){
        cost += postCost(loads,p.x,p.z,c,s);
        if(cost>=best)continue;
      }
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
    for (let k = 0; k < xs.length; k += 2) { const d = hypot(xs[k], xs[k + 1]); if (d < 0.62 && d > 1e-3) { const q = (0.62 - d) * 0.5, nx = p.x - xs[k] / d * q, nz = p.z - xs[k + 1] / d * q; if (this.open(nx, nz, here, p.heading)) { p.x = nx; p.z = nz; } } }
    if (met) { const d = hypot(ex, ez), q = Math.min(0.25, (1.7 - d) * 0.5); if (q > 0 && d > 1e-3) { const nx = p.x - ex / d * q, nz = p.z - ez / d * q; if (this.open(nx, nz, here, p.heading)) { p.x = nx; p.z = nz; } } }
    p.way = way; p.want = speed; p.goal += turned(way, p.goal) * Math.min(1, dt * 0.35) + (this.rnd() - 0.5) * dt * 0.12;
  }
  private go(p: Person, dt: number) {
    const { net } = this, w = this.walkers[p.who]; p.since += dt; p.heading += turned(p.way, p.heading) * Math.min(1, dt * (p.still ? 1.5 : 4.5)); p.v += (p.want - p.v) * Math.min(1, dt * 5);
    // Where one foot passes the other the body is nearest to standing: there it stops, and from there it starts.
    const pass = Math.min(Math.abs(p.step - 0.25), Math.abs(p.step - 0.75)) < 0.04; if (p.still) { if (p.want > 0.3 && p.since > 0.25) { p.still = false; p.since = 0; p.step = p.step < 0.5 ? 0.25 : 0.75; } } else if (p.want < 0.2 && p.v < 0.35 && pass) { p.still = true; p.since = 0; p.v = 0; }
    const up = this.rain > p.hardy ? 1 : 0; p.cover += Math.max(-dt * 2, Math.min(dt * 2, up - p.cover));
    if (!p.still) {
      const startX=p.x, startZ=p.z;
      const nx = p.x + Math.cos(p.heading) * p.v * dt, nz = p.z + Math.sin(p.heading) * p.v * dt; const k = net.kind(nx, nz);
      let enter = !!k;
      if (k === CROSSING && !p.trip?.started) {
        if (p.trip) {
          enter = net.walks(p.trip.line.junction, p.trip.line.angle) === 2 && p.trip.delay <= 0;
          if (enter) p.trip.started = true;
        } else enter = this.open(nx, nz, net.kind(p.x, p.z), p.heading);
      }
      if (enter || !net.kind(p.x, p.z)) { p.x = nx; p.z = nz; }
      else if (!k && p.trip?.started && net.kind(p.x, p.z) === CROSSING) {
        // Crossing a raster corner at an angle may block the direct step.
        // Slide along the edge toward the middle of the chosen path.
        const line = p.trip.line;
        const side = line.dx * (p.z - line.z) - line.dz * (p.x - line.x);
        const slide = Math.sign(side) * Math.min(dt * 1.6, Math.abs(side));
        const x = p.x + line.dz * slide, z = p.z - line.dx * slide;
        if (net.kind(x, z)) { p.x = x; p.z = z; }
        else if (net.kind(nx, p.z)) p.x = nx;
        else if (net.kind(p.x, nz)) p.z = nz;
      }
      // Walk only as far as the body went. A blocked step follows an
      // admissible tangent until the next heading decision. Never take
      // the shortcut into a crossing, even if the other axis is clear.
      else if (!p.trip && !k && p.v>.1 && (net.kind(p.x,p.z)===SHARED || net.kind(p.x,p.z)===WALK)) {
        const turn=turned(p.way,p.heading)>=0?1:-1;
        for(const offset of [.56,-.56,1.08,-1.08,1.55,-1.55]) {
          const h=p.heading+offset*turn, dx=Math.cos(h), dz=Math.sin(h);
          const xx=p.x+dx*p.v*dt,zz=p.z+dz*p.v*dt,kind=net.kind(xx,zz);
          if (kind!==WALK && kind!==SHARED) continue;
          const ahead=net.kind(p.x+dx*.36,p.z+dz*.36);
          if (ahead!==WALK && ahead!==SHARED) continue;
          p.x=xx;p.z=zz;p.way=h;
          p.heading+=offset*turn*Math.min(1,dt*7);
          break;
        }
      }
      const achieved=hypot(p.x-startX,p.z-startZ);
      const stride=p.trip || p.want<=.2 ? Math.max(.3,p.v)*dt : achieved;
      p.step=(p.step+stride/(w.speed*p.size*w.seconds))%1;
    }
    const y = net.height(p.x, p.z) + (net.kind(p.x, p.z) === WALK ? 0.15 : 0); p.y += (y - p.y) * Math.min(1, dt * 9);
  }
}
