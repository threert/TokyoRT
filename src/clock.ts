// The time of day and the weather: where the sun stands over Tokyo, what comes from the sky, how wet the streets are, and
// what they do to the light.
import { hypot } from "./hypot.ts";
import * as THREE from "three/webgpu";
import { LANE, world } from "./material.ts";
import { Sky } from "./sky.ts";

/** Light on level ground at noon. */
const NOON = 7.3;
const LATITUDE = 35.69 * Math.PI / 180;
/** To the sun, for an hour of the day; `season` is the sun's declination in degrees (0 in March and September). */
export function sunAt(hour: number, season = -6): THREE.Vector3 {
  const d = season * Math.PI / 180, h = (hour - 11.7) * Math.PI / 12, up = Math.sin(LATITUDE) * Math.sin(d) + Math.cos(LATITUDE) * Math.cos(d) * Math.cos(h), west = Math.cos(d) * Math.sin(h), south = Math.sin(LATITUDE) * Math.cos(d) * Math.cos(h) - Math.cos(LATITUDE) * Math.sin(d);
  return new THREE.Vector3(-west, up, south).normalize();
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const near = (a: number, b: number, step: number) => a + Math.max(-step, Math.min(step, b - a));

export type Weather = { name: string; /** Clouds, 0 to 1. */ cover: number; /** 0 none to 1 a downpour. */ rain: number; /** Haze: two thirds of the light are lost in 9000 m divided by this. */ mist: number };
export const WEATHER: Weather[] = [{ name: "clear", cover: 0.28, rain: 0, mist: 0.8 }, { name: "cloudy", cover: 0.74, rain: 0, mist: 1.2 }, { name: "rain", cover: 1, rain: 0.85, mist: 4.2 }, { name: "clearing up", cover: 0.52, rain: 0, mist: 1.2 }];

export class Clock {
  hour: number; cover = 0.28; rain = 0; mist = 0.8; wet = 0; /** Where the weather is going. */ goal: Weather = WEATHER[0]; /** Hours that pass in each second by themselves. */ pace = 0;
  /** Exposure in the open, before the eye adapts. */ level = 1; readonly sun = new THREE.DirectionalLight(); readonly to = new THREE.Vector3(0, 1, 0);
  /** Light that level ground gets from the sun, and from the sky. */ direct = 0; ambient = 0; /** The two together, with their colour. */ readonly light = new THREE.Color(); readonly sky: Sky; /** Where the sun is held, for pictures. */ fixed?: THREE.Vector3;
  private readonly drift = new THREE.Vector2(4, 1); private last = NaN;
  constructor(scene: THREE.Scene, hour: number, weather: Partial<Weather> & { wet?: number } = {}) {
    this.hour = hour; Object.assign(this, { goal: { ...WEATHER[0], name: "", ...weather } }); this.cover = this.goal.cover; this.rain = this.goal.rain; this.mist = this.goal.mist; this.wet = weather.wet ?? (this.rain > 0.2 ? 1 : 0); this.sky = new Sky(scene); this.sun.castShadow = true;
  }
  /** 0 by day, 1 at night. */
  get night() { return 1 - smooth(-0.07, 0.09, this.to.y); }
  /** Goes over to another weather, in some seconds. */
  turn(w: Weather) { this.goal = w; }
  /** One frame. */
  update(renderer: THREE.WebGPURenderer, dt: number) {
    this.hour = (this.hour + this.pace * dt + 24) % 24; const hours = Number.isNaN(this.last) ? 0 : ((this.hour - this.last + 36) % 24) - 12; this.last = this.hour;
    // Clouds come before the rain and go after it; the streets are wet within half a minute and dry slowly.
    const { goal } = this, ready = goal.rain > 0 ? this.cover > 0.86 : true; this.cover = near(this.cover, goal.rain < this.rain - 0.05 ? Math.max(goal.cover, 0.9) : goal.cover, dt * 0.13); this.rain = near(this.rain, ready ? goal.rain : 0, dt * 0.22); this.mist = near(this.mist, goal.mist, dt * 0.6);
    this.wet = Math.min(1, Math.max(0, this.wet + dt * (this.rain > 0.02 ? 0.12 * Math.min(1, this.rain * 2) : -0.004 - 0.03 * Math.abs(hours) / Math.max(dt, 1e-3) * 0.2)));
    this.drift.x += dt * 0.006 + Math.abs(hours) * 0.55; this.drift.y += dt * 0.002 + Math.abs(hours) * 0.16;
    this.to.copy(this.fixed ?? sunAt(this.hour)); const night = this.night, { sky, sun, to } = this; sky.update(renderer, to, { cover: this.cover, rain: this.rain, mist: this.mist, night }, this.drift, dt);
    sun.color.copy(sky.direct); sun.intensity = to.y > -0.02 ? 14 * sky.shines : 0; sun.position.copy(to).multiplyScalar(500); sun.userData.angularDiameter = 0.53 + 2.5 * (1 - sky.shines);
    const lum = (c: THREE.Color) => 0.25 * c.r + 0.65 * c.g + 0.1 * c.b; this.ambient = lum(sky.irradiance); this.direct = lum(sky.direct) * sun.intensity * Math.max(0.12, to.y); this.light.copy(sky.direct).multiplyScalar(sun.intensity * Math.max(0.12, to.y)).add(sky.irradiance);
    // Over a city it is never dark: its lamps light the air, most of all near the horizon.
    const all = Math.max(0.02, this.direct + this.ambient + night * 0.95);
    // Eyes do not make up for all that is missing: an evening stays darker than noon. What the lamps light has a level of its own.
    this.level = 6.1 / all * (1 + (Math.min(1, all / NOON) ** 0.33 - 1) * (1 - night));
    world.night.value = Math.max(night, 0.55 * smooth(0.55, 0.95, this.rain) * smooth(0.5, 0.1, to.y)); world.wet.value = this.wet; world.rain.value = this.rain; world.time.value = (world.time.value + dt) % 3600; world.haze.forEach((h, k) => h.value.copy(sky.horizon[k])); world.toSun.value.copy(to); world.reach.value = LANE * Math.max(0, to.y) / Math.max(0.05, hypot(to.x, to.z)); world.sunlight.value.copy(sun.color).multiplyScalar(sun.intensity); world.skylight.value.copy(sky.irradiance); world.thick.value = this.mist / 9000;
  }
}
