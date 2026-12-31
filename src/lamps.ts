// Lights that light: the street lamps nearest to the eye, and the headlights of the nearest cars. All others only glow.
import { hypot } from "./hypot.ts";
import * as THREE from "three/webgpu";
import type { StreetObjects } from "./stream.ts";
import type { Traffic } from "./traffic.ts";
import { world } from "./material.ts";

type Post = { at: THREE.Vector3; /** How dark it is when it goes on, 0 to 1: each has a sensor of its own. */ dusk: number; warm: boolean; power: number; reach: number; light: number };
/** Lamps go on and off by so much each second, from so little: slowly enough that light gathered over many frames stays good. */
const RATE = 5.5, FIRST = 2e-4;
export class Lamps {
  readonly group = new THREE.Group(); private posts: Post[] = []; private loaded = -1; private dark = false; private wait = 0;
  private readonly street: { light: THREE.SpotLight; post?: Post; on: number }[] = []; private readonly beams: { light: THREE.SpotLight; car: number; on: number }[] = [];
  constructor(street = 20, beams = 6) {
    const spot = (angle: number, reach: number, colour: number) => { const l = new THREE.SpotLight(colour, 0, reach, angle, 0.9, 2); l.castShadow = true; l.userData.radius = 0.2; l.userData.threeRTGradual = true; this.group.add(l, l.target); return l; };
    for (let i = 0; i < street; i++) this.street.push({ light: spot(1.25, 34, 0xffffff), on: 0 });
    for (let i = 0; i < beams; i++) this.beams.push({ light: spot(0.42, 32, 0xfff1dc), car: -1, on: 0 });
  }
  private find(city: StreetObjects) {
    this.loaded = city.loaded; const was = this.street.map(s => s.post), posts: Post[] = [];
    const add = (piece: string, up: number, out: number, warm: boolean, power: number, reach: number) => city.each(piece, (x, y, z, turn, sx) => { const at = new THREE.Vector3(x + Math.sin(turn) * out * sx, y + up * sx, z + Math.cos(turn) * out * sx); posts.push(was.find(p => p && p.at.distanceToSquared(at) < 0.01) ?? { at, dusk: 0.05 + 0.4 * Math.abs(Math.sin(at.x * 12.9898 + at.z * 78.233) * 43758.5453 % 1), warm, power, reach, light: -1 }); });
    add("road.light", 8.22, 2.12, false, 105, 36); add("road.lamp", 3.9, 0, true, 28, 22); add("lamp.pole", 0.08, 0.79, false, 30, 22); this.posts = posts;
    this.street.forEach(s => { if (s.post && !posts.includes(s.post)) { s.post.light = -1; s.post = undefined; } });
  }
  update(camera: THREE.Camera, dt: number, city: StreetObjects, traffic?: Traffic, height?: (x: number, z: number) => number) {
    const night = world.night.value, eye = camera.position; if (night < 0.02) { if (this.dark) return; } this.dark = night < 0.02;
    if (city.loaded !== this.loaded) this.find(city);
    if (--this.wait <= 0) {
      this.wait = 10; const near = this.posts.map(p => ({ p, d: p.at.distanceTo(eye) * (p.light >= 0 ? 0.85 : 1) })).filter(q => q.d < 150).sort((a, b) => a.d - b.d).slice(0, this.street.length).map(q => q.p), keep = new Set(near);
      // A lamp leaves its light only when that has faded out.
      for (const p of near) if (p.light < 0) { const i = this.street.findIndex(s => !s.post || (!keep.has(s.post) && s.on < 0.002)); if (i >= 0) { if (this.street[i].post) this.street[i].post!.light = -1; this.street[i].post = p; this.street[i].on = 0; p.light = i; const l = this.street[i].light; l.position.copy(p.at); l.target.position.copy(p.at).setY(p.at.y - 8); l.color.set(p.warm ? 0xffc48a : 0xe8efff); l.distance = p.reach; l.target.updateMatrixWorld(); l.updateMatrixWorld(); } }
      for (const s of this.street) s.light.userData.wanted = !!s.post && keep.has(s.post);
      if (traffic) {
        const cars = traffic.cars.map((c, i) => ({ c, i, d: hypot(c.fx - eye.x, c.fz - eye.z) })).filter(q => q.c.live && q.d < 70).sort((a, b) => a.d - b.d).slice(0, this.beams.length), ids = new Set(cars.map(q => q.i));
        for (const b of this.beams) if (b.car >= 0 && !ids.has(b.car)) b.car = -1; for (const q of cars) if (!this.beams.some(b => b.car === q.i)) { const b = this.beams.find(b => b.car < 0); if (b) { b.car = q.i; b.on = 0; } }
      }
    }
    for (const s of this.street) { s.on = s.light.userData.wanted && s.post && night > s.post.dusk ? Math.min(1, Math.max(s.on, FIRST) * Math.exp(dt * RATE)) : s.on * Math.exp(-dt * RATE); if (s.on < FIRST) s.on = 0; s.light.intensity = s.post ? s.post.power * s.on : 0; }
    for (const b of this.beams) {
      const c = b.car >= 0 ? traffic?.cars[b.car] : undefined; if (!c?.live) { b.light.intensity = 0; continue; }
      const L = hypot(c.fx - c.bx, c.fz - c.bz) || 1, dx = (c.fx - c.bx) / L, dz = (c.fz - c.bz) / L, y = Number.isFinite(c.fy) ? c.fy : height?.(c.fx, c.fz) ?? 0; b.on = night > 0.12 ? Math.min(1, Math.max(b.on, FIRST) * Math.exp(dt * RATE)) : b.on * Math.exp(-dt * RATE); if (b.on < FIRST) b.on = 0;
      b.light.position.set(c.fx + dx * 1.15, y + 0.72, c.fz + dz * 1.15); b.light.target.position.set(c.fx + dx * 14, y + 0.05, c.fz + dz * 14); b.light.target.updateMatrixWorld(); b.light.updateMatrixWorld(); b.light.intensity = 85 * b.on;
    }
  }
}
