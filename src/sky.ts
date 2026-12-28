// The sky, drawn on the GPU in each frame, so that the sun may race across it: light scattered once in clear air, clouds
// that drift, take the sun's colour and cover it, stars, and the glow of the city's lamps. It is the background, and as an
// equirectangular picture what lights the scene and what rays meet that leave the city.
import * as THREE from "three/webgpu";
import { Fn, abs, acos, asin, atan, cameraPosition, clamp, dot, exp, float, floor, fract, length, max, min, mix, normalize, positionWorldDirection, smoothstep, sqrt, step, texture, uniform, uv, vec2, vec3, vec4 } from "three/tsl";
import { AWAY, airlight, world } from "./material.ts";

type N = any;
const RAYLEIGH = [5.8e-6, 13.5e-6, 33.1e-6], HR = 8000, HM = 1200, R0 = 6360e3, R1 = 6420e3, G = 0.7, EXPOSURE = 20;
/** Dust in the air for `mist`, as scattered light per metre: that which hides the distance, but most of it lies low over the
 *  streets, and the sun and the sky meet a part of it. A clear day over a city has a mist of 2 to 3; very little is always there. */
const LOW = 0.2, dustOf = (mist: number) => Math.max(21e-6, mist / 9000 * LOW);
/** What dust scatters more than once comes from all sides. */
const AGAIN = 0.028;
/** Most light that dust meets goes on almost as before, and is not lost to what is seen: the sun loses all of it, the sky a part. */
const LOST = 1.1, HAZED = 0.7;
const far = (y0: number, dy: number, r: number) => { const b = y0 * dy, c = y0 * y0 - r * r, d = b * b - c; return d < 0 ? -1 : -b + Math.sqrt(d); };
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Ozone takes green and red from light that comes far through the air: without it a low sun's sky is green. */
const OZONE = [0.65e-6, 1.881e-6, 0.085e-6], layer = (h: number) => Math.max(0, 1 - Math.abs(h - 25000) / 15000);
/** How much air, dust and ozone lies on the way out of the air: by height, and by angle from the horizon there to straight up. */
const HIGH = 32, STEEP = 64, columns = new Float32Array(HIGH * STEEP * 3), dip = (r: number) => -Math.sqrt(Math.max(0, 1 - (R0 / r) ** 2));
for (let j = 0; j < STEEP; j++) for (let i = 0; i < HIGH; i++) {
  const r = R0 + 5 + (i / (HIGH - 1)) ** 2 * 59000, low = dip(r), y = low + (j / (STEEP - 1)) ** 2 * (1 - low), L = far(r, y, R1), n = 48; let prev = 0;
  for (let k = 0; k < n; k++) { const next = L * ((k + 1) / n) ** 1.5, t = (prev + next) / 2, dt = next - prev, h = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * t * y) - R0), o = (j * HIGH + i) * 3; prev = next; columns[o] += Math.exp(-h / HR) * dt; columns[o + 1] += Math.exp(-h / HM) * dt; columns[o + 2] += layer(h) * dt; }
}
function column(h: number, y: number, out: number[]) {
  const low = dip(R0 + h), u = Math.min(HIGH - 1.001, Math.sqrt(Math.max(0, h - 5) / 59000) * (HIGH - 1)), v = Math.min(STEEP - 1.001, Math.sqrt(Math.max(0, (y - low) / (1 - low))) * (STEEP - 1)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, o = (j * HIGH + i) * 3, q = o + HIGH * 3;
  for (let c = 0; c < 3; c++) out[c] = (columns[o + c] * (1 - f) + columns[o + 3 + c] * f) * (1 - g) + (columns[q + c] * (1 - f) + columns[q + 3 + c] * f) * g;
}

/** What is left of sunlight that reaches the ground, as linear rgb. */
export function sunlight(sun: THREE.Vector3, mist = 0): THREE.Color {
  const l = [0, 0, 0], dust = dustOf(mist); column(30, sun.y, l); const c = RAYLEIGH.map((b, k) => Math.exp(-(b * l[0] + dust * LOST * l[1] + OZONE[k] * l[2])) * Math.min(1, Math.max(0, (sun.y + 0.02) * 20)));
  return new THREE.Color(c[0], c[1], c[2]);
}

/** Height over the horizon, in radians, at which the air there is taken. */
const HAZE = 0.026;
/** Directions in the table of the air: angle from the sun's over the ground, and height, denser at the horizon. */
const AZ = 32, EL = 32, SIZE = 256;
const values = (() => { let s = 90210; const d = new Uint8Array(SIZE * SIZE); for (let i = 0; i < d.length; i++) { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d); s = Math.imul(s ^ s >>> 12, 0x297a2d39) + i | 0; d[i] = (s ^ s >>> 15) & 255; } return d; })();
const OCTAVES = 6, TURN = [1.62, 1.18];
/** The same clouds as the shader's, for the light of the sun behind them. */
function fbm(x: number, y: number, n = OCTAVES) {
  let s = 0, a = 0.5, t = 0; const at = (i: number, j: number) => values[(j & SIZE - 1) * SIZE + (i & SIZE - 1)] / 255;
  for (let k = 0; k < n; k++) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); s += a * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v); t += a; [x, y] = [x * TURN[0] - y * TURN[1] + 3.1, x * TURN[1] + y * TURN[0] + 1.7]; a *= 0.5; } return s / t;
}
const threshold = (cover: number) => 0.74 - cover * 0.5;

export type SkyState = { /** 0 clear to 1 overcast. */ cover: number; /** Rain clouds let less light through. */ rain: number; /** Haze, see `Weather`. */ mist: number; night: number };
export class Sky {
  /** What lights the scene. */
  readonly environment: THREE.Texture; private readonly target: THREE.RenderTarget; private readonly quad: THREE.QuadMesh;
  /** Light that level ground gets from the upper half; the air just over the horizon; how much of the sun comes through. */
  readonly irradiance = new THREE.Color(); readonly horizon = world.haze.map(() => new THREE.Vector3()); shines = 1; private begun = false; readonly direct = new THREE.Color();
  private readonly table: THREE.DataTexture; private readonly data = new Float32Array(AZ * EL * 2 * 4); private readonly made = new THREE.Vector3(9, 9, 9);
  private readonly sun = uniform(new THREE.Vector3(0, 1, 0)); private readonly lit = uniform(new THREE.Color()); private readonly high = uniform(new THREE.Color()); private readonly cover = uniform(0.4); private readonly gloom = uniform(0); private readonly night = uniform(0); private readonly drift = uniform(new THREE.Vector2(4, 0)); private readonly glow = uniform(new THREE.Color()); private readonly disc = uniform(0); private readonly dust = uniform(21e-6); private mist = -1; /** What light scattered again and again does to it: how much of its colour goes, and how much light comes with it. */ private readonly pale = uniform(0.32); private readonly more = uniform(1.15);

  /** 1 where houses stand round the eye and hide the sky low over the ground, for light that no rays find out about. 0: the sky as it is. */
  readonly skyline = uniform(0);
  constructor(scene: THREE.Scene, width = 512) {
    this.table = new THREE.DataTexture(this.data, AZ, EL * 2, THREE.RGBAFormat, THREE.FloatType); this.table.minFilter = this.table.magFilter = THREE.NearestFilter;
    const noise = new THREE.DataTexture(values, SIZE, SIZE, THREE.RedFormat); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.minFilter = noise.magFilter = THREE.LinearFilter; noise.needsUpdate = true;
    const { sun, lit, high, cover, gloom, night, drift, glow } = this as N, table: N = texture(this.table), value = (p: N): N => { const i = floor(p), f = fract(p); return (texture(noise, i.add(f.mul(f).mul(f.mul(-2).add(3))).add(0.5).div(SIZE)) as N).level(0).r; };
    const cloud = (p0: N, n: number): N => { let s: N = float(0), a = 0.5, t = 0, p = p0; for (let k = 0; k < n; k++) { s = s.add(value(p).mul(a)); t += a; p = vec2(p.x.mul(TURN[0]).sub(p.y.mul(TURN[1])).add(3.1), p.x.mul(TURN[1]).add(p.y.mul(TURN[0])).add(1.7)); a *= 0.5; } return s.div(t); };
    // Between four places of the table: 32-bit floats are not filtered on every device.
    const air = (u: N, v: N, below: number): N => { const x: N = clamp(u, 0, 1).mul(AZ - 1).toVar(), y: N = clamp(v, 0, 1).mul(EL - 1).toVar(), i: N = floor(x), j: N = floor(y), f: N = x.sub(i), g: N = y.sub(j), at = (a: number, b: number): N => table.sample(vec2(min(i.add(a), AZ - 1).add(0.5).div(AZ), min(j.add(b), EL - 1).add(0.5 + below * EL).div(EL * 2))).level(0).rgb; return mix(mix(at(0, 0), at(1, 0), f), mix(at(0, 1), at(1, 1), f), g); };
    /** `fine`: seen by the eye, not by light. */
    const radiance = (d0: N, fine: boolean): N => Fn(() => {
      const d: N = normalize(d0).toVar(), y: N = d.y, mu: N = dot(d, sun).toVar(), flat: N = normalize(d.xz.add(vec2(1e-5, 0))), toward: N = normalize(sun.xz.add(vec2(1e-5, 0))), u: N = acos(clamp(dot(flat, toward), -1, 1)).div(Math.PI), 
        // The last degree over the horizon is the haze of `horizon`, which the land goes over into: no dark seam between them.
        v: N = sqrt(asin(clamp(y, HAZE, 1)).div(Math.PI / 2));
      const ray: N = air(u, v, 0).toVar(), mie: N = air(u, v, 1).toVar(), pr: N = mu.mul(mu).add(1).mul(3 / (16 * Math.PI)), pm: N = mu.mul(mu).add(1).mul(3 / (8 * Math.PI) * (1 - G * G) / (2 + G * G)).div(float(1 + G * G).sub(mu.mul(2 * G)).pow(1.5)).add(AGAIN);
      const seen: N = ray.mul(vec3(...RAYLEIGH as [number, number, number])).mul(pr.add(0.022)).add(mie.mul((this as N).dust).mul(pm)).mul(EXPOSURE).toVar();
      if (fine) {
        const c: N = vec2(atan(d.z, d.x).mul(62), asin(clamp(y, -1, 1)).mul(70)), cell: N = floor(c), h: N = fract((cell.x.mul(12.9898).add(cell.y.mul(78.233)) as N).sin().mul(43758.5453)), at: N = vec2(fract(h.mul(97.1)), fract(h.mul(57.3))).mul(0.7).add(0.15), star: N = smoothstep(0.075, 0.0, length(fract(c).sub(at))).mul(step(0.93, h)).mul(fract(h.mul(311)).pow(2)).mul(smoothstep(0.1, 0.5, y));
        seen.addAssign(vec3(0.8, 0.88, 1).mul(star).mul(night.pow(4)).mul(0.5));
        const edge: N = smoothstep(Math.cos(0.0062), Math.cos(0.0045), mu); seen.addAssign(lit.mul(edge).mul((this as N).disc));
      }
      // Clouds on a plane overhead, bent down at the horizon. What lies between them and the sun takes its light.
      const s: N = float(2.1).div(max(y, 0).add(0.09)), p: N = d.xz.mul(s).add(drift).mul(0.9).toVar(), way: N = sun.xz.mul(0.9).toVar(), edge: N = cover.mul(-0.5).add(0.74).toVar(), shape: N = cloud(p, fine ? OCTAVES : 4).toVar(), thick: N = max(shape.sub(edge), 0).mul(5.5).toVar();
      const before: N = max(cloud(p.add(way.mul(0.1)), 4).sub(edge), 0).add(max(cloud(p.add(way.mul(0.28)), 3).sub(edge), 0)).mul(3.4), shade: N = exp(before.negate()).toVar(), rim: N = max(mu, 0).pow(14).mul(0.9).mul(exp(thick.mul(-1.4)));
      const under: N = mix(float(1), float(0.42), gloom), body: N = high.mul(shade.mul(0.85).add(0.16).add(rim)).add(seen.mul(0.45)).mul(under).mul(exp(thick.mul(-0.32)).mul(0.55).add(0.45)).toVar();
      const share: N = exp(thick.mul(-2.4)).oneMinus().mul(smoothstep(0.012, 0.13, y)).toVar(); seen.assign(mix(seen, body, share));
      // By night the lamps of the streets light them from below.
      seen.addAssign(glow.mul(share.mul(0.75)));
      // Light scattered more than once is paler than what is computed here, and there is more of it. Under cloud there is little colour left.
      const grey: N = dot(seen, vec3(0.3, 0.59, 0.11)); seen.assign(mix(seen, vec3(grey), cover.mul(cover).mul(0.35).add((this as N).pale)).mul((this as N).more));
      seen.addAssign(glow.mul(exp(abs(y).mul(-7)).add(0.06)).add(vec3(0.0016, 0.0026, 0.0052).mul(night)));
      // Under the horizon lies haze, and further down nothing but the ground: whoever looks through a joint between two stones sees no sky.
      const deep: N = smoothstep(0.085, 0.165, y.negate()); return min(seen.mul(mix(float(1), y.mul(1.6).add(1).mul(deep.mul(-0.97).add(1)), step(y, 0))), 60);
    })();
    this.target = new THREE.RenderTarget(width, width / 2, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false }); const t = this.environment = this.target.texture; t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
    const m = new THREE.NodeMaterial(), a: N = (uv() as N).x.sub(0.5).mul(2 * Math.PI), e: N = (uv() as N).y.sub(0.5).mul(Math.PI); /* Walls in the shade and in the sun, taken together, are a quarter as bright as the sky behind them. */ const over: N = smoothstep(0.15, 0.7, e.sin()), houses: N = mix(float(1), over.mul(0.79).add(0.21), step(0, e).mul(this.skyline as N)); m.fragmentNode = vec4(radiance(vec3(e.cos().mul(a.cos()), e.sin(), e.cos().mul(a.sin())), false).mul(houses), 1); this.quad = new THREE.QuadMesh(m);
    // From high over the city the lines between far roofs and streets are not all closed: there one sees streets, not a hole.
    const down: N = normalize(positionWorldDirection as N).toVar(), up: N = cameraPosition.y.sub(25), street: N = vec3(0.12, 0.12, 0.115).div(Math.PI).mul((world.sunlight as N).mul(max((world.toSun as N).y, 0)).add(world.skylight)), way: N = up.div(max(down.y.negate(), 1e-3)), floorOf: N = mix(airlight(down), street, exp(way.mul(world.thick).negate()));
    scene.environment = t; (scene as N).backgroundNode = vec4((mix as N)(radiance(positionWorldDirection, true), floorOf, smoothstep(0.03, 0.09, down.y.negate()).mul(smoothstep(90, 220, up))), 1);
  }

  /** The air for a place of the sun: light scattered on the way to the eye, by molecules and by dust. */
  private scatter(sun: THREE.Vector3, dust: number) {
    const h = Math.hypot(sun.x, sun.z), sx = h, sy = sun.y;
    for (let j = 0; j < EL; j++) for (let i = 0; i < AZ; i++) {
      const el = (j / (EL - 1)) ** 2 * Math.PI / 2, az = i / (AZ - 1) * Math.PI, dy = Math.sin(el), dx = Math.cos(el) * Math.cos(az), dz = Math.cos(el) * Math.sin(az), y0 = R0 + 30, L = far(y0, dy, R1), n = 16, l = [0, 0, 0]; let or = 0, om = 0, oz = 0, prev = 0; const sr = [0, 0, 0], sm = [0, 0, 0];
      for (let k = 0; k < n; k++) {
        const next = L * ((k + 1) / n) ** 2, t = (prev + next) / 2, dt = next - prev; prev = next; const px = dx * t, py = y0 + dy * t, pz = dz * t, r = Math.hypot(px, py, pz), a = r - R0, hr = Math.exp(-a / HR) * dt, hm = Math.exp(-a / HM) * dt; or += hr; om += hm; oz += layer(a) * dt;
        const up = (px * sx + py * sy) / r; if (up < 0 && r * r * (1 - up * up) < R0 * R0) continue; column(a, up, l);
        for (let c = 0; c < 3; c++) { const v = Math.exp(-(RAYLEIGH[c] * (or + l[0]) + dust * HAZED * (om + l[1]) + OZONE[c] * (oz + l[2]))); sr[c] += v * hr; sm[c] += v * hm; }
      }
      const o = (j * AZ + i) * 4, q = o + AZ * EL * 4; for (let c = 0; c < 3; c++) { this.data[o + c] = sr[c]; this.data[q + c] = sm[c]; }
    }
    this.table.needsUpdate = true;
  }
  /** Clear air in a direction, from the table. */
  private clear(el: number, az: number, mu: number, out: number[]) {
    const x = Math.abs(az) / Math.PI * (AZ - 1), y = Math.sqrt(el / (Math.PI / 2)) * (EL - 1), i = Math.min(AZ - 2, Math.floor(x)), j = Math.min(EL - 2, Math.floor(y)), f = x - i, g = y - j, d = this.data, pr = 3 / (16 * Math.PI) * (1 + mu * mu) + 0.022, pm = 3 / (8 * Math.PI) * (1 - G * G) * (1 + mu * mu) / ((2 + G * G) * (1 + G * G - 2 * G * mu) ** 1.5) + AGAIN;
    const at = (o: number, c: number) => (d[(o + j * AZ + i) * 4 + c] * (1 - f) + d[(o + j * AZ + i + 1) * 4 + c] * f) * (1 - g) + (d[(o + (j + 1) * AZ + i) * 4 + c] * (1 - f) + d[(o + (j + 1) * AZ + i + 1) * 4 + c] * f) * g; for (let c = 0; c < 3; c++) out[c] = EXPOSURE * (at(0, c) * RAYLEIGH[c] * pr + at(AZ * EL, c) * this.dust.value * pm);
  }
  /** The weather is another at once, as in the next of several pictures. */
  jump() { this.begun = false; }
  /** Draws it. `to`: to the sun. `drift`: how far the clouds have gone. */
  update(renderer: THREE.WebGPURenderer, to: THREE.Vector3, { cover, rain, mist, night }: SkyState, drift: THREE.Vector2, dt = Infinity) {
    // Light that is worked out in script follows the sun in every fourth frame: at the pace of a film that is a fortieth of a degree.
    const due = !this.begun || !Number.isFinite(dt) || !(this.frame++ & 3), fresh = due && (this.made.distanceToSquared(to) > 1e-8 || Math.abs(mist - this.mist) > 0.01 * (mist + 0.1)); if (fresh) { const thick = smooth(0.3, 3, mist); this.pale.value = 0.32 - 0.2 * thick; this.more.value = 1.15 + 0.2 * thick; this.dust.value = dustOf(mist); this.scatter(to, this.dust.value); this.made.copy(to); this.mist = mist; }
    const light = sunlight(to, mist), above = sunlight(new THREE.Vector3(to.x, Math.min(1, to.y + 0.05), to.z), mist), day = smooth(-0.1, 0.06, to.y), bright = 0.62; this.direct.copy(light); this.sun.value.copy(to); this.lit.value.copy(light); this.high.value.copy(above).multiplyScalar(bright * day); this.cover.value = cover; this.gloom.value = rain; this.night.value = night; this.drift.value.copy(drift); this.glow.value.setRGB(0.0195 * night, 0.0178 * night, 0.0195 * night);
    // How much of the sun the clouds before it let through: soft, as they are far.
    const s = 2.1 / (Math.max(0, to.y) + 0.09), px = (to.x * s + drift.x) * 0.9, py = (to.z * s + drift.y) * 0.9; let dense = 0; for (const [a, b] of [[0, 0], [0.05, 0.02], [-0.03, 0.05], [-0.04, -0.04]]) dense += Math.max(0, fbm(px + a, py + b, 4) - threshold(cover)) * 5.5 / 4; const through = Math.exp(-dense * 2.6), low = smooth(0.03, 0.24, to.y); const mean = 1 - 0.62 * smooth(0.1, 0.8, cover), shines = (through * low + mean * (1 - low)) * 0.97 * (1 - smooth(0.8, 1, cover) * 0.96) + 0.03;
    // A cloud's edge is soft, and near the horizon there is always some cloud before the sun: its light swells and fades, but never flickers.
    this.shines += (shines - this.shines) * (Number.isFinite(dt) && this.begun ? 1 - Math.exp(-dt * 1.8) : 1); this.begun = true; this.disc.value = 900 * this.shines * smooth(-0.012, 0.002, to.y);
    if (due) this.gather(to, above, cover, rain, mist, bright * day);
    const was = renderer.getRenderTarget(); renderer.setRenderTarget(this.target); this.quad.render(renderer); renderer.setRenderTarget(was); void world;
  }
  private frame = 0;
  /** What comes from all of the sky, and from low over the ground in each direction. `high`: how bright the clouds are. */
  private gather(to: THREE.Vector3, above: THREE.Color, cover: number, rain: number, mist: number, high: number) {
    // The sum over the upper half, and the ring over the horizon.
    const sum = [0, 0, 0], ring = [0, 0, 0], c = [0, 0, 0], h = Math.hypot(to.x, to.z), E = 8, A = 12, share = Math.min(1, smooth(0.15, 1, cover) * 1.05), veil = this.pale.value + cover * cover * 0.35, more = this.more.value, dark = 1 - 0.58 * rain, own = [above.r, above.g, above.b].map(v => v * high);
    for (let j = 0; j < E; j++) for (let i = 0; i < A; i++) { const el = (j + 0.5) / E * Math.PI / 2, az = (i + 0.5) / A * Math.PI, mu = Math.cos(el) * Math.cos(az) * h + Math.sin(el) * to.y, w = Math.sin(el) * Math.cos(el) * (Math.PI / 2 / E) * (2 * Math.PI / A); this.clear(el, az, mu, c); for (let k = 0; k < 3; k++) { const cloud = (own[k] * 0.62 + c[k] * 0.45) * dark * 0.8; sum[k] += (c[k] * (1 - share) + cloud * share) * w; } }
    /* Low over the ground light goes from grain to grain, and loses its colour on the way. */ const lost = Math.max(veil, 0.3 + 0.25 * smooth(0.3, 3, mist)); this.horizon.forEach((out, i) => { const az = (i / (this.horizon.length - 1)) ** AWAY * Math.PI; this.clear(HAZE, az, Math.cos(az) * h, c); for (let k = 0; k < 3; k++) ring[k] = c[k] * (1 - share * 0.4) + (own[k] * 0.62 + c[k] * 0.45) * dark * 0.8 * share * 0.4; const grey = 0.3 * ring[0] + 0.59 * ring[1] + 0.11 * ring[2], g = this.glow.value; out.set(ring[0] * (1 - lost) + grey * lost, ring[1] * (1 - lost) + grey * lost, ring[2] * (1 - lost) + grey * lost).multiplyScalar(more); out.x += g.r; out.y += g.g; out.z += g.b; });
    const pale = (v: number[], out: THREE.Color, extra: number[]) => { const grey = 0.3 * v[0] + 0.59 * v[1] + 0.11 * v[2]; out.setRGB(...v.map((x, k) => (x * (1 - veil) + grey * veil) * more + extra[k]) as [number, number, number]); }; const g = this.glow.value; pale(sum, this.irradiance, [g.r, g.g, g.b].map(v => v * 1.1));
  }
}
