// The life of the city from afar: cars on all of its greater roads, street lamps, and the red lights on high buildings.
// Where each car is follows from the time, on the GPU: nothing here costs the script anything but the choice of squares.
import * as THREE from "three/webgpu";
import { Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, exp, float, floor, fract, instanceIndex, int, length, max, min, mix, mod, normalize, positionGeometry, screenSize, select, sign, smoothstep, step, storage, uniform, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { siteRoofLights, type RoofLight } from "./rooflights.ts";
import { world } from "./material.ts";

type N = any;
type Index = { step: number; posts: number; squares: { x: number; z: number; cars: [number, number]; lamps: [number, number]; beacons: [number, number] }[] };
type Square = { box: THREE.Box3; cars?: THREE.Mesh; beams?: THREE.Mesh; lamps?: THREE.Mesh; beacons?: THREE.Mesh };
const SIZE = 2048, /** Metres to which cars, their light, lamps and beacons are drawn. */ FAR = { cars: 3200, beams: 4200, lamps: 14000, beacons: 26000 };

/** A car of blocks, a metre long, wide and high: `color` says what each side is. Red: paint; green: glass; blue: 1 in front, 0.5 at the back. */
function car(): THREE.BufferGeometry {
  const p: number[] = [], c: number[] = [], n: number[] = [], quad = (a: number[], b: number[], d: number[], e: number[], k: number[]) => { const u = b.map((v, i) => v - a[i]), w = e.map((v, i) => v - a[i]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...m) || 1; for (const v of [a, b, d, a, d, e]) { p.push(...v); c.push(...k); n.push(...m.map(x => x / l)); } };
  const block = (x0: number, x1: number, y0: number, y1: number, z: number, in0: number, in1: number, side: number[], top: number[], front: number[], back: number[]) => { const at = (x: number, y: number, w: number) => [x, y, w]; const X0 = x0 + in0, X1 = x1 - in1, Z = z * (in0 ? 0.84 : 1);
    quad(at(x1, y0, z), at(x1, y0, -z), at(X1, y1, -Z), at(X1, y1, Z), front); quad(at(x0, y0, -z), at(x0, y0, z), at(X0, y1, Z), at(X0, y1, -Z), back); quad(at(x0, y0, z), at(x1, y0, z), at(X1, y1, Z), at(X0, y1, Z), side); quad(at(x1, y0, -z), at(x0, y0, -z), at(X0, y1, -Z), at(X1, y1, -Z), side); quad(at(X0, y1, Z), at(X1, y1, Z), at(X1, y1, -Z), at(X0, y1, -Z), top); };
  block(-0.5, 0.5, 0.12, 0.58, 0.5, 0, 0, [1, 0, 0], [1, 0, 0], [1, 0, 1], [1, 0, 0.5]); block(-0.42, 0.27, 0.58, 1, 0.47, 0.13, 0.17, [0, 1, 0], [1, 0, 0], [0, 1, 0], [0, 1, 0]);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); return g;
}

export class Flow {
  readonly group = new THREE.Group(); private readonly squares: Square[] = [];
  /** Where cars and people of their own are about: middle and radius. Nothing is drawn there from here. */ readonly hole = uniform(new THREE.Vector3(0, 0, 0));
  private readonly eye = new THREE.Vector3();
  static async load(base: string, lights: RoofLight[] = []): Promise<Flow | undefined> {
    const r = await fetch(`${base}/flow.json`).catch(() => undefined); if (!r?.ok) return undefined; const index = await r.json() as Index, data = new Float32Array(await (await fetch(`${base}/flow.bin`, { priority: "low" })).arrayBuffer());
    const surveyed = lights.length > 0 && siteRoofLights(data, index.squares, lights) > 0;
    return new Flow(index, data, surveyed);
  }
  private constructor(index: Index, data: Float32Array, surveyed: boolean) {
    const { squares: S, step: STEP } = index, posts: N = ((storage as N)(new THREE.StorageBufferAttribute(data.slice(0, index.posts * 4), 4), "vec4", index.posts)).toReadOnly(), hole: N = this.hole;
    // ---- cars
    const way: N = attribute("way", "vec4"), look: N = attribute("look", "vec2"), size: N = attribute("size", "vec3"), L: N = way.y.mul(STEP);
    const place = () => { const s: N = mod(way.z.add(way.w.mul(world.time)), L).toVar(), i: N = min(floor(s.div(STEP)), way.y.sub(1)).toVar(), a: N = posts.element(int(way.x.add(i))).xyz.toVar(), b: N = posts.element(int(way.x.add(i).add(1))).xyz.toVar(), at: N = mix(a, b, s.div(STEP).sub(i)), ahead: N = normalize(b.sub(a)).mul(sign(way.w)).toVar(), right: N = normalize(vec3(ahead.z.negate(), 0, ahead.x)).toVar(), up: N = right.cross(ahead);
      const mid: N = at.add(right.mul(look.x)).toVar(), away: N = length(mid.xz.sub(hole.xy)), ends: N = smoothstep(0, 24, min(s, L.sub(s))).mul(step(hole.z, away)); return { mid, ahead, right, up, ends }; };
    const paint: N = varying(vec3(mod(floor(look.y.div(65536)), 256), mod(floor(look.y.div(256)), 256), mod(look.y, 256)).div(255).pow(2.2)), kind: N = attribute("color", "vec3");
    const body = new THREE.MeshBasicNodeMaterial(); body.positionNode = (Fn as N)(() => { const p = place(), g: N = positionGeometry.mul(size).mul(p.ends); return p.mid.add(p.ahead.mul(g.x)).add(p.up.mul(g.y)).add(p.right.mul(g.z)); })();
    body.colorNode = Fn(() => {
      const p = place(), n0: N = attribute("normal", "vec3"), n: N = varying(p.ahead.mul(n0.x).add(p.up.mul(n0.y)).add(p.right.mul(n0.z))), k: N = varying(kind), lit: N = world.sunlight.mul(max((n as N).dot(world.toSun), 0)).add(world.skylight.mul((n as N).y.mul(0.3).add(0.7))), colour: N = (mix as N)(vec3(0.03, 0.035, 0.04), paint, k.r).mul(lit).div(Math.PI).toVar();
      colour.addAssign(world.skylight.mul(k.g).mul(0.05)); const front: N = step(0.75, k.b), back: N = step(0.25, k.b).mul(front.oneMinus()); colour.addAssign(vec3(1, 0.95, 0.85).mul(front).mul(world.night).mul(16).add(vec3(1, 0.03, 0.02).mul(back).mul(world.night).mul(7)).mul(world.lamps));
      return colour;
    })();
    // The light on the road before a car, and the red behind it.
    const beam = new THREE.MeshBasicNodeMaterial(); beam.positionNode = Fn(() => { const p = place(), g: N = positionGeometry; return p.mid.add(p.ahead.mul(g.x.mul(select(g.x.greaterThan(0), float(19), float(5))).add(size.x.mul(0.5).mul(sign(g.x))))).add(p.right.mul(g.z.mul(select(g.x.greaterThan(0), float(4.6), float(2.6))))).mul(1).add(p.up.mul(0.16)).add(vec3(0, p.ends.oneMinus().mul(-50), 0)); })();
    beam.colorNode = Fn(() => { const g: N = varying(positionGeometry), a: N = clamp(g.x.abs(), 0, 1), across: N = clamp(g.z.abs().mul(2), 0, 1).oneMinus(), fade: N = a.oneMinus().pow(1.6).mul(smoothstep(0, 0.5, across)).mul(smoothstep(0, 0.12, a)); return (mix as N)(vec3(0.25, 0.025, 0.018), vec3(0.75, 0.68, 0.55), step(0, g.x)).mul(fade).mul(world.night).mul(world.lamps); })(); add(beam);
    // ---- points of light, never smaller than about a pixel
    const point = (colour: (at: N) => N, metres: number, least: number, strength: number, /** Nearer than this others stand for it. */ from = 0) => { const m = new THREE.MeshBasicNodeMaterial(), at: N = attribute("at", "vec4"), v: N = cameraViewMatrix.mul(vec4(at.xyz, 1)), clip: N = cameraProjectionMatrix.mul(v), d: N = v.z.negate().max(0.1), pixel: N = clip.w.mul(2).div(screenSize.y);
      // A close beacon sits in a small lens. Restore the large halo gradually
      // as it recedes, preserving subpixel brightness over the skyline.
      const radius: N = !from && surveyed ? (mix as N)(float(.219), float(metres), smoothstep(51, 245, d)) : float(metres),
      own: N = (cameraProjectionMatrix as N).element(1).y.mul(radius), wide: N = max(own, pixel.mul(least)), gain: N = varying((own as N).div(wide).pow(1.15));
      m.vertexNode = clip.add((vec4 as N)(positionGeometry.x.mul(wide).mul(screenSize.y.div(screenSize.x)), positionGeometry.y.mul(wide), 0, 0)); const u: N = (uv() as N).sub(0.5).length().mul(2); m.colorNode = (varying as N)(colour(at)).mul(smoothstep(1, 0.2, u)).mul(gain).mul(strength).mul(world.lamps).mul(varying((exp as N)(d.mul(world.thick).mul(-0.55)).mul(from ? smoothstep(from * 0.35, from, d) : float(1)).mul(min(float(1), float(from ? 2600 : 1700).div(d)).pow(from ? 1.25 : 1.1)))); add(m); return m; };
    const lamp = point(at => (mix as N)(vec3(0.86, 0.94, 1), vec3(1, 0.66, 0.36), at.w).mul(world.night), 0.62, 1.05, 26, 260), beacon = point(at => vec3(1, 0.04, 0.02).mul((smoothstep as N)(0.35, 0.9, world.time.mul(0.62).add(at.w).mul(Math.PI * 2).sin().mul(0.5).add(0.5))).mul(world.night), 1.1, 1.7, 26);
    function add(m: THREE.MeshBasicNodeMaterial) { m.blending = THREE.AdditiveBlending; /* It dims with the distance by itself. */ m.fog = false; m.transparent = true; m.depthWrite = false; }
    const shape = car(), flat = new THREE.BufferGeometry(); flat.setAttribute("position", new THREE.Float32BufferAttribute([0.001, 0, 0.5, 1, 0, 0.5, 1, 0, -0.5, 0.001, 0, -0.5, -1, 0, 0.5, -0.001, 0, 0.5, -0.001, 0, -0.5, -1, 0, -0.5], 3)); flat.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); const dot = new THREE.PlaneGeometry(2, 2);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, count: number, attributes: Record<string, [Float32Array, number]>) => { if (!count) return undefined; const i = new THREE.InstancedBufferGeometry(); i.setAttribute("position", g.getAttribute("position")); for (const k of ["normal", "uv", "color"]) if (g.getAttribute(k)) i.setAttribute(k, g.getAttribute(k)); if (g.index) i.setIndex(g.index); for (const [k, [a, n]] of Object.entries(attributes)) i.setAttribute(k, new THREE.InstancedBufferAttribute(a, n)); i.instanceCount = count; const o = new THREE.Mesh(i, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.visible = o.castShadow = o.receiveShadow = false; o.userData.threeRTComposite = true; o.userData.threeRTTraced = false; o.renderOrder = m.transparent ? 5 : 0; this.group.add(o); return o; };
    for (const s of S) {
      const n = s.cars[1], a = new Float32Array(n * 4), b = new Float32Array(n * 2), c = new Float32Array(n * 3), box = new THREE.Box3(new THREE.Vector3(s.x * SIZE, -10, s.z * SIZE), new THREE.Vector3((s.x + 1) * SIZE, 300, (s.z + 1) * SIZE)); for (let i = 0; i < n; i++) { const o = s.cars[0] + i * 9; a.set(data.subarray(o, o + 4), i * 4); b.set(data.subarray(o + 4, o + 6), i * 2); c.set(data.subarray(o + 6, o + 9), i * 3); }
      const cars = { way: [a, 4], look: [b, 2], size: [c, 3] } as Record<string, [Float32Array, number]>, points = ([o, k]: [number, number]) => ({ at: [data.slice(o, o + k * 4), 4] }) as Record<string, [Float32Array, number]>;
      this.squares.push({ box: box.expandByVector(new THREE.Vector3(800, 0, 800)), cars: mesh(shape, body, n, cars), beams: mesh(flat, beam, n, cars), lamps: mesh(dot, lamp, s.lamps[1], points(s.lamps)), beacons: mesh(dot, beacon, s.beacons[1], points(s.beacons)) });
    }
    void fract; void instanceIndex; void vec2;
    // They come while somebody looks: see compile.ts.
    for (const m of [body, beam, lamp, beacon]) m.name = "flow";
  }
  private readonly frustum = new THREE.Frustum(); private readonly m = new THREE.Matrix4();
  /** `simulated`: metres round the eye in which others draw the cars. */
  update(camera: THREE.PerspectiveCamera, simulated: number) {
    const e = this.eye.setFromMatrixPosition(camera.matrixWorld), night = world.night.value as number; (this.hole.value as THREE.Vector3).set(e.x, e.z, simulated); this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    for (const s of this.squares) { const d = s.box.distanceToPoint(e), seen = this.frustum.intersectsBox(s.box), show = (m: THREE.Mesh | undefined, far: number, on = true) => { if (m) m.visible = seen && on && d < far; }; show(s.cars, FAR.cars); show(s.beams, FAR.beams, night > 0.02); show(s.lamps, FAR.lamps, night > 0.02); show(s.beacons, FAR.beacons, night > 0.02); }
  }
}
