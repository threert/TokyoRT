// Draws what moves: cars on wheels that turn, trains, and people with what they carry. Each kind of thing is a part of a
// batch of virtual meshes, near the eye and far; rays meet simple bodies of them.
import * as THREE from "three/webgpu";
import { attribute, float, mix, vec3 } from "three/tsl";
import { VirtualBatch, type VirtualStore, loadPack } from "@threert/three/virtual";
import { RIDES, cityMaterial, folkMaterial, world, type Layers } from "./material.ts";
import type { CityStream } from "./stream.ts";
import { Crowd } from "./crowd.ts";
import { Shades, Shape, Worn, plain } from "./fleet.ts";
import type { Net } from "./net.ts";
import { KINDS, Traffic } from "./traffic.ts";
import { Trains } from "./trains.ts";

type N = any;
type Wheels = { x: [number, number]; z: number; r: number; w: number };
type Folk = { name: string; speed: number; seconds: number; mean: [number, number]; holds: Record<string, number[][]> };
type Info = { cars: Record<string, Wheels>; sets: { name: string; count: number; seconds: number }[]; people: Folk[]; size: number; paint?: number };
const WAGONS = ["train.head", "train.middle", "train.power"], /** Metres round the eye in which rays meet people, cars, trains. */ SEEN = [55, 260, 700], IDLE = [0, 0, 0, 1];
const linear = (hex: number): [number, number, number] => hex < 0 ? [-1, -1, -1] : [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map(v => (v / 255) ** 2.2) as [number, number, number];
/** The poses of a gesture of one person. */
type Poses = { near: number; shapes: Shape[]; seconds: number; holds?: number[][] };
type Dress = { fleet: Record<string, Poses>; walks: Shades[]; stands: Shades };
/** Body, wheels and the lamp on the roof; its skin is a picture or it is not. */
type Suit = { body: Worn; wheels: Worn[] };
type Ride = { plain: Suit; skin: Suit; lamp: Worn; born: number; tint: readonly number[]; /** How the body leans on its springs: along, across. */ nod: number; lean: number; v: number };

export class Movers {
  readonly group = new THREE.Group(); readonly traffic: Traffic; readonly crowd: Crowd; readonly net: Net; readonly trains = undefined as unknown as Trains;
  private readonly metal: VirtualBatch; private readonly folk: VirtualBatch; private readonly shapes: Shape[] = [];
  private readonly kinds: { body: Shape; wheel: Shape; at: Wheels; shade: Shades }[] = []; private readonly rides: Ride[] = []; private readonly dresses: Dress[] = []; private readonly bodies: Worn[] = []; private readonly goods: Worn[] = []; private readonly tints: { of: number; rgb: readonly number[]; seed: number; /** What it did in the last frame, and how far it was in that. */ did: string; at: number }[] = [];
  private umbrella!: Shape; private lamp!: Shape; private phone!: Shape; private roofs!: Shades; private tyres!: Shades; private readonly wagons: { shape: Shape; shade: Shades }[] = []; private readonly coaches: Worn[] = []; private readonly livery: number[] = []; private readonly painted: number[] = [];
  private readonly m = new Float32Array(16); private readonly w = new Float32Array(16);
  /** Lit lenses of the traffic lights: where each stands and whom it is for. */
  private readonly lenses: THREE.InstancedMesh; private lights: { at: THREE.Vector3; right: THREE.Vector3; out: THREE.Vector3; junction: number; heading: number; foot: boolean; shown: number }[] = []; private loaded = -1;
  private constructor(net: Net, walkers: (Folk & { share: number })[], metal: THREE.Material, cloth: THREE.Material, cars: number, people: number, reach: number) {
    this.net = net; this.traffic = new Traffic(net, cars); this.crowd = new Crowd(net, walkers, people, reach); this.trains = new Trains(net); /* Rays meet a simpler body, which stands out over the real one by up to a hand's breadth: from there on they look. */ this.metal = new VirtualBatch(metal, { instanced: { piece: 4, lamps: 4 }, userData: { threeRTTraced: false, threeRTRayStart: 0.35 } }); this.folk = new VirtualBatch(cloth, { instanced: { piece: 4, lamps: 4 }, userData: { threeRTTraced: false } }); this.group.add(this.metal, this.folk);
    const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = (attribute("instanceColor", "vec3") as N).mul(world.lamps).mul(mix(float(6), float(9), world.night)); void vec3; this.lenses = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), m, 512); this.lenses.instanceMatrix.array.fill(0); this.lenses.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(512 * 3), 3); (this.lenses.geometry as any).setAttribute("instanceColor", this.lenses.instanceColor); this.lenses.frustumCulled = false; this.lenses.castShadow = false; this.lenses.userData.threeRTTraced = false; this.lenses.matrixAutoUpdate = false; this.group.add(this.lenses);
  }
  /** Finds the traffic lights that stand in the loaded cells. */
  private find(city: CityStream) {
    this.loaded = city.loaded; this.lights = [];
    for (const [piece, foot] of [["road.signal", false], ["road.pedsignal", true]] as const) city.each(piece, (x, y, z, turn, sx) => { if (this.lights.length >= 512) return; const out = new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn)), right = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)).multiplyScalar(sx); this.lights.push({ at: new THREE.Vector3(x, y, z), right, out, junction: this.net.junctionAt(x, z, 60), heading: Math.atan2(-out.z, -out.x), foot, shown: -1 }); });
    this.lenses.instanceMatrix.array.fill(0); this.lenses.instanceMatrix.needsUpdate = true;
  }
  private signals() {
    const a = this.lenses.instanceMatrix.array as Float32Array, c = this.lenses.instanceColor!.array as Float32Array; let any = false;
    this.lights.forEach((l, i) => {
      let s: number = l.junction < 0 ? 2 : l.foot ? this.net.walks(l.junction, l.heading) : this.net.state(l.junction, l.heading); if (l.foot && s === 1) s = Math.sin(this.net.time * 7) > 0 ? 2 : 3; if (s === l.shown) return; l.shown = s; any = true;
      // Green stands at the kerb, red over the middle of the road; for walkers red is on top.
      const r = l.foot ? 0.105 : 0.138, u = l.foot ? 0 : s === 2 ? 2.7 : s === 1 ? 3.1 : 3.5, v = l.foot ? s > 1 ? 2.76 : 3.04 : 5.72, w = l.foot ? 0.212 : 0.168, k = 1 / (l.right.length() || 1);
      a.set([l.right.x * k * r, 0, l.right.z * k * r, 0, 0, r, 0, 0, l.out.x, 0, l.out.z, 0, l.at.x + l.right.x * u + l.out.x * w, l.at.y + v, l.at.z + l.right.z * u + l.out.z * w, 1], i * 16); c.set(s === 3 ? [0, 0, 0] : s === 2 ? [0.03, 0.75, 0.42] : s === 1 ? [1, 0.42, 0.02] : [1, 0.035, 0.015], i * 3);
    });
    if (any) { this.lenses.instanceMatrix.needsUpdate = true; this.lenses.instanceColor!.needsUpdate = true; }
  }

  static async load(store: VirtualStore, base: string, net: Net, layers: Layers, signs: THREE.DataArrayTexture, traced: THREE.Material, { cars = 220, people = 1000, reach = 120 } = {}): Promise<Movers> {
    const [kit, pack] = await Promise.all([loadPack(`${base}/kit.json`), loadPack(`${base}/movers.json`)]), info = pack.index.user as Info, metal = cityMaterial(layers, { instanced: true, signs, lamps: true }), cloth = await folkMaterial(base, info.size, info.people, info.paint);
    metal.userData.threeRTRoom = cloth.userData.threeRTRoom = () => 512;
    // The pictures of some show each garment by itself: those come in many colours, and so they are most of the crowd.
    const me = new Movers(net, info.people.map(p => ({ ...p, dyed: /_[fm]$/.test(p.name), /* Walkers whose picture is cut into scraps come apart when they are simplified: they stay at home. */ share: /_[fm]$/.test(p.name) ? 1 : /fisher|teacher/.test(p.name) ? 0 : 0.25 })), metal, cloth, cars, people, reach), shape = async (p: typeof pack, name: string, near?: () => number) => { const s = await Shape.load(store, p, name, near); me.shapes.push(s); return s; }, shade = (g: THREE.BufferGeometry, n: number) => { const s = new Shades(g, traced, n); me.group.add(s.mesh); return s; };
    await Promise.all(KINDS.map(async (k, i) => { const [body, wheel, g] = await Promise.all([shape(pack, `body.${k.piece}`), shape(pack, `wheel.${k.piece}`), plain(pack, `body.${k.piece}`, 0.06, k.skin)]); me.kinds[i] = { body, wheel, at: info.cars[k.piece], shade: shade(g, 128) }; }));
    await Promise.all(WAGONS.map(async (k, i) => { const [s, g] = await Promise.all([shape(kit, k), plain(kit, k, 0.35)]); me.wagons[i] = { shape: s, shade: shade(g, 80) }; }));
    await Promise.all(info.people.map(async (p, i) => {
      const fleet: Dress["fleet"] = {}; await Promise.all(info.sets.map(async s => { const poses: Poses = fleet[s.name] = { near: Infinity, shapes: [], seconds: s.seconds || p.seconds, holds: p.holds[s.name] }; await Promise.all(Array.from({ length: s.count }, async (_, k) => { poses.shapes[k] = await shape(pack, `${p.name}.${s.name}.${k}`, () => poses.near); })); }));
      const [stand, ...walks] = await Promise.all([plain(pack, `${p.name}.stand.0`, 0.022, true), ...[0, 6, 12, 18].map(k => plain(pack, `${p.name}.walk.${k}`, 0.022, true))]); me.dresses[i] = { fleet, stands: shade(stand, 64), walks: walks.map(g => shade(g, 48)) };
    }));
    [me.umbrella, me.phone, me.lamp] = await Promise.all([shape(pack, "umbrella"), shape(pack, "phone"), shape(pack, "cab.lamp")]); me.roofs = shade(await plain(pack, "umbrella", 0.022), 128);
    const tyre = new THREE.CylinderGeometry(1, 1, 1, 12).rotateX(Math.PI / 2), n = tyre.getAttribute("position").count; tyre.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.02), 3)); tyre.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2)); me.tyres = shade(tyre, 512);
    const room = Math.max(...me.dresses.flatMap(d => Object.values(d.fleet).flatMap(p => p.shapes.map(s => s.clusters)))); for (let i = 0; i < people; i++) { me.bodies.push(new Worn(me.folk, room)); me.goods.push(new Worn(me.metal)); me.tints.push({ of: NaN, rgb: [1, 1, 1], seed: 0, did: "", at: 0 }); }
    const suit = (b: VirtualBatch): Suit => ({ body: new Worn(b), wheels: [0, 1, 2, 3].map(() => new Worn(b)) }); for (let i = 0; i < cars; i++) me.rides.push({ plain: suit(me.metal), skin: suit(me.folk), lamp: new Worn(me.metal), born: -1, tint: [1, 1, 1], nod: 0, lean: 0, v: 0 }); for (const _ of me.trains.wagons) me.coaches.push(new Worn(me.metal));
    me.metal.warm(me.shapes.filter(s => !/\.(walk|stand|phone|umbrella|shelter)\./.test(s.record.name)).map(s => s.clusters)); me.folk.warm([room, ...me.kinds.filter((_, i) => KINDS[i].skin).flatMap(k => [k.body.clusters, k.wheel.clusters])]); return me;
  }

  /** Moves everything on by `dt` seconds round the eye. Before `store.update`. `rain`: 0 none, 1 a shower. `about`: people walk round there. */
  update(eye: THREE.Vector3, dt: number, city?: CityStream, rain = 0, about = eye) {
    if (city && city.loaded !== this.loaded) this.find(city); this.signals();
    const { net, traffic, crowd } = this, d = Math.min(0.1, dt); crowd.rain = rain; crowd.eye[0] = eye.x; crowd.eye[1] = eye.z; crowd.eye[2] = eye.y; world.blink.value = net.time * 1.45 % 1 < 0.52 ? 1 : 0;
    traffic.update(eye.x, eye.z, d, crowd.near, i => [crowd.people[i].x, crowd.people[i].z]); crowd.update(about.x, about.z, d, traffic); net.time += d; this.trains.update(d, eye.x, eye.z);
    for (const s of this.shapes) s.near = Infinity; for (const k of this.kinds) k.shade.begin(); for (const w of this.wagons) w.shade.begin(); for (const e of this.dresses) { e.stands.begin(); for (const w of e.walks) w.begin(); for (const p of Object.values(e.fleet)) p.near = Infinity; } this.roofs.begin(); this.tyres.begin();
    this.drive(eye, d); this.roll(eye); this.stroll(eye);
    for (const k of this.kinds) k.shade.end(); for (const w of this.wagons) w.shade.end(); for (const e of this.dresses) { e.stands.end(); for (const w of e.walks) w.end(); } this.roofs.end(); this.tyres.end(); this.metal.update(); this.folk.update();
  }
  private drive(eye: THREE.Vector3, dt: number) {
    const { net, m, w } = this;
    const under: [number, number[]][] = [];
    this.traffic.cars.forEach((c, i) => {
      const r = this.rides[i], strip = (s: Suit) => { s.body.hide(); for (const q of s.wheels) q.hide(); }; if (!c.live) { if (r.born >= 0) { r.born = -1; strip(r.plain); strip(r.skin); r.lamp.hide(); } return; }
      const kind = KINDS[c.kind], k = this.kinds[c.kind], fresh = r.born !== c.born, on = kind.skin ? r.skin : r.plain; if (fresh) { strip(kind.skin ? r.plain : r.skin); r.lamp.hide(); r.born = c.born; r.tint = linear(c.tint); r.nod = r.lean = 0; r.v = c.v; }
      const yf = Number.isNaN(c.fy) ? net.height(c.fx, c.fz) : c.fy, yb = Number.isNaN(c.by) ? net.height(c.bx, c.bz) : c.by, L = Math.hypot(c.fx - c.bx, yf - yb, c.fz - c.bz) || 1, X = [(c.fx - c.bx) / L, (yf - yb) / L, (c.fz - c.bz) / L], h = Math.hypot(X[0], X[2]) || 1, Z = [-X[2] / h, 0, X[0] / h], Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]], x = (c.fx + c.bx) / 2, y = (yf + yb) / 2, z = (c.fz + c.bz) / 2, D = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
      // On its springs: the nose goes down when it brakes, the body out of the bend.
      const pull = dt > 0 ? Math.max(-6, Math.min(4, (c.v - r.v) / dt)) : 0, soft = Math.min(1, dt * 5), tall = kind.length > 6 ? 1.6 : 1; r.v = c.v; r.nod += (pull * 0.0052 * tall - r.nod) * soft; r.lean += (Math.max(-1, Math.min(1, c.v * c.v * c.bend / 5)) * 0.042 * tall - r.lean) * soft;
      const a = r.nod, b = -r.lean, up = 0.45 * tall; m.set([X[0] + Y[0] * a, X[1] + Y[1] * a, X[2] + Y[2] * a, 0, Y[0] - X[0] * a + Z[0] * b, Y[1] - X[1] * a + Z[1] * b, Y[2] - X[2] * a + Z[2] * b, 0, Z[0] - Y[0] * b, Z[1] - Y[1] * b, Z[2] - Y[2] * b, 0, 0, 0, 0, 1]); for (let q = 0; q < 3; q++) m[12 + q] = [x, y, z][q] + (Y[q] - m[4 + q]) * up;
      if (on.body.wear(k.body, m, D, fresh) || fresh) on.body.value("piece", [...r.tint, i * 0.137 % 1 + (kind.cab ? 1 : 0)]); const lit = c.a < -0.7 || c.v < 0.2 ? 1 : 0; on.body.value("lamps", [lit, Math.sign(c.turns), c.kind, k.at.z + k.at.w / 2 + 0.02]); if (D < SEEN[1]) k.shade.add(m, r.tint); if (D < 90) under.push([D, [x, z, X[0] / h, X[2] / h, kind.length / 2, k.at.z + 0.12, y, 1]]);
      if (kind.cab) { if (D > 260) r.lamp.hide(); else { const [h, f] = kind.cab; w.set(m); for (let q = 0; q < 3; q++) w[12 + q] += m[q] * f + m[4 + q] * h; if (r.lamp.wear(this.lamp, w, D, fresh) || fresh) { r.lamp.value("piece", IDLE); r.lamp.value("lamps", IDLE); } } }
      if (D > 420) { for (const q of on.wheels) q.hide(); return; }
      for (let q = 0; q < 4; q++) {
        const front = q < 2, side = q % 2 ? 1 : -1, base = k.at.x[0] - k.at.x[1], steer = front ? Math.atan2(base * c.bend, 1 - side * k.at.z * c.bend) : 0, turn = c.gone * (1 - side * k.at.z * c.bend) / k.at.r, cs = Math.cos(steer), sn = Math.sin(steer), px = k.at.x[front ? 0 : 1], pz = side * k.at.z;
        // The wheel's own axes: along, and out to its side; both turned about the axle by how far it has rolled. The left ones are turned round.
        const f = [X[0] * cs + Z[0] * sn, X[1] * cs + Z[1] * sn, X[2] * cs + Z[2] * sn], o = [Z[0] * cs - X[0] * sn, Z[1] * cs - X[1] * sn, Z[2] * cs - X[2] * sn], ct = Math.cos(turn), st = Math.sin(turn) * side; for (let e = 0; e < 3; e++) { w[e] = f[e] * side * ct - Y[e] * st; w[4 + e] = f[e] * side * st + Y[e] * ct; w[8 + e] = o[e] * side; w[12 + e] = [x, y, z][e] + X[e] * px + Z[e] * pz + Y[e] * k.at.r; } w[3] = w[7] = w[11] = 0; w[15] = 1;
        if (on.wheels[q].wear(k.wheel, w, D, fresh) || fresh) { on.wheels[q].value("piece", kind.skin ? [0.75, 0.75, 0.77, 0] : [0.6, 0.6, 0.62, q * 0.21]); on.wheels[q].value("lamps", IDLE); }
        if (D < 60) { for (let e = 0; e < 3; e++) { w[e] *= k.at.r; w[4 + e] *= k.at.r; w[8 + e] *= k.at.w; } this.tyres.add(w); }
      }
    });
    under.sort((p, q) => p[0] - q[0]); const n = Math.min(RIDES, under.length), list = world.rides.array as THREE.Vector4[]; for (let i = 0; i < n; i++) { const [, v] = under[i]; list[i * 2].set(v[0], v[1], v[2], v[3]); list[i * 2 + 1].set(v[4], v[5], v[6], v[7]); } world.riding.value = n;
  }
  private roll(eye: THREE.Vector3) {
    const { m } = this; this.trains.wagons.forEach((w, i) => {
      const D = Math.hypot(w.x - eye.x, w.y - eye.y, w.z - eye.z), c = this.coaches[i]; if (!w.live || D > 2400) { c.hide(); return; } const h = Math.hypot(w.dx, w.dz) || 1, zx = -w.dz / h, zz = w.dx / h, k = this.wagons[w.kind], t = linear(w.tint);
      m.set([w.dx, w.dy, w.dz, 0, -w.dy * zz, w.dx * zz - w.dz * zx, w.dy * zx, 0, zx, 0, zz, 0, w.x, w.y, w.z, 1]); if (c.wear(k.shape, m, D) || this.painted[i] !== w.tint) { this.painted[i] = w.tint; c.value("piece", [...t, i * 0.137 % 1]); c.value("lamps", [0, 0, -1, 2]); } if (D < SEEN[2]) k.shade.add(m, t);
    });
  }
  private stroll(eye: THREE.Vector3) {
    const { m } = this, time = this.net.time; this.crowd.people.forEach((p, i) => {
      const own = this.bodies[i], good = this.goods[i], tint = this.tints[i]; if (!p.live) { if (!Number.isNaN(tint.of)) { tint.of = NaN; own.hide(); good.hide(); } return; }
      const e = this.dresses[p.who], D = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z), up = p.cover > 0.04, name = p.still ? up ? "shelter" : p.phone ? "phone" : "stand" : up ? "umbrella" : "walk", poses = e.fleet[name], n = poses.shapes.length, phase = (p.still ? (time / poses.seconds + p.seed) % 1 : p.step) * n, k = (Math.floor(phase) + 1) % n, left = Math.floor(phase) + 1 - phase, c = Math.cos(p.heading) * p.size, s = Math.sin(p.heading) * p.size;
      m.set([s, 0, -c, 0, 0, p.size, 0, 0, c, 0, s, 0, p.x, p.y, p.z, 1]); const fresh = tint.of !== p.tint || tint.seed !== p.hardy; if (own.wear(poses.shapes[k], m, D) || fresh) { tint.of = p.tint; tint.seed = p.hardy; tint.rgb = linear(p.tint); own.value("piece", [...tint.rgb, p.seed]); }
      // Between the pose before and this one, as far as the time says; and so much of the way it has come since the last frame.
      const went = fresh || tint.did !== name ? 0 : (phase - tint.at + n) % n; tint.did = name; tint.at = phase; own.value("lamps", [left, left + Math.min(went, 3), 0, 0]);
      // All poses of a gesture come together, and those of the one that may follow.
      poses.near = Math.min(poses.near, D); const next = e.fleet[p.still ? up ? "umbrella" : "walk" : up ? "shelter" : p.phone ? "phone" : "stand"]; next.near = Math.min(next.near, D * 1.5);
      if (D < SEEN[0]) (p.still ? e.stands : e.walks[Math.floor(k / 6) % 4]).add(m, p.tint < 0 ? undefined : [0.7 + tint.rgb[0] * 0.6, 0.7 + tint.rgb[1] * 0.6, 0.7 + tint.rgb[2] * 0.6]);
      const to = poses.holds?.[k], hold = to?.map((v, a) => v + (poses.holds![(k + n - 1) % n][a] - v) * left); if (!hold) { good.hide(); return; } const phone = name === "phone"; if (D > (phone ? 25 : 300)) { good.hide(); return; }
      // From the body's axes to the world's: its left is (s, -c), its front (c, s).
      const at = (x: number, y: number, z: number): number[] => [x * s + z * c, y * p.size, -x * c + z * s], o = at(hold[0], hold[1], hold[2]), u = at(hold[3], hold[4], hold[5]), l = Math.hypot(...u), U = u.map(v => v / l); let Z = phone ? [-c, 0, -s] : [c, 0, s]; const q = Z[0] * U[0] + Z[1] * U[1] + Z[2] * U[2]; Z = Z.map((v, a) => v - U[a] * q); const zl = Math.hypot(...Z) || 1; Z = Z.map(v => v / zl);
      const R = [U[1] * Z[2] - U[2] * Z[1], U[2] * Z[0] - U[0] * Z[2], U[0] * Z[1] - U[1] * Z[0]], wide = phone ? 1 : 0.12 + 0.88 * p.cover ** 2 * (3 - 2 * p.cover), w = this.w;
      if (phone) for (let a = 0; a < 3; a++) { w[a] = R[a]; w[4 + a] = -Z[a]; w[8 + a] = U[a]; } else for (let a = 0; a < 3; a++) { w[a] = R[a] * wide; w[4 + a] = U[a]; w[8 + a] = Z[a] * wide; }
      w[3] = w[7] = w[11] = 0; w[12] = p.x + o[0]; w[13] = p.y + o[1]; w[14] = p.z + o[2]; w[15] = 1; if (good.wear(phone ? this.phone : this.umbrella, w, D) || fresh) { good.value("piece", [...linear(phone ? 0x202226 : p.canopy), p.seed]); good.value("lamps", IDLE); } if (!phone && D < SEEN[0]) this.roofs.add(w, linear(p.canopy));
    });
  }
}
