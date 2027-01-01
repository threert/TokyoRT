// Draws what moves: cars on wheels that turn, trains, and people with what they carry. Each kind of thing is a part of a
// batch of virtual meshes, near the eye and far; rays meet simple bodies of them.
import { hypot } from "./hypot.ts";
import * as THREE from "three/webgpu";
import { attribute, float, mix, vec3 } from "three/tsl";
import { VirtualBatch, type VirtualStore, type loadPack } from "@threert/three/virtual";
import { RIDES, cityMaterial, folkMaterial, world, type Layers } from "./material.ts";
import { RayGroup } from "@threert/three/streaming";
import { RAYS } from "./shade.ts";
import type { Shelf } from "./packed.ts";
import type { StreetObjects } from "./stream.ts";
import { Crowd } from "./crowd.ts";
import { Shades, Shape, Worn, plain } from "./fleet.ts";
import type { Net } from "./net.ts";
import { KINDS, Traffic } from "./traffic.ts";
import { streetFleet } from "./street-budget.ts";
import { Trains } from "./trains.ts";

type N = any;
type Wheels = { x: [number, number]; z: number; r: number; w: number };
type Folk = { name: string; speed: number; seconds: number; mean: [number, number]; holds: Record<string, number[][]> };
type Info = { cars: Record<string, Wheels>; sets: { name: string; count: number; seconds: number }[]; people: Folk[]; size: number; paint?: number };
const WAGONS = ["train.head", "train.middle", "train.power"], /** Metres round the eye in which rays meet people, cars, trains. */ SEEN = [55, 260, 700], IDLE = [0, 0, 0, 1], /** For what is written at once. */ four = new Float32Array(4),
  /** The axes of the car at hand, and its middle. */ X = new Float64Array(3), Y = new Float64Array(3), Z = new Float64Array(3), P = new Float64Array(3);
/** Every pose of a walker was simplified by itself. An edge between black and white that lies elsewhere in each of them, by
 *  a pixel, is grey once the frames are put together: what is seen of people is to be so many times as exact. */
const EXACT = 3;
/** And lacquer shows by what it mirrors where its normals are off, long before its outline does. */
const GLOSSY = 3, /** And spokes and rims are thin and round: an error as wide as a spoke leaves none of them. */ ROUND = 5;
const strip = (s: Suit) => { s.body.hide(); for (const q of s.wheels) q.hide(); };
const colours = new Map<number, readonly [number, number, number]>();
const linear = (hex: number): readonly [number, number, number] => { let c = colours.get(hex); if (!c) colours.set(hex, c = hex < 0 ? [-1, -1, -1] : [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map(v => (v / 255) ** 2.2) as [number, number, number]); return c; };
/** Rays meet a walker in the nearest of so many poses of the step. Where the body drawn lies inside of that one it would stand in its own shadow: rays from it look a little further on. */
const GAITS = 8, PAST = 0.05;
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
  private constructor(net: Net, walkers: (Folk & { share: number })[], metal: THREE.Material, cloth: THREE.Material, cars: number, people: number, reach: number, kinds: typeof KINDS, range?: number) {
    this.net = net; this.traffic = new Traffic(net, cars, range, kinds); this.crowd = new Crowd(net, walkers, people, reach); this.trains = new Trains(net); /* Rays meet a simpler body, which stands out over the real one by up to a hand's breadth: from there on they look. */ this.metal = new VirtualBatch(metal, { instanced: { piece: 4, lamps: 4 }, userData: { threeRTTraced: false, threeRTRayStart: 0.35 }, sizes: [1024, 8192] }); this.folk = new VirtualBatch(cloth, { instanced: { piece: 4, lamps: 4 }, userData: { threeRTTraced: false, threeRTRayStart: PAST } }); this.group.add(this.metal, this.folk);
    const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = (attribute("instanceColor", "vec3") as N).mul(world.lamps).mul(mix(float(6), float(9), world.night)); void vec3; this.lenses = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), m, 512); this.lenses.instanceMatrix.array.fill(0); this.lenses.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(512 * 3), 3); (this.lenses.geometry as any).setAttribute("instanceColor", this.lenses.instanceColor); this.lenses.frustumCulled = false; this.lenses.castShadow = false; this.lenses.userData.threeRTTraced = false; this.lenses.matrixAutoUpdate = false; this.group.add(this.lenses);
  }
  private spaces?: StreetObjects["spaces"];
  /** Finds signals and reserves parking before the first visible frame. */
  private find(city: StreetObjects) {
    this.loaded = city.loaded; this.lights = [];
    if (!city.spaces || this.spaces !== city.spaces) {
      const spaces = this.spaces = city.spaces;
      this.traffic.reserve(visit => spaces ? spaces.forEach(visit) : city.parked(visit, true));
    }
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

  static async load(store: VirtualStore, { base, pack: open }: Shelf, net: Net, layers: Layers, signs: THREE.DataArrayTexture, traced: THREE.Material, { cars = 220, people: most = 3000, reach = 120, carReach = 320, poolMiB = Infinity } = {}): Promise<Movers> {
    const fixed = store.delivery === "resident";
    const [kit, pack] = await Promise.all([open("kit"), open("movers")]), info = pack.index.user as Info, /* A city may have been baked without anybody to walk there. */ people = info.people.length ? most : 0, metal = cityMaterial(layers, { instanced: true, signs, lamps: true }), cloth = fixed && !people ? new THREE.MeshBasicMaterial() : await folkMaterial(base, info.size, info.people, info.paint);
    // For all there can be: a draw that runs out of places is made anew in the middle of a frame, and its material compiled again.
    cloth.userData.threeRTRoom = () => Math.ceil(Math.max(16, people * 1.25)); metal.userData.threeRTRoom = (clusters: number) => clusters > 1024 ? cars * 4 : people + cars * 5;
    // A city may have been given without some of the vehicles.
    const available = KINDS.filter(k => pack.index.meshes.some(m => m.name === `body.${k.piece}`));
    const kinds = fixed ? available : streetFleet(available, poolMiB);
    if (!kinds.length && cars) throw new Error("A moving fleet needs at least one vehicle");
    // The pictures of some show each garment by itself: those come in many colours, and so they are most of the crowd.
    const me = new Movers(net, info.people.map(p => ({ ...p, dyed: /_[fm]$/.test(p.name), /* Walkers whose picture is cut into scraps come apart when they are simplified: they stay at home. */ share: /_[fm]$/.test(p.name) ? 1 : /fisher|teacher/.test(p.name) ? 0 : 0.25 })), metal, cloth, cars, people, reach, kinds, carReach), shape = async (p: typeof pack, name: string, near?: () => number, exact?: number) => { const s = await Shape.load(store, p, name, near, exact); me.shapes.push(s); return s; }, spare = new RayGroup(traced), shade = (g: THREE.BufferGeometry, n: number) => { const s = new Shades(g, traced, n); me.group.add(s.mesh); spare.place(g, new THREE.Matrix4()); return s; };
    // One of each stands by, out of the rays' way: what they need of it is ready before the first one comes round the corner.
    spare.layers.set(RAYS); me.group.add(spare);
    const suits = new Map<string, Promise<{ body: Shape; wheel: Shape; g: THREE.BufferGeometry }>>();
    const pair = async (k: typeof kinds[number]) => {
      const [body, wheel] = await Promise.all([shape(pack, `body.${k.piece}`, undefined, GLOSSY), shape(pack, `wheel.${k.piece}`, undefined, ROUND)]);
      const g = fixed ? new THREE.BufferGeometry().setAttribute("position", body.geometry.getAttribute("position")).setIndex(body.geometry.index)
        : await plain(pack, `body.${k.piece}`, 0.06, k.skin);
      return { body, wheel, g };
    };
    await Promise.all([...kinds.map(async (k, i) => {
      if (!suits.has(k.piece)) suits.set(k.piece, pair(k));
      const { body, wheel, g } = await suits.get(k.piece)!;
      me.kinds[i] = { body, wheel, at: info.cars[k.piece], shade: shade(g, 128) };
    }),
    ...(fixed ? [] : WAGONS).map(async (k, i) => { const [s, g] = await Promise.all([shape(kit, k), plain(kit, k, 0.35)]); me.wagons[i] = { shape: s, shade: shade(g, 80) }; }),
    ...info.people.map(async (p, i) => {
      const fleet: Dress["fleet"] = {}; await Promise.all(info.sets.map(async s => { const poses: Poses = fleet[s.name] = { near: Infinity, shapes: [], seconds: s.seconds || p.seconds, holds: p.holds[s.name] }; await Promise.all(Array.from({ length: s.count }, async (_, k) => { poses.shapes[k] = await shape(pack, `${p.name}.${s.name}.${k}`, () => poses.near, EXACT); })); }));
      const [stand, ...walks] = await Promise.all([plain(pack, `${p.name}.stand.0`, 0.022, true), ...Array.from({ length: GAITS }, (_, g) => plain(pack, `${p.name}.walk.${g * 24 / GAITS}`, 0.022, true))]); me.dresses[i] = { fleet, stands: shade(stand, 64), walks: walks.map(g => shade(g, 48)) };
    })]);
    if (fixed && !people) {
      me.lamp = await shape(pack, "cab.lamp");
      me.roofs = new Shades(new THREE.BufferGeometry(), traced, 1);
    } else {
      [me.umbrella, me.phone, me.lamp] = await Promise.all([shape(pack, "umbrella"), shape(pack, "phone"), shape(pack, "cab.lamp")]); me.roofs = shade(await plain(pack, "umbrella", 0.022), 128);
    }
    const tyre = new THREE.CylinderGeometry(1, 1, 1, 12).rotateX(Math.PI / 2), n = tyre.getAttribute("position").count; tyre.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.02), 3)); tyre.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2)); me.tyres = shade(tyre, 512);
    const room = Math.max(0, ...me.dresses.flatMap(d => Object.values(d.fleet).flatMap(p => p.shapes.map(s => s.clusters)))); for (let i = 0; i < people; i++) { me.bodies.push(new Worn(me.folk, room)); me.goods.push(new Worn(me.metal)); me.tints.push({ of: NaN, rgb: [1, 1, 1], seed: 0, did: "", at: 0 }); }
    const suit = (b: VirtualBatch): Suit => ({ body: new Worn(b), wheels: [0, 1, 2, 3].map(() => new Worn(b)) }); for (let i = 0; i < cars; i++) me.rides.push({ plain: suit(me.metal), skin: suit(me.folk), lamp: new Worn(me.metal), born: -1, tint: [1, 1, 1], nod: 0, lean: 0, v: 0 }); for (const _ of me.trains.wagons) me.coaches.push(new Worn(me.metal));
    me.metal.warm(me.shapes.filter(s => !/\.(walk|stand|phone|umbrella|shelter)\./.test(s.record.name)).map(s => s.clusters)); me.folk.warm([...(room ? [room] : []), ...me.kinds.filter((_, i) => kinds[i].skin).flatMap(k => [k.body.clusters, k.wheel.clusters])]); return me;
  }

  /** Where the camera looks, and the cosine of the angle from there to the corners of the picture and a little further. */
  private readonly ahead = new THREE.Vector3(); private edge = -1; private turn = 0;
  /** Whether something may be in the picture. What is not is put in its place in every fourth frame, but to rays always. */
  private seen(x: number, y: number, z: number, D: number) { const a = this.ahead; return D < 12 || x * a.x + y * a.y + z * a.z > D * this.edge; }
  /** So many seconds of the street in one go round a place, so that it is found as it is and not as it fills. Nothing is drawn. */
  live(x: number, z: number, seconds: number) { const { net, traffic, crowd } = this; for (let k = 0; k < seconds * 10; k++) { traffic.update(x, z, 0.1, crowd.near, i => [crowd.people[i].x, crowd.people[i].z]); crowd.update(x, z, 0.1, traffic); net.time += 0.1; } }
  /** Moves everything on by `dt` seconds round the camera. Before `store.update`. `rain`: 0 none, 1 a shower. `about`: people walk round there. */
  update(camera: THREE.PerspectiveCamera, dt: number, city?: StreetObjects, rain = 0, about = camera.position) {
    const eye = camera.position, lens = camera.projectionMatrix.elements; camera.getWorldDirection(this.ahead); this.edge = Math.cos(Math.min(3.1, Math.atan(hypot(1 / lens[0], 1 / lens[5])) + 0.12)); this.turn++;
    if (city && city.loaded !== this.loaded) this.find(city); this.signals();
    const { net, traffic, crowd } = this, d = Math.min(0.1, dt); crowd.rain = rain; crowd.eye[0] = eye.x; crowd.eye[1] = eye.z; crowd.eye[2] = eye.y; world.blink.value = net.time * 1.45 % 1 < 0.52 ? 1 : 0;
    { const h = hypot(this.ahead.x, this.ahead.z) || 1; traffic.view.x = this.ahead.x / h; traffic.view.z = this.ahead.z / h; }
    traffic.update(eye.x, eye.z, d, crowd.near, i => [crowd.people[i].x, crowd.people[i].z], eye.y); crowd.update(about.x, about.z, d, traffic); net.time += d; this.trains.update(d, eye.x, eye.z);
    for (const s of this.shapes) s.near = Infinity; for (const k of this.kinds) k.shade.begin(); for (const w of this.wagons) w.shade.begin(); for (const e of this.dresses) { e.stands.begin(); for (const w of e.walks) w.begin(); for (const p of Object.values(e.fleet)) p.near = Infinity; } this.roofs.begin(); this.tyres.begin();
    this.drive(eye, d, city); if (this.wagons.length) this.roll(eye); this.stroll(eye);
    for (const k of this.kinds) k.shade.end(); for (const w of this.wagons) w.shade.end(); for (const e of this.dresses) { e.stands.end(); for (const w of e.walks) w.end(); } this.roofs.end(); this.tyres.end(); this.metal.update(); this.folk.update();
  }
  /** The simulation can continue beyond a bounded street without drawing cars on the survey. */
  onRoad?: (x: number, z: number) => boolean;
  visibleCars = 0;
  /** The entire fleet needs a usable silhouette. Nearby vehicles also need their current refinements. */
  carsReady(store: VirtualStore, metres: number) {
    return this.kinds.every(k => [k.body, k.wheel].every(s => s.geometry.resident && (s.near > metres || store.atTarget(s.geometry))));
  }
  private drive(eye: THREE.Vector3, dt: number, city?: StreetObjects) {
    const { net, m, w } = this;
    const under: [number, number[], Wheels?][] = [];
    // Parked vehicles share the moving fleet's fixed-size contact budget.
    city?.parked(v => {
      const distance = hypot(eye.x - v[0], eye.y - v[6], eye.z - v[1]);
      if (distance < 90) under.push([distance, v]);
    });
    this.visibleCars = 0;
    this.traffic.cars.forEach((c, i) => {
      const r = this.rides[i]; if (!c.live || this.onRoad && !this.onRoad((c.fx + c.bx) * 0.5, (c.fz + c.bz) * 0.5)) { if (r.born >= 0) { r.born = -1; strip(r.plain); strip(r.skin); r.lamp.hide(); } return; }
      this.visibleCars++;
      const kind = this.traffic.kinds[c.kind], k = this.kinds[c.kind], fresh = r.born !== c.born, on = kind.skin ? r.skin : r.plain; if (fresh) { strip(kind.skin ? r.plain : r.skin); r.lamp.hide(); r.born = c.born; r.tint = linear(c.tint); r.nod = r.lean = 0; r.v = c.v; }
      const yf = Number.isNaN(c.fy) ? net.height(c.fx, c.fz) : c.fy, yb = Number.isNaN(c.by) ? net.height(c.bx, c.bz) : c.by, x = (c.fx + c.bx) / 2, y = (yf + yb) / 2, z = (c.fz + c.bz) / 2, D = hypot(x - eye.x, y - eye.y, z - eye.z);
      // On its springs: the nose goes down when it brakes, the body out of the bend.
      const pull = dt > 0 ? Math.max(-6, Math.min(4, (c.v - r.v) / dt)) : 0, soft = Math.min(1, dt * 5), tall = kind.length > 6 ? 1.6 : 1; r.v = c.v; r.nod += (pull * 0.0052 * tall - r.nod) * soft; r.lean += (Math.max(-1, Math.min(1, c.v * c.v * c.bend / 5)) * 0.042 * tall - r.lean) * soft;
      const rest = !fresh && (i + this.turn & 3) !== 0 && !this.seen(x - eye.x, y - eye.y, z - eye.z, D); k.body.near = Math.min(k.body.near, D); if (D < 420) k.wheel.near = Math.min(k.wheel.near, D);
      if (rest && D >= 90 && D >= SEEN[1]) return;
      const L = hypot(c.fx - c.bx, yf - yb, c.fz - c.bz) || 1; X[0] = (c.fx - c.bx) / L; X[1] = (yf - yb) / L; X[2] = (c.fz - c.bz) / L; const h = hypot(X[0], X[2]) || 1; Z[0] = -X[2] / h; Z[1] = 0; Z[2] = X[0] / h; Y[0] = Z[1] * X[2] - Z[2] * X[1]; Y[1] = Z[2] * X[0] - Z[0] * X[2]; Y[2] = Z[0] * X[1] - Z[1] * X[0]; P[0] = x; P[1] = y; P[2] = z;
      const a = r.nod, b = -r.lean, up = 0.45 * tall; for (let q = 0; q < 3; q++) { m[q] = X[q] + Y[q] * a; m[4 + q] = Y[q] - X[q] * a + Z[q] * b; m[8 + q] = Z[q] - Y[q] * b; m[12 + q] = P[q] + (Y[q] - m[4 + q]) * up; } m[3] = m[7] = m[11] = 0; m[15] = 1;
      if (!rest) { if (on.body.wear(k.body, m, D, fresh) || fresh) on.body.value("piece", [...r.tint, i * 0.137 % 1 + (kind.cab ? 1 : 0)]); four[0] = c.a < -0.7 || c.v < 0.2 ? 1 : 0; four[1] = Math.sign(c.turns); four[2] = c.kind; four[3] = k.at.z + k.at.w / 2 + 0.02; on.body.value("lamps", four); }
      if (D < SEEN[1]) k.shade.add(m, r.tint); if (D < 90) under.push([D, [x, z, X[0] / h, X[2] / h, kind.length / 2, k.at.z + 0.12, y, 1], k.at]);
      if (rest && D >= 60) return;
      if (kind.cab && !rest) { if (D > 260) r.lamp.hide(); else { const [h, f] = kind.cab; w.set(m); for (let q = 0; q < 3; q++) w[12 + q] += m[q] * f + m[4 + q] * h; if (r.lamp.wear(this.lamp, w, D, fresh) || fresh) { r.lamp.value("piece", IDLE); r.lamp.value("lamps", IDLE); } } }
      if (D > 420) { for (const q of on.wheels) q.hide(); return; }
      for (let q = 0; q < 4; q++) {
        const front = q < 2, side = q % 2 ? 1 : -1, base = k.at.x[0] - k.at.x[1], steer = front ? Math.atan2(base * c.bend, 1 - side * k.at.z * c.bend) : 0, turn = c.gone * (1 - side * k.at.z * c.bend) / k.at.r, cs = Math.cos(steer), sn = Math.sin(steer), px = k.at.x[front ? 0 : 1], pz = side * k.at.z;
        // The wheel's own axes: along, and out to its side; both turned about the axle by how far it has rolled. The left ones are turned round.
        const ct = Math.cos(turn), st = Math.sin(turn) * side; for (let e = 0; e < 3; e++) { const f = X[e] * cs + Z[e] * sn; w[e] = f * side * ct - Y[e] * st; w[4 + e] = f * side * st + Y[e] * ct; w[8 + e] = (Z[e] * cs - X[e] * sn) * side; w[12 + e] = P[e] + X[e] * px + Z[e] * pz + Y[e] * k.at.r; } w[3] = w[7] = w[11] = 0; w[15] = 1;
        if (!rest && (on.wheels[q].wear(k.wheel, w, D, fresh) || fresh)) { on.wheels[q].value("piece", kind.skin ? [0.75, 0.75, 0.77, 0] : [0.6, 0.6, 0.62, q * 0.21]); on.wheels[q].value("lamps", IDLE); }
        if (D < 60) { for (let e = 0; e < 3; e++) { w[e] *= k.at.r; w[4 + e] *= k.at.r; w[8 + e] *= k.at.w; } this.tyres.add(w); }
      }
    });
    under.sort((p, q) => p[0] - q[0]);
    const n = Math.min(RIDES, under.length), list = world.rides.array as THREE.Vector4[], axles = world.axles.array as THREE.Vector4[];
    for (let i = 0; i < n; i++) {
      const [, v, wheels] = under[i];
      list[i * 2].set(v[0], v[1], v[2], v[3]);
      list[i * 2 + 1].set(v[4], v[5], v[6], v[7]);
      if (wheels) axles[i].set(wheels.x[0], wheels.x[1], wheels.z, wheels.w);
      else axles[i].set(0, 0, 0, 0);
    }
    world.riding.value = n;
  }
  private roll(eye: THREE.Vector3) {
    const { m } = this; this.trains.wagons.forEach((w, i) => {
      const D = hypot(w.x - eye.x, w.y - eye.y, w.z - eye.z), c = this.coaches[i]; if (!w.live || D > 2400) { c.hide(); return; } const h = hypot(w.dx, w.dz) || 1, zx = -w.dz / h, zz = w.dx / h, k = this.wagons[w.kind], t = linear(w.tint);
      m.set([w.dx, w.dy, w.dz, 0, -w.dy * zz, w.dx * zz - w.dz * zx, w.dy * zx, 0, zx, 0, zz, 0, w.x, w.y, w.z, 1]); if (c.wear(k.shape, m, D) || this.painted[i] !== w.tint) { this.painted[i] = w.tint; c.value("piece", [...t, i * 0.137 % 1]); c.value("lamps", [0, 0, -1, 2]); } if (D < SEEN[2]) k.shade.add(m, t);
    });
  }
  private stroll(eye: THREE.Vector3) {
    const { m } = this, time = this.net.time; this.crowd.people.forEach((p, i) => {
      const own = this.bodies[i], good = this.goods[i], tint = this.tints[i]; if (!p.live) { if (!Number.isNaN(tint.of)) { tint.of = NaN; own.hide(); good.hide(); } return; }
      const e = this.dresses[p.who], D = hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z), up = p.cover > 0.04, name = p.still ? up ? "shelter" : p.phone ? "phone" : "stand" : up ? "umbrella" : "walk", poses = e.fleet[name], fresh = tint.of !== p.tint || tint.seed !== p.hardy;
      // All poses of a gesture come together, and those of the one that may follow.
      poses.near = Math.min(poses.near, D); const next = e.fleet[p.still ? up ? "umbrella" : "walk" : up ? "shelter" : p.phone ? "phone" : "stand"]; next.near = Math.min(next.near, D * 1.5);
      const rest = !fresh && (i + this.turn & 3) !== 0 && !this.seen(p.x - eye.x, p.y - eye.y, p.z - eye.z, D); if (rest && D >= SEEN[0]) return;
      const n = poses.shapes.length, phase = (p.still ? (time / poses.seconds + p.seed) % 1 : p.step) * n, k = (Math.floor(phase) + 1) % n, left = Math.floor(phase) + 1 - phase, c = Math.cos(p.heading) * p.size, s = Math.sin(p.heading) * p.size;
      m[0] = m[10] = s; m[2] = -c; m[8] = c; m[5] = p.size; m[12] = p.x; m[13] = p.y; m[14] = p.z; m[15] = 1; m[1] = m[3] = m[4] = m[6] = m[7] = m[9] = m[11] = 0;
      if (!rest) {
        if (own.wear(poses.shapes[k], m, D) || fresh) { tint.of = p.tint; tint.seed = p.hardy; tint.rgb = linear(p.tint); own.value("piece", [...tint.rgb, p.seed]); }
        // Between the pose before and this one, as far as the time says; and so much of the way it has come since the last frame.
        const went = fresh || tint.did !== name ? 0 : (phase - tint.at + n) % n; tint.did = name; tint.at = phase; four[0] = left; four[1] = left + Math.min(went, 3); four[2] = four[3] = 0; own.value("lamps", four);
      }
      if (D < SEEN[0]) (p.still ? e.stands : e.walks[Math.round(phase / n * GAITS) % GAITS]).add(m, p.tint < 0 ? undefined : [0.7 + tint.rgb[0] * 0.6, 0.7 + tint.rgb[1] * 0.6, 0.7 + tint.rgb[2] * 0.6]);
      if (rest && !up) return;
      const to = poses.holds?.[k], phone = name === "phone"; if (!to || D > (phone ? 25 : 300)) { good.hide(); return; } const hold = to.map((v, a) => v + (poses.holds![(k + n - 1) % n][a] - v) * left);
      // From the body's axes to the world's: its left is (s, -c), its front (c, s).
      const at = (x: number, y: number, z: number): number[] => [x * s + z * c, y * p.size, -x * c + z * s], o = at(hold[0], hold[1], hold[2]), u = at(hold[3], hold[4], hold[5]), l = hypot(u[0], u[1], u[2]), U = u.map(v => v / l); let Z = phone ? [-c, 0, -s] : [c, 0, s]; const q = Z[0] * U[0] + Z[1] * U[1] + Z[2] * U[2]; Z = Z.map((v, a) => v - U[a] * q); const zl = hypot(Z[0], Z[1], Z[2]) || 1; Z = Z.map(v => v / zl);
      const R = [U[1] * Z[2] - U[2] * Z[1], U[2] * Z[0] - U[0] * Z[2], U[0] * Z[1] - U[1] * Z[0]], wide = phone ? 1 : 0.12 + 0.88 * p.cover ** 2 * (3 - 2 * p.cover), w = this.w;
      if (phone) for (let a = 0; a < 3; a++) { w[a] = R[a]; w[4 + a] = -Z[a]; w[8 + a] = U[a]; } else for (let a = 0; a < 3; a++) { w[a] = R[a] * wide; w[4 + a] = U[a]; w[8 + a] = Z[a] * wide; }
      w[3] = w[7] = w[11] = 0; w[12] = p.x + o[0]; w[13] = p.y + o[1]; w[14] = p.z + o[2]; w[15] = 1; if (!rest && (good.wear(phone ? this.phone : this.umbrella, w, D) || fresh)) { good.value("piece", [...linear(phone ? 0x202226 : p.canopy), p.seed]); good.value("lamps", IDLE); } if (!phone && D < SEEN[0]) this.roofs.add(w, linear(p.canopy));
    });
  }
}
