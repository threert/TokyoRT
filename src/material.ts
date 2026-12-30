// One material for the whole city. A vertex says what it is made of (`surf`: tint and layer; `paint`: roughness,
// cavity, edge, and a spare value); the layers give it relief at true scale; dirt, wear and wet come on top.
import * as THREE from "three/webgpu";
import { Fn, If, Loop, abs, acos, atan, attribute, cameraPosition, cameraViewMatrix, clamp, cos, cross, dFdx, dFdy, dot, equirectUV, exp, float, floor, fract, int, length, max, min, mix, normalGeometry, normalMap, normalView, bool, normalWorldGeometry, normalize, positionGeometry, positionWorld, reflect, screenUV, select, sign, sin, smoothstep, sqrt, step, struct, texture, uniform, uniformArray, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { interleavedGradientNoise, positionView, screenCoordinate } from "three/tsl";
import { CLUSTER_TRIANGLES, drawnInstance, drawnTriangle } from "@threert/three/virtual";
import { FOOT_LIMIT, walkingFeet } from "./footprints.ts";
import { clothMasks } from "./wardrobe.ts";
import { asphalt, whitePaint } from "./asphalt.ts";
import { herringbone, mottled, litter, trodden } from "./paving.ts";
import { mosaic, pressedFoot, saucerLight, readingLight, shopFloor, shelfShade, shutterWear, steelHighlight, weathered, worn } from "./wear.ts";
import { settingVisibility } from "./setting-light.ts";
import { settingLight, fixture, seatLight, lampBottom, lampStep, reading } from "./fixtures.ts";
import { DISPLAY_FACE, PLAIN_FACE, CASE_FACE, DINING_FACE } from "./glazing.ts";
import { FIRMS, PLATES, STRIPE } from "../bake/kit/numbers.ts";
import { CASE_WAX, CASE_PLATE, CASE_WOOD, CASE_DECK, CASE_STRIP, DINING, BEAM, CABIN, FLOOD, HABITS, INDOOR, STREET, TUFT, EMISSIVE, FACADE, GLASS, LAYERS, MARKING, SHOPGLASS, SIGN, STONES, layer, type Habit } from "../bake/layers.ts";

import { cabin, lacquer, ownFrame } from "./cabin.ts";
import { facade, packed as wallOf, stuff, type Pane } from "./facade.ts";

type N = any;
export type Layers = { a: THREE.DataArrayTexture; b: THREE.DataArrayTexture; floorLights?: import("./floor-light.ts").FloorLights; setting?: THREE.DataTexture };

/** What the device can do. */
export const can = { /** Read BC7. Phones do not. */ bc7: true, /** Begin with pictures of half the size: over a line the larger ones take as long as the city. */ small: false, /** Rays find what lacquer and glass mirror. Without them it is the sky alone. */ rays: true };
/** What makes those that began so as fine as they are. */
const larger: (() => Promise<void>)[] = [];
export async function sharpen(calm: () => Promise<void>) { for (const f of larger.splice(0)) { await calm(); await f().catch(e => console.warn(e)); } }
/** Pictures of one size as an array: BC7 with its mips if they are packed so (bc7.ts), or plain, a byte to a channel; `plain`: their size there. */
async function pictures(url: string, size: number, layers: number, packed: boolean, plain = size): Promise<THREE.DataArrayTexture> {
  if (packed && !can.bc7) { packed = false; size = plain; }
  const read = async (r: Response) => new Uint8Array(await r.arrayBuffer()), smaller = (bytes: Uint8Array, from: number) => { const mips: { data: Uint8Array; width: number; height: number }[] = []; for (let s = from, at = 0; s >= 4; at += s * s * layers, s /= 2) mips.push({ data: bytes.subarray(at, at + s * s * layers), width: s, height: s }); return mips; };
  const small = packed && can.small ? await fetch(`${url}-small.bc7`).then(r => r.ok ? read(r) : undefined) : undefined, full = size, whole = async (priority: "auto" | "low" = "auto") => read(await fetch(`${url}.${packed ? "bc7" : "bin"}`, { priority })); if (small) size /= 2;
  const bytes = small ?? await whole(), mips = packed ? smaller(bytes, size) : [];
  const t = packed ? new THREE.CompressedArrayTexture(mips as any, size, size, layers, THREE.RGBA_BPTC_Format as any, THREE.UnsignedByteType) as unknown as THREE.DataArrayTexture : new THREE.DataArrayTexture(bytes, size, size, layers);
  if (!packed) { t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; }
  t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = !packed; t.anisotropy = 8; t.needsUpdate = true;
  if (small) larger.push(async () => { const m = smaller(await whole("low"), full); t.dispose(); (t as any).image = { width: full, height: full, depth: layers }; t.mipmaps = m as any; t.needsUpdate = true; });
  return t;
}
/** The pictures of signs.ts as one array texture. */
export async function loadSigns(base: string): Promise<THREE.DataArrayTexture> {
  const { size, layers, packed, plain, programs } = await (await fetch(`${base}/signs.json`)).json() as {
    size: number; layers: number; packed?: boolean; plain?: number; programs?: Record<string, number>;
  };
  const signs = await pictures(`${base}/signs`, size, layers, !!packed, plain);
  signs.userData.programs = Object.fromEntries(Object.entries(programs ?? {}).filter(([, i]) =>
    Number.isInteger(i) && i >= 0 && i < layers));
  return signs;
}
/** What a ray sees of the city: its colour, and the light of its lamps, which is in the first of its texture coordinates: those cost a
 *  quarter of what an attribute of its own does. */
export function tracedMaterial(): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.75, flatShading: true });
  // Below nought: a window with somebody at home, dark by day.
  const g: N = (attribute("uv", "vec2") as N).x; m.emissiveNode = (attribute("color", "vec3") as N).mul(world.lamps).mul(g.max(0).mul((mix as N)(float(LAMP_DAY), float(LAMP_NIGHT), world.night)).add(g.min(0).negate().mul(LAMP_NIGHT).mul(world.night)));
  return m;
}
// A unit is about 10 000 cd/m²: the face of a lit sign has 300 to 1000 of them by day and is no brighter than a white wall in the
// shade; a room has 500 to 1000 lux where the street outside has 10 000 and more. At night the eye has opened.
/** A sign's face gives some 800 candela a square metre, a white wall in the sun 25,000: by day it is seen by the sun's light, not by its own. */
const LAMP_DAY = 0.13, LAMP_NIGHT = 9, ROOM_DAY = 0.14;
/** Clear panes with a room behind them. The surface is a mirror, and as opaque as glass mirrors at the angle: both of its
 *  faces together, about twice what one does. */
export function glassMaterial(): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.02, metalness: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const n: N = normalize(normalWorldGeometry), way: N = positionWorld.sub(cameraPosition);
  // A display treatment lowers normal-incidence reflectance only. Glancing
  // reflections, the waves in the glass and the layer of dirt remain.
  const piece: N = attribute("piece", "vec4"), pane: N = piece.rgb;
  const treated:N=piece.w.greaterThanEqual(2);
  const normal: N = select(treated,select(piece.w.greaterThanEqual(3),float(DINING_FACE),float(CASE_FACE)),
    select(piece.w.greaterThanEqual(1),float(DISPLAY_FACE),float(PLAIN_FACE))).toVar();
  const angle: N = (float(1) as N).sub(clamp(abs(dot(normalize(way), n)), 0, 1)).pow(5);
  const one: N = mix(normal, float(1), angle).toVar(), both: N = one.mul(2).div(one.add(1));
  // What hands, rain and a cloth leave on it. Use the panel's own seed
  // and an oblique swipe. A periodic function of distance to the centre
  // of a palm showed up as identical circular ripples across the shop.
  const p: N = positionWorld, along: N = p.x.mul(n.z).sub(p.z.mul(n.x)).toVar(), wave = (x: N, y: N): N => sin(x).mul(sin(y)).mul(0.5).add(0.5), v: N = (uv() as N).y, seen: N = smoothstep(26, 6, length(way));
  // Use height above the pavement. A mark stays on the pane when the
  // observer climbs a slope or looks down from another floor.
  const high: N = p.y.sub(ground(p).x).toVar();
  const seed: N = fract(piece.w).toVar(), u: N = (uv() as N).x;
  const contact: N = fract(seed.mul(27.13)).toVar();
  const crossPane: N = u.sub(fract(seed.mul(9.47)).mul(0.71).add(0.145)).toVar();
  const rise: N = high.sub(fract(seed.mul(31.17)).mul(0.43).add(0.97)).toVar();
  const s: N = crossPane.add(rise.mul(seed.sub(0.5)).mul(0.61)).add(sin(rise.mul(14)).mul(0.014));
  const palm: N = smoothstep(1,0.06,length(vec2(s.mul(11),rise.mul(5.9))));
  const swipe: N = wave(s.mul(154).add(seed.mul(5)),rise.mul(16).add(1.4)).mul(0.56).add(0.29);
  const hands: N = palm.mul(swipe).mul(smoothstep(0.45,0.88,contact));
  const grime: N = wave(along.mul(13.17).add(sin(p.y.mul(3.6))),p.y.mul(7.3).add(seed.mul(39))).toVar();
  const grit: N = smoothstep(0.095,0,v).mul(grime.mul(0.28).add(0.36))
    .add(smoothstep(0.68,0.08,high).mul(0.19)).add(smoothstep(0.033,0,min(u,u.oneMinus())).mul(0.14));
  const wiped: N = wave(along.mul(4.05).add(sin(p.y.mul(2.37)).mul(1.4)), p.y.mul(3.7).add(sin(along.mul(1.7)).mul(1.9)))
    .mul(grime).mul(seed.mul(0.48).add(0.39));
  const water: N = smoothstep(0.74,0.98,wave(along.mul(47).add(sin(p.y.mul(4.3)).mul(0.34)),p.y.mul(1.8).add(seed.mul(11)))).mul(world.wet);
  const residue: N = clamp(grit.add(hands.mul(0.21)).add(wiped.mul(0.107)).add(water.mul(0.29)),0,1).mul(seen).toVar();
  const film: N = residue.mul(0.012);
  // Clear glass uses the original Fresnel pair. A sun-control coating adds
  // front reflection even at normal incidence. A white tint means clear.
  const coat: N = clamp(float(1).sub(pane.r), 0, 1).mul(0.66).toVar();
  const reflection: N = mix(both, float(1), coat).toVar();
  // Keep the transmitted display sharp through a clear centre.
  m.roughnessNode = residue.mul(0.02).add(0.02).add(coat.mul(0.047)).mul(select(treated,float(1.4),float(1)));
  m.opacityNode = reflection.add(film).min(1);
  const metal: N = reflection.div(reflection.add(film));
  m.metalnessNode = metal;
  m.colorNode = mix(vec3(0.62, 0.6, 0.56), mix(vec3(1), pane, float(0.85)), metal);
  // Rolled, hardened and hung in a frame: it bulges a little and has waves as wide as the rollers.
  m.normalNode = normalize((cameraViewMatrix as N).mul(vec4(n.add(vec3(n.z, 0, n.x.negate()).mul((uv() as N).x.sub(0.5).mul(0.009).add(sin(along.mul(3.9)).mul(0.0016)))).add(vec3(0, 1, 0).mul(v.sub(0.5).mul(0.008).add(sin(p.y.mul(19)).mul(0.0011)))), 0)).xyz); m.userData.threeRTThinReflection = true;
  // Rays pass; what they are told of the surface need not know the camera.
  m.userData.threeRTHitMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 1, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
  return m;
}

export async function loadLayers(base: string): Promise<Layers> {
  const { size, layers, packed = [], plain } = await (await fetch(`${base}/layers.json`)).json() as { size: number; layers: string[]; packed?: string[]; plain?: number };
  const [a, b] = await Promise.all(["a", "b"].map(async k => { const t = await pictures(`${base}/layers-${k}`, size, layers.length, packed.includes(k), plain); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }));
  return { a, b };
}

/** By night in streets whose lamps are no lights: what whoever moves there gets of them. */
const lampless = (base: N, n: N): N => base.mul(vec3(1, 0.84, 0.6)).mul(n.y.mul(0.3).add(0.7).mul(0.13)).mul((world.night as N).mul(world.night).mul(world.lamps).mul(world.unlit));

/** People: pictures of cloth and skin, one layer to each, and clothes that take other colours. `piece`: the colour of the
 *  coat, or less than nought for that of the picture, and a number of the person's own. */
export async function folkMaterial(base: string, size: number, people: readonly { name?: string; mean: readonly number[]; /** Its colours are on its corners, not in a picture. */ plain?: boolean }[], /** Mean of the white paint of the car whose picture is the last. */ car?: number, walk = false): Promise<THREE.MeshStandardNodeMaterial> {
  const [a, b] = await Promise.all(["a", "b"].map(async k => { const t = new THREE.DataArrayTexture(new Uint8Array(await (await fetch(`${base}/folk-${k}.bin`)).arrayBuffer()), size, size, Math.max(1, people.length + (car ? 1 : 0))); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }));
  if (walk) clothMasks(a.image.data as Uint8Array, b.image.data as Uint8Array, size, people);
  const m = new THREE.MeshStandardNodeMaterial(), surf: N = attribute("surf", "vec4"), piece: N = attribute("piece", "vec4"), who: N = varying(surf.a.mul(255).add(0.5).floor(), "vPerson"); who.setInterpolation?.("flat", "either");
  // People: `lamps` says how much of the way from the pose before is still to go, and was in the last frame. Cars have
  // none of it.
  const bends = people.some(p => (p as {grips?:{walk?:number[][]}}).grips?.walk?.[0]?.length===12);
  const came = (read: (name: string) => N) => {
    const l:N=read("lamps"), paint:N=read("paint"), surf:N=read("surf");
    const body:N=surf.w.mul(255).lessThan(people.length-.5);
    const d:N=paint.xyz.mul(255).sub(128).mul(.2/127);
    let shift:N=vec3(0), delta:N=d;
    if(bends){
      // Only the fingers holding a handle use the alternate shape.
      // A base-five digit for each axis gives its motion between poses.
      const flag:N=floor(paint.w.mul(255).add(.5));
      const right:N=step(128,flag);
      const closed:N=flag.greaterThan(0).and(l.z.equal(right.add(1)));
      const code:N=flag.sub(right.mul(128)).sub(1);
      const digits:N=floor(vec3(code,code.mul(.2),code.mul(.04)).add(.0001));
      const q:N=digits.sub(floor(digits.mul(.2).add(.0001)).mul(5)).sub(2);
      const change:N=q.mul(abs(q).mul(.004).add(.001));
      shift=select(closed,surf.xyz.mul(255).sub(128).mul(.112/127),vec3(0));
      delta=d.add(select(closed,change,vec3(0)));
    }
    const of=(k:N):N=>select(body,delta.mul(k).add(shift),vec3(0));
    return {now:of(l.x),before:of(l.y)};
  };
  m.userData.threeRTMorph = came;
  const layer: N = int(who.add(0.5)), c: N = (texture(a, uv()) as N).depth(layer).toVar(), n: N = (texture(b, uv()) as N).depth(layer).toVar(), plain: N = people.reduce((l, p, i) => p.plain ? l.or(layer.equal(int(i))) : l, bool(false) as N).toVar(), rgb: N = select(plain, surf.rgb.pow(2.2), c.rgb.pow(2.2)).toVar(), seed: N = piece.w;
  let mean: N = vec2(0.05); people.forEach((p, i) => { mean = select(layer.equal(int(i)), vec2(p.mean[0], p.mean[1]), mean); });
  // Rocketbox separates the head and hair cards from the jacket at
  // u=672/1024. Its diffuse portraits include bright studio fill, which
  // washes out the cheek and brow when a second sun lights the street.
  // Keep the fabric masks, white collars, cars and other atlases intact.
  const adult: N = people.reduce((v,p,i) => /^(jacket_f|denim_m|boots_f|suit_[mf]|track_m|shirt_f|coat_m)$/.test(p.name??"") && !p.plain ? v.or(layer.equal(int(i))) : v,bool(false) as N);
  const portrait: N = step(672/1024,(uv() as N).x);
  const warmth: N = smoothstep(.019,.085,c.r.sub(c.g)).mul(smoothstep(-.045,.025,c.g.sub(c.b)));
  const uncovered: N = n.a.max(c.a).oneMinus().mul(smoothstep(.19,.47,c.r));
  const skin: N = select(adult,uncovered.mul(warmth).mul(mix(float(.8),float(1),portrait)),float(0)).toVar();
  const tone: N = fract(seed.mul(91.47)).mul(.275).add(.33);
  const albedo: N = mix(rgb,rgb.mul(tone).mul(vec3(.98,1.012,1.045)).mul(c.r.mul(.29).add(.81)),skin);
  const peopleRough: N = max(n.b.max(.45),max(skin.mul(.693),select(adult,portrait.mul(.665),float(0))));
  // Trousers and skirts: dark ones mostly.
  const pick: N = fract(seed.mul(37.7)), legs: N = select(pick.lessThan(0.3), vec3(0.018, 0.019, 0.022), select(pick.lessThan(0.5), vec3(0.028, 0.04, 0.085), select(pick.lessThan(0.66), vec3(0.16, 0.16, 0.165), select(pick.lessThan(0.82), vec3(0.3, 0.235, 0.16), vec3(0.075, 0.05, 0.035)))));
  const light: N = dot(rgb, vec3(0.3, 0.59, 0.11)), folds = (own: N): N => clamp(light.div(own).pow(0.7), 0.35, 2), other: N = step(0, piece.r);
  if (car) mean = select(layer.equal(int(people.length)), vec2(car, 0.05), mean);
  // Jacket and trousers of a tailored suit are usually the same cloth.
  // Keep shoes, the shirt and the face outside both dyed regions.
  const suit: N = people.reduce((v,p,i) => p.name?.startsWith("suit_") ? v.or(layer.equal(int(i))) : v,bool(false) as N);
  // Woven wool scatters light through adjacent yarns. Lower its dye
  // contrast in linear light without repainting skin or collars.
  const wool: N = mix(piece.rgb,vec3(dot(piece.rgb,vec3(.3,.59,.11))),.26).mul(.69);
  const dye: N = select(suit,wool,piece.rgb);
  const lower: N = select(suit.and(pick.lessThan(.78)),dye.mul(.89),legs);
  m.colorNode = mix(mix(albedo, dye.mul(folds(mean.x)), n.a.mul(other)), lower.mul(folds(mean.y)), c.a.mul(other)).mul(world.wet.mul(-0.25).add(1)); m.roughnessNode = peopleRough; m.metalness = 0;
  const own = showing.on ? shown(m.colorNode) : undefined; if (own) { m.colorNode = own.tint; m.emissiveNode = select(own.is, own.tint.mul(showing.light).mul(0.12), vec3(0)); m.userData.threeRTDrawn = true; }
  let lacquered: N;
  if (car) {
    // Paint and panes shine; lenses light up at night, the red ones as well when it brakes, the outer ends to signal.
    const is: N = layer.equal(int(people.length)), p: N = positionGeometry, state: N = attribute("lamps", "vec4"), dark: N = smoothstep(0.05, 0.02, light), pane: N = dark.mul(step(0.93, p.y)), red: N = smoothstep(0.12, 0.3, rgb.r.sub(rgb.g.mul(2))), front: N = step(1.9, p.x).mul(step(0.56, p.y)).mul(step(p.y, 0.82)).mul(step(0.5, abs(p.z))).mul(n.a.oneMinus()).mul(smoothstep(0.03, 0.3, light));
    const own: N = ownFrame()(normalize(positionView)).toVar(), way: N = normalize(positionWorld.sub(cameraPosition)), facing: N = abs(dot(way, normalize(normalWorldGeometry))), noise: N = sin(p.x.mul(2.9).add(seed.mul(40))).mul(sin(p.y.mul(7.3).add(p.z.mul(2.1)))).mul(0.5).add(0.5);
    const skin = lacquer({ colour: m.colorNode as N, at: p, facing, seed, noise }), inner: N = vec3(0).toVar(); lacquered = select(is, max(n.a, pane), float(0));
    m.colorNode = mix(mix(m.colorNode as N, skin.base, select(is, n.a, float(0))), vec3(0.004), select(is, pane, float(0))); m.roughnessNode = select(is, mix(mix(n.b.max(0.2), skin.rough, n.a), float(0.008), pane), peopleRough);
    const behind: N = (Fn(() => { const g: N = vec3(0).toVar(); If(is.and(pane.greaterThan(0.02)), () => { g.assign(cabin({ kind: state.z, to: own, way, seed, sky: world.skylight, sun: world.sunlight, night: world.night }).mul(pane)); }); return g; }) as any)(); void inner;
    const side: N = step(0.5, state.y.mul(sign(p.z))), end: N = step(0.76, abs(p.z)).mul(max(red, front)).mul(side).mul(world.blink), glow: N = mix(vec3(1, 0.035, 0.02).mul(red).mul((mix as N)(float(0), float(1.6), world.night).add(state.x.mul((mix as N)(float(2), float(4.5), world.night)))).add(vec3(0.9, 0.95, 1).mul(front).mul(world.night).mul(9)), vec3(1, 0.36, 0.03).mul((mix as N)(float(4), float(7), world.night)), end);
    m.emissiveNode = select(is, glow.mul(world.lamps).add(behind), m.emissiveNode as N ?? vec3(0));
  }
  const xy: N = n.rg.mul(2).sub(1), relief: N = (normalMap as N)(vec3(n.rg, dot(xy, xy).oneMinus().max(0).sqrt().mul(0.5).add(0.5)));
  if (people.some(p => p.plain)) { m.normalNode = select(plain, normalView, relief); /* Lacquer on the shells, cloth under them. */ m.roughnessNode = select(plain, mix(float(0.72), float(0.4), smoothstep(0.08, 0.3, light)), m.roughnessNode as N); } else m.normalNode = relief;
  // The picture of a car has the hollows of its lamps in it; the sheet between them is as smooth as it was made.
  if (lacquered) m.normalNode = normalize(mix(m.normalNode as N, normalView, lacquered));
  m.emissiveNode = (m.emissiveNode as N ?? vec3(0)).add(lampless(m.colorNode as N, normalWorldGeometry));
  return m;
}
/** What the time of day and the weather change. */
export const RIDES = 24;
export const world = {
  /** 0 by day, 1 at night. */ night: uniform(0),
  /** 0 dry, 1 after rain. */ wet: uniform(0),
  /** Light inside rooms by day, relative to lamps at night. */ rooms: uniform(0.06),
  /** Radiance of a lamp of full strength. */ lamps: uniform(1),
  /** Projected light of a cabinet tube, in the same day and night spaces.
   * The third value is the share of unresolved near-field occlusion. */
  display: uniform(new THREE.Vector3(1.79,1.81,.91)),
  luster: uniform(1.34),
  showcase: uniform(new THREE.Vector3(2.84,4.46,2.13)),
  dining: uniform(new THREE.Vector3(.182,.07,1.09)),
  threshold: uniform(new THREE.Vector2(.73,.22)),
  /** The air between: what it adds where nothing else is seen, and one over the metres in which it takes two thirds. */
  /* The first is the same all round; the others turn with the angle from the sun, once to three times. */
  haze: Array.from({ length: 8 }, () => uniform(new THREE.Vector3())), thick: uniform(1 / 9000),
  /** For the air in the streets: how far down between the houses the sun reaches, in metres, and how high the eye is over the ground. */ reach: uniform(20), eye: uniform(1.7), /** 1 where the street that one stands in has no lamps that are lights of their own. */ unlit: uniform(0),
  /** How hard it rains, 0 to 1; seconds. */ rain: uniform(0), time: uniform(0),
  /** 1 while the indicators of cars are lit. */ blink: uniform(0), /** The number of the frame, 0 to 63. */ grain: uniform(0),
  soles: uniformArray(Array.from({ length: FOOT_LIMIT * 2 }, () => new THREE.Vector4()), "vec4"), walking: uniform(0, "int"),
  /** The shade that rays gather over many frames comes too late under vehicles that move. Of the nearest: middle and way, half its length and width, the height of its road, how much of it there is. */ rides: uniformArray(Array.from({ length: RIDES * 2 }, () => new THREE.Vector4()), "vec4"), riding: uniform(0, "int"),
  /** For what no ray lights: to the sun, its light, and that of the sky on level ground. */ toSun: uniform(new THREE.Vector3(0, 1, 0)), sunlight: uniform(new THREE.Color()), skylight: uniform(new THREE.Color()),
};

/** Of a place: the ground's height there, and how bright the street lamps make it, 0 to 1. */
const land: N = texture(new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGFormat, THREE.HalfFloatType)), region: N = uniform(new THREE.Vector4(0, 0, 1, 1));
export const ground = (p: N): N => land.sample(p.xz.sub(region.xy).div(region.zw)).level(0).xy;
/** Before the first picture. */
export async function loadGround(base: string): Promise<void> {
  const r = await fetch(`${base}/ground.bin`).catch(() => undefined); if (!r?.ok) return; const b = await r.arrayBuffer(), [w, h, x, z, m] = new Int32Array(b, 0, 5), t = new THREE.DataTexture(new Uint16Array(b, 20), w, h, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; land.value = t; region.value.set(x, z, w * m, h * m);
}

/** `world.haze` is given at angles from the sun over the ground that grow with this power of their number. */
export const AWAY = 1.6;
/** The light of the air just over the horizon, in a direction: at dusk it glows where the sun went down. */
export const airlight = (d: N): N => { const flat: N = normalize(d.xz.add(vec2(1e-5, 0))), c: N = clamp(dot(flat, normalize((world.toSun as N).xz.add(vec2(1e-5, 0)))), -1, 1), t: N = (acos(c) as N).div(Math.PI).pow(1 / AWAY).mul(world.haze.length - 1).toVar(); return (world.haze as N[]).map((v, i) => v.mul(max(abs(t.sub(i)).oneMinus(), 0))).reduce((a, b) => a.add(b)); };

/** How high the houses along a street are, as the air goes, and how wide that is, in metres. */
export const ROOFS = 24, LANE = 13;
/** The air between the eye and a place: its light, and in alpha its share of what is seen there. Over the roofs the sun
 *  shines on it; down in the streets most of it lies in the shade of the houses, and has the light of the sky alone. So
 *  towers go pale from the top, and the foot of a street stays dark. */
export const airTo = (P: N): N => Fn(() => {
  const way: N = P.sub(cameraPosition).toVar(), share: N = exp(length(way).mul(world.thick).negate()).oneMinus().toVar(), top: N = P.y.sub(ground(P).x), from: N = world.eye;
  const lit = (t: number): N => clamp((world.reach as N).div(max(float(ROOFS).sub(mix(from, top, t)), 0.1)), 0, 1), sunny: N = max(lit(1 / 6).add(lit(1 / 2)).add(lit(5 / 6)).div(3), max(smoothstep(0.35, 0.8, share), world.night));
  return vec4(mix((world.skylight as N).mul(/* Of the sky a third is seen from down there. */ 0.2 / Math.PI), airlight(way), sunny), share);
})();

/** A picture of how things are drawn: 1 a colour to each cluster of at most 64 triangles, 2 one to each triangle, 3 one to each size of the pieces that are streamed. Left of
 *  `at`, a share of the screen, `now`, right of it `next`. Materials that are made while it is `on` can show it. */
export const showing = { on: false, now: uniform(0), next: uniform(0), at: uniform(1), /** Light on open ground. */ light: uniform(1) };
/** 64 m, 128 m, 512 m and 2 km. */
export const SPAN_COLOURS = [[1, 0.36, 0.05], [1, 0.74, 0.18], [0.1, 0.72, 0.62], [0.3, 0.36, 1]];
/** `span`: which of the sizes it is of. */
const shown = (base: N, span?: N): { tint: N; is: N } => {
  const mode: N = select((screenUV as N).x.lessThan(showing.at), showing.next, showing.now).toVar(), cluster: N = (drawnTriangle as N).div(CLUSTER_TRIANGLES), which: N = float(select(mode.greaterThan(1.5), (drawnTriangle as N).mod(65536), cluster.mod(65536))), own: N = float((drawnInstance as N).mod(4096));
  const a: N = hash(vec3(which.mul(0.0137), own.mul(0.071), 1.7)), b: N = hash(vec3(which.mul(0.0091), own.mul(0.053), 5.1)), hue: N = vec3(0, 2 / 3, 1 / 3).add(a).fract().mul(6).sub(3).abs().sub(1).clamp(0, 1), tint: N = mix(vec3(0.75), hue, b.mul(0.3).add(0.6)).mul(b.mul(0.35).add(0.5)).pow(1.6), is: N = mode.greaterThan(0.5);
  const c = SPAN_COLOURS.map(v => vec3(v[0], v[1], v[2]) as N), sized: N = span ? select(span.lessThan(0.5), c[0], select(span.lessThan(1.5), c[1], select(span.lessThan(2.5), c[2], c[3]))).mul((hash(vec3(own.mul(0.071), 3.1, 1.7)) as N).mul(0.7).add(0.35)).pow(1.6) : vec3(0.5);
  return { tint: select(is, select(mode.greaterThan(2.5), sized, tint), base), is };
};

const Surface: N = struct({ base: "vec4", glow: "vec4", normal: "vec4" }, "Surface");
export { shown as virtualSurface };
const hash = (p: N): N => fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))).mul(43758.5453));
const metres = LAYERS.map(l => l[1]);

/** Scans that are of one stuff all over, and look alike at any size. */
const ALIKE = ["concrete", "concreteWorn", "plaster", "lithin", "granite", "wood", "soil", "gravel"] as const;
/** The share of a mirror's light that a surface as rough as asphalt keeps. */
const HOLLOW = 0.3;
/** Whether there is a leaf at a place of a face that stands for many. */
const sprays = (): N => Fn(() => {
  const p: N = positionWorld, x: N = dFdx(p).toVar(), y: N = dFdy(p).toVar(), n: N = abs(cross(x, y)).toVar(), at: N = select(n.y.greaterThan(max(n.x, n.z)), p.xz, select(n.x.greaterThan(n.z), p.zy, p.xy)).toVar(), px: N = min(length(x), length(y));
  const leaf = (k: number): N => { const g: N = at.div(0.18).add(k * 0.5), c: N = floor(g).mod(509), h: N = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3))).add(k)).mul(43758.5453)), a: N = h.x.mul(6.2832), q: N = fract(g).sub(0.5), u: N = q.x.mul(cos(a)).add(q.y.mul(sin(a))), v: N = q.y.mul(cos(a)).sub(q.x.mul(sin(a))), t: N = u.div(0.52); return abs(v).lessThan(t.mul(t).oneMinus().mul(h.y.mul(0.1).add(0.2))); };
  return leaf(0).or(leaf(1)).or(interleavedGradientNoise(screenCoordinate.xy as N).lessThan(smoothstep(0.035, 0.07, px)));
})();

/** `instanced`: a part of the kit, textured in its own space and coloured by its instance. Else a tile of the city. */
export function cityMaterial(layers: Layers, { instanced = false, leaves = false, signs, lamps = false, passing = false }: { /** What goes, or comes, over what stands in its place: an attribute `share` says of how many of its pixels there is something. */ passing?: boolean; instanced?: boolean; /** Seen from both sides. */ leaves?: boolean; signs?: THREE.DataArrayTexture; /** Cars: an attribute `lamps` says how hard each brakes, to which side it signals (-1 left, 1 right), its kind, less than 0 for none, and half its width. */ lamps?: boolean } = {}): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  if (leaves) m.side = THREE.DoubleSide;
  // Others in each frame: what puts the picture together over time makes a mixture of them.
  if (passing) { const share: N = varying(attribute("share", "float"), "vShare"); share.setInterpolation?.("flat", "either"); m.maskNode = interleavedGradientNoise((screenCoordinate.xy as N).add(world.grain.mul(5.588238))).lessThan(share); }
  // Trees outside of the cells have a tenth of the leaves, each as large as ten: near by it is a spray of small ones.
  if (leaves && !instanced && !passing) m.maskNode = sprays();
  const walls = !instanced && !leaves, surf: N = attribute("surf", "vec4"), carried: N = attribute("paint", "vec4"), rawPiece: N = instanced ? attribute("piece", "vec4") : vec4(1, 1, 1, 0) as N;
  const fittings = instanced && !leaves && !lamps;
  const profile: N = fittings ? floor(rawPiece.w.mul(0.5)) : float(0);
  const piece: N = fittings ? vec4(rawPiece.rgb, rawPiece.w.sub(profile.mul(2))) : rawPiece;
  // Not interpolated: between two layers there are others.
  const flat: N = varying(surf.a.mul(255).add(0.5).floor(), "vLayer" + (lamps ? "C" : instanced ? "I" : "T")); flat.setInterpolation?.("flat", "either");
  // A seam at a junction can meet a street on another bearing. Do not
  // interpolate their azimuths through every brick of the intersection.
  const bondAngle: N = walls ? varying(carried.a.mul(255).round(),"vPaving") : float(0);
  if (walls) bondAngle.setInterpolation?.("flat","either");
  // The numbers of a wall are one for all of it as well (facade.ts).
  const codes: N | undefined = walls ? varying(wallOf(attribute("uv", "vec2"), carried), "vWall") : undefined; codes?.setInterpolation?.("flat", "either");

  const shade = Fn(() => {
    const raw: N = int(flat.add(0.5)), tinted: N = raw.greaterThanEqual(128), id: N = raw.sub(select(tinted, 128, 0)).toVar(), facing: N = walls ? id.equal(int(FACADE)).toVar() : bool(false), paint: N = walls ? select(facing, vec4(0.9, 0, 0, 0), carried).toVar() : carried;
    const nw: N = normalize(normalWorldGeometry), view: N = normalize(cameraPosition.sub(positionWorld)), own: N | undefined = instanced && !leaves ? ownFrame()(normalize(positionView)).toVar() : undefined;
    // The face's frame: along the wall and up, or the ground's plane.
    const p: N = instanced ? positionGeometry : positionWorld, n: N = instanced ? normalize(normalGeometry) : nw;
    const flatY: N = abs(n.y).greaterThan(0.8);
    // Of sixteen directions the nearest: along a round corner the direction itself would turn with the wall, and with it
    // the place in the texture, which is the city's and kilometres from its middle.
    const sector: N = (atan as N)(n.x, n.z.add(1e-6)).div(Math.PI / 8).round().mul(Math.PI / 8).toVar();
    const across: N = instanced ? select(abs(n.x).greaterThan(abs(n.z)), vec3(0, 0, sign(n.x).negate()), vec3(sign(n.z), 0, 0)) : vec3(cos(sector), 0, sin(sector).negate());
    const T: N = select(flatY, vec3(1, 0, 0), across).toVar(), B: N = select(flatY, vec3(0, 0, -1), vec3(0, 1, 0)).toVar();
    const Tw: N = select(flatY, vec3(1, 0, 0), normalize(vec3(nw.z, 0, nw.x.negate()).add(vec3(1e-5, 0, 0)))).toVar();
    const shift: N = instanced ? vec2(piece.w.mul(7.31), piece.w.mul(3.77)) : vec2(0);
    const st: N = vec2(dot(p, T), dot(p, B)).toVar(), dx: N = dFdx(p), dy: N = dFdy(p);
    const gx: N = vec2(dot(dx, T), dot(dx, B)), gy: N = vec2(dot(dy, T), dot(dy, B));
    const tex: N = walls ? select(facing, stuff(codes), (min as N)(id, int(LAYERS.length - 1))).toVar() : (min as N)(id, int(LAYERS.length - 1)).toVar(); if (walls) paint.x.assign(select(facing.and(tex.equal(int(layer.paint))), float(0.55), paint.x));
    let size: N = float(1);
    metres.forEach((s, i) => { if (s !== 1) size = select(tex.equal(int(i)), float(s), size); });
    size = size.toVar();
    // Roads are asphalt also where something is painted on them.
    const plain: N = instanced ? id.greaterThanEqual(int(LAYERS.length)) : id.greaterThanEqual(int(LAYERS.length)).and(id.notEqual(int(MARKING))).and(facing.not());
    const q: N = st.div(size).add(shift).toVar();
    // Paving is scanned a few stones at a time. Each stone that lies there is one of those, whichever, so that nowhere the picture comes again.
    const cell: N = vec2(0).toVar(), inner: N = vec2(0.5).toVar(), dims: N = vec2(1).toVar(); if (!instanced) for (const [name, [nx, ny, bond]] of Object.entries(STONES)) If(tex.equal(int(layer[name as keyof typeof STONES])).and(flatY).and(plain.not()), () => {
      const g: N = q.mul(vec2(nx, ny)).toVar(), row: N = floor(g.y); cell.assign(vec2(floor(bond ? g.x.add(row.mod(2).mul(0.5)) : g.x), row)); inner.assign(vec2(fract(bond ? g.x.add(row.mod(2).mul(0.5)) : g.x), fract(g.y))); dims.assign(vec2(size.div(nx), size.div(ny)));
      q.addAssign(vec2(floor(hash(vec3(cell, 2.9)).mul(nx)).div(nx), floor(hash(vec3(cell, 5.7)).mul(bond ? ny / 2 : ny)).mul(bond ? 2 : 1).div(ny)));
    });
    const axis: N = vec2(1,0).toVar();
    const laid: N = walls ? tex.equal(int(layer.paverBlock)).and(flatY).and(bondAngle.greaterThan(0)) : bool(false);
    const dxMap: N = gx.div(size).toVar(), dyMap: N = gy.div(size).toVar();
    if (walls) If(laid,()=>{
      herringbone(st,bondAngle,cell,inner,q,axis,hash);
      const toLocal = (d: N) => vec2(dot(d,axis),dot(d,vec2(axis.y.negate(),axis.x))).div(size);
      dxMap.assign(toLocal(gx)); dyMap.assign(toLocal(gy));
    });
    const a: N = (texture(layers.a,q) as N).depth(tex as N).grad(dxMap,dyMap).toVar();
    const b: N = (texture(layers.b,q) as N).depth(tex).grad(dxMap,dyMap).toVar();
    if (walls) If(laid,()=>{
      const n: N = b.rg.sub(0.5).toVar();
      b.assign(vec4(axis.mul(n.x).add(vec2(axis.y.negate(),axis.x).mul(n.y)).add(0.5),b.ba));
    });
    // Bark goes round its stem: where a tree has a place in the scan of its own, that is it (kit/trees.ts).
    if (instanced && !leaves && !lamps) { const at: N = uv(), ux: N = dFdx(at).toVar(), uy: N = dFdy(at).toVar(), barked: N = tex.equal(int(layer.bark)).or(tex.greaterThanEqual(int(layer.barkZelkova)).and(tex.lessThanEqual(int(layer.barkCherry)))).and(abs(at.y).greaterThan(0.002)); If(barked, () => {
      a.assign((texture(layers.a, at) as N).depth(tex as N).grad(ux, uy)); b.assign((texture(layers.b, at) as N).depth(tex as N).grad(ux, uy)); T.assign(normalize(vec3(n.z, 0, n.x.negate()).add(vec3(1e-5, 0, 0)))); B.assign(cross(n, T));
    }); }
    // Closer than the scan is sharp, a surface has the grain of its own material once more, five times as fine.
    if (!leaves) { const at: N = uv(), ux: N = dFdx(at).toVar(), uy: N = dFdy(at).toVar(), barked: N = instanced && !lamps ? tex.equal(int(layer.bark)).or(tex.greaterThanEqual(int(layer.barkZelkova)).and(tex.lessThanEqual(int(layer.barkCherry)))).and(abs(at.y).greaterThan(0.002)) : bool(false), span: N = select(barked, max(abs(ux.x).add(abs(uy.x)), abs(ux.y).add(abs(uy.y))), max(abs(gx.x).add(abs(gy.x)), abs(gx.y).add(abs(gy.y))).div(size)).mul(1024).toVar(), close: N = smoothstep(1.1, 0.3, span).toVar();
      If(close.greaterThan(0.01).and(plain.not()).and(tex.notEqual(int(layer.paint))).and(tex.notEqual(int(layer.metal))), () => {
        const own: N = barked.or(ALIKE.reduce((o: N, n) => o.or(tex.equal(int(layer[n]))), bool(false) as N)).toVar(), F = 5, kind: N = select(own, tex, int(layer.concreteWorn)), where: N = select(barked, at.mul(F), q.mul(size.mul(F / 3))).toVar(), wx: N = select(barked, ux.mul(F), gx.mul(F / 3)), wy: N = select(barked, uy.mul(F), gy.mul(F / 3));
        const c: N = dot((texture(layers.a, where) as N).depth(kind).grad(wx, wy).rgb, vec3(0.3, 0.6, 0.1)).toVar(), d: N = (texture(layers.b, where) as N).depth(kind).grad(wx, wy).rg.toVar();
        a.rgb.mulAssign(mix(float(1), clamp(c.mul(2), 0.5, 1.5), close.mul(select(barked, float(0.75), float(0.5))))); b.assign(vec4(b.rg.add(d.sub(0.5).mul(close).mul(select(barked, float(1.1), float(0.6)))).clamp(0, 1), b.ba));
      }); }
    // Stains that one knows again a few metres on give a wall away. Where a texture has some, patches of it as large as a door
    // come from other places of it each, and go over into one another (I. Quilez, "Texture repetition", 2017).
    if (!instanced) If(tex.equal(int(layer.concreteWorn)).or(tex.equal(int(layer.plaster))), () => {
      const field: N = (texture(layers.a, st.div(11.7).add(0.61)) as N).depth(int(layer.sheet)).level(3).a.mul(17).toVar(), k: N = floor(field), f: N = field.sub(k), place = (i: N): N => q.add(vec2(hash(vec3(i, 3.1, 7.7)), hash(vec3(i, 9.2, 1.3)))), other = (from: any, i: N): N => (texture(from, place(i)) as N).depth(tex).grad(gx.div(size), gy.div(size));
      const a0: N = other(layers.a, k).toVar(), a1: N = other(layers.a, k.add(1)).toVar(), over: N = smoothstep(0.25, 0.75, f.sub(dot(a0.rgb.sub(a1.rgb), vec3(0.12)))).toVar(); a.assign(mix(a0, a1, over)); b.assign(mix(other(layers.b, k), other(layers.b, k.add(1)), over));
    });
    // Cladding in panels: how large they are and where one begins is packed in the texture coordinates (city/facade.ts), the same
    // all over a wall. Each is a little lighter or darker than the next and not quite in one plane with it.
    const joint: N = float(0).toVar(), panel: N = vec4(0).toVar();
    if (!instanced) { const packed: N = (uv() as N).mul(32767 / 4).add(32768.5).floor().toVar(); If((abs(packed.x.sub(32768)) as N).greaterThan(0.5).and(plain.not()).and(flatY.not()).and(facing.not()), () => {
      const sized: N = floor(packed.div(64)), dim: N = sized.div(160).toVar(), local: N = positionGeometry, c: N = vec2(dot(local.xz, normalize(vec2(nw.z, nw.x.negate()))), local.y).div(dim).sub(packed.sub(sized.mul(64)).div(64)).toVar(), at: N = floor(c), away: N = (float(0.5) as N).sub(abs(fract(c).sub(0.5))).mul(dim), foot: N = vec2(abs(gx.x).add(abs(gy.x)), abs(gx.y).add(abs(gy.y))).max(1e-4).toVar(), J = 0.0065;
      const line: N = clamp(vec2(J).sub(away).div(foot).add(0.5), 0, 1).mul(min(vec2(2 * J).div(foot), 1)), seen: N = smoothstep(0.6, 0.15, max(foot.x.div(dim.x), foot.y.div(dim.y)));
      joint.assign(max(line.x, line.y)); panel.assign(vec4(vec3(hash(vec3(at, dim.x)), hash(vec3(at, dim.x.add(3.1))), hash(vec3(at, dim.x.add(7.7)))).sub(0.5), 1).mul(seen));
      // What gathers in a joint runs out of it over the panel below.
      panel.w.assign(smoothstep(0.45, 0, (fract(c.y).oneMinus()).mul(dim.y)).mul(seen));
    }); }
    // Slow variation over metres: weather, not material.
    const slow: N = (texture(layers.a, st.div(7.3).add(shift)) as N).depth(int(layer.sheet)).grad(gx.div(7.3), gy.div(7.3)).a.toVar();
    const wide: N = (texture(layers.a, vec2(st.x.div(1.9), st.y.div(23)).add(shift)) as N).depth(int(layer.sheet)).grad(vec2(gx.x.div(1.9), gx.y.div(23)), vec2(gy.x.div(1.9), gy.y.div(23))).a.toVar();

    // From house to house and along a street: tens of metres.
    const vast: N = (texture(layers.a, st.div(41).add(0.37)) as N).depth(int(layer.sheet)).grad(gx.div(41), gy.div(41)).a.toVar();

    const turned = (v: N): N => vec2(v.x.mul(0.8).sub(v.y.mul(0.6)), v.x.mul(0.6).add(v.y.mul(0.8))), over = (l: number, S: number): N => (texture(layers.a, turned(st).div(S)) as N).depth(int(l)).grad(turned(gx).div(S), turned(gy).div(S));
    // Roads, and what is painted on them.
    const paintOn: N = id.equal(int(MARKING)), tarred: N = instanced ? bool(false) : flatY.and(tex.equal(int(layer.asphalt)).or(tex.equal(int(layer.asphaltWorn))).or(paintOn)), lateral: N = instanced ? vec2(0) : vec2(dFdx(paint.a), dFdy(paint.a));

    const tint: N = surf.rgb.pow(2.2).toVar();
    if (instanced) tint.assign(select(tinted, tint.mul(piece.rgb), tint));
    // The scan of worn concrete has rust on it, too much of it for a whole lane.
    a.assign(select(tex.equal(int(layer.concreteWorn)), vec4(mix(vec3(0.5), vec3(dot(a.rgb, vec3(0.3, 0.6, 0.1))), 0.27), mix(float(0.5), a.a, 0.6)), a));
    // Of a part's things the ones with plaster's paint are cloth: threads, too fine to be seen from two steps away, and no stone.
    if (instanced) { const cloth: N = tex.equal(int(layer.plaster)).toVar(), near: N = smoothstep(0.0016, 0.0005, abs(gx.x).add(abs(gy.y))), thread: N = sin(st.x.mul(3900)).mul(sin(st.y.mul(3900))).mul(near).mul(0.06); a.assign(select(cloth, vec4(vec3(thread.add(0.5)), 0.5), a)); b.assign(select(cloth, vec4(0.5, 0.5, 0.95, 1), b)); }
    // So has the scan of paint: one patch, that comes back every metre.
    a.rgb.assign(select(tex.equal(int(layer.paint)), mix(vec3(dot(a.rgb, vec3(0.3, 0.6, 0.1)).max(0.42)), a.rgb, 0.25), a.rgb));
    // The dirt of a crease is as wide as a finger. In a mesh with few triangles it runs as far as the next corner: how fast it falls
    // off says how far the crease is, and so how much of it there is here. Where it stays the same there is no crease, but a hollow.
    const steep: N = instanced ? max(abs(dFdx(paint.g)).div(length(dx).add(1e-6)), abs(dFdy(paint.g)).div(length(dy).add(1e-6))) : float(0), crease: N = instanced ? select(steep.lessThan(0.35), paint.g, min(paint.g, exp(paint.g.oneMinus().div(steep).mul(-45)))) : select(paintOn, float(0), paint.g);
    // What stands is dirty at its foot.
    const footed: N = instanced && !leaves && !lamps ? smoothstep(0.28, 0, positionGeometry.y).mul(step(-0.02, positionGeometry.y)).mul(abs(n.y).oneMinus()).mul(0.4) : float(0);
    // On paving the soil pass stores the canopy footprint in blue and
    // polishes red along the way through each door. Neither is an edge.
    const paving: N = flatY.and(tex.equal(int(layer.paverSlab)).or(tex.equal(int(layer.paverBlock))).or(tex.equal(int(layer.stonePave))));
    const walkway: N = instanced ? bool(false) : paving.and(plain.not()).and(nw.y.greaterThan(0.93));
    const shelter: N = select(walkway, paint.b, float(0));
    const polish: N = select(walkway, smoothstep(0.82, 0.53, paint.r), float(0));
    const cavity: N = clamp(crease.add(footed), 0, 1), edge: N = select(walkway, float(0), paint.b), metalLayer: N = tex.equal(int(layer.metal)).or(tex.equal(int(layer.paint)));
    // Of a casting, a cabinet, a car's door and a mirror, the smoother one has less of the grain that was scanned. Coats of paint fill it.
    const grain: N = select(plain, float(0), select(metalLayer, smoothstep(0.2, 0.5, paint.r).mul(select(tex.equal(int(layer.paint)), float(0.45), float(1))), /* Sprayed render is fine-grained: what its scan has of it is lit from the side. */ select(tex.equal(int(layer.lithin)), float(0.35), float(1)))).toVar();
    const base: N = select(plain, tint, tint.mul(mix(vec3(1), a.rgb.mul(a.rgb).mul(4), grain.mul(0.75).add(0.25)))).toVar();
    // The block scan includes the shadow of a deep joint. Reduce it
    // along the edges before applying the sand in the interlocking joint.
    if (walls) If(laid,()=>{
      const margin: N = min(min(inner.x,inner.x.oneMinus()).mul(2),min(inner.y,inner.y.oneMinus()));
      const atEdge: N = smoothstep(0.14,0.022,margin);
      base.assign(mix(base,tint,atEdge.mul(0.53)));
    });
    // Paving has been trodden for years; the scans are of new stones.
    base.mulAssign(select(laid,vec3(0.68,0.72,0.64),select(paving, vec3(0.43, 0.426, 0.418), vec3(1))));
    const rough: N = select(plain, paint.r, select(metalLayer, paint.r.mul(b.b.mul(0.7).add(0.62)), b.b.mul(paint.r.mul(0.5).add(0.55)))).toVar();
    rough.assign(select(paving, rough.max(polish.mul(-0.24).add(0.8)), rough));
    const aggregate: N = vec4(0.5, 1, 0, 0).toVar();
    if (!instanced) If(tarred, () => { const road = asphalt({ layers, st, gx, gy, tint: select(paintOn, vec3(0.08, 0.0795, 0.0785), tint), paint, step: lateral, slow, vast }); base.assign(road.base); rough.assign(road.rough); b.assign(road.relief); aggregate.assign(road.aggregate); });
    const metal: N = select(metalLayer.and(plain.not()), paint.a, float(0)).toVar();
    // Dirt settles in cavities and runs down walls; edges are rubbed bright.
    /* On level ground it is the direction of its joints that is kept there. */ const /* Kerbstones say that they are ones: what soils the foot of a house does not stand there, since every rain and every tyre rubs them. */ stone: N = instanced ? bool(false) : flatY.not().and(paint.a.greaterThan(0.997)).and(tex.equal(int(layer.concrete))), clean: N = base.toVar(), drip: N = select(metalLayer.or(plain).or(flatY).or(stone), float(0), paint.a).toVar(), cast: N = instanced ? bool(false) : flatY.and(tex.equal(int(layer.concreteWorn))).and(plain.not()).and(paint.a.greaterThan(0.002));
    const run: N = smoothstep(0.35, 0.75, wide).mul(select(flatY, float(0), float(1)));
    // Streaks as wide as a hand and as a finger: one pattern drawn out along the way that water takes.
    const thin: N = instanced ? wide : (texture(layers.a, vec2(st.x.div(1.05), st.y.div(14))) as N).depth(int(layer.concreteWorn)).grad(vec2(gx.x.div(1.05), gx.y.div(14)), vec2(gy.x.div(1.05), gy.y.div(14))).a.oneMinus().toVar();
    const streak: N = smoothstep(0.42, 0.68, wide.mul(0.45).add(thin.mul(0.55))).toVar();
    /* Water does not fade away: it goes on in fewer and thinner lines the further it is from where it came. */ const reached = (from: N): N => smoothstep(0, 0.16, thin.mul(0.8).add(wide.mul(0.2)).add(from).sub(0.92)), sides: N = instanced ? bool(false) : flatY.not();
    const grime: N = clamp(cavity.mul(1.25).mul(slow.mul(0.9).add(0.45)).mul(select(sides, reached(cavity.mul(0.9)).mul(0.85).add(0.32), float(1))).add(run.mul(vast.mul(0.4).add(0.08)).mul(select(metalLayer, float(0.3), float(1)))).add(select(sides, reached(drip.mul(0.8)).mul(drip.mul(0.6).add(0.45)).mul(step(0.004, drip)), drip.mul(streak.mul(1.15).add(0.12)))), 0, leaves ? 0 : 1).toVar();
    // Rain washes leaves. Light goes through them as well as back: from either side one shows about as much of both.
    if (leaves) base.assign(mix(vec3(dot(base, vec3(0.25, 0.68, 0.07))), base, 1.12).max(0.002).mul(vec3(1.24, 1.16, 1.02)));
    base.mulAssign(mix(vec3(1), vec3(0.46, 0.42, 0.37), grime.mul(select(plain, float(0), float(0.85)))));
    // On the ground dirt is damp and holds together: it ends in an edge that follows the grain, dark by the wall, thin further out.
    if (!instanced) { const caked: N = smoothstep(0.3, 0.75, cavity.add(a.a.sub(0.5).mul(0.55)).add(thin.sub(0.5).mul(0.3))).mul(select(flatY.and(plain.not()), float(1), float(0.5))); base.mulAssign(mix(vec3(1), vec3(0.5, 0.47, 0.43), caked)); }
    const damp: N = float(0).toVar();
    if (!instanced) { const laid: N = select(tex.equal(int(layer.granite)).or(metalLayer).or(tex.equal(int(layer.concrete))), float(0.2), float(0.05)); base.mulAssign(panel.x.mul(laid).add(1).mul(panel.w.mul(streak).mul(-0.22).add(1)));
      If(sides.and(plain.not()).and(metalLayer.not()).and(stone.not()), () => {
        const high: N = positionWorld.y.sub(ground(positionWorld).x);
        weathered({ layers, st, gx, gy, base, rough, high, south: nw.z, cavity, lip: panel.w, streak, damp });
        If(tex.equal(int(layer.tile45)).or(tex.equal(int(layer.tile45x95))), () => {
          mosaic({ st, gx, gy, base, rough, damp, streak, panel, hash, square: tex.equal(int(layer.tile45)) });
        });
      });
      base.assign(mix(base, base.mul(0.22), joint));
    }
    if (!instanced) base.assign(mix(base, clean.mul(slow.mul(0.3).add(0.8)), select(stone, float(0.8), float(0))));
    const indoor: N = fittings ? profile.greaterThan(0).and(profile.lessThanEqual(fixture.room)).or(profile.greaterThanEqual(fixture.dining)).or(id.equal(int(INDOOR))) : id.equal(int(INDOOR)); base.mulAssign(select(indoor, float(1), slow.mul(select(flatY, float(0.07), float(0.26))).add(select(flatY, float(0.95), float(0.87))))); if (!instanced) base.mulAssign(select(indoor, float(1), vast.mul(select(flatY, float(0.24), float(0.36))).add(select(flatY, float(0.85), float(0.82)))));
    // Streets as they are used. An old surface has paled and cracked, a newer one is dark; between them lie metres. Water leaves
    // blots where it stands, cracks are poured full of tar, slabs differ from one to the next, and now and then one is new.
    const tilt: N = vec2(0).toVar();
    if (!instanced) {
      const blocks: N = tex.equal(int(layer.paverBlock)), paved: N = tex.equal(int(layer.paverSlab)).or(blocks).or(tex.equal(int(layer.stonePave)));
      If(flatY.and(plain.not()).and(paved.or(cast)), () => {
        const px: N = max(abs(gx.x).add(abs(gx.y)), abs(gy.x).add(abs(gy.y))).max(1e-5).toVar(), spot = (S: number, share: number, r0: number, r1: number, salt: number, ragged: number): N => { const c: N = st.div(S).toVar(), k: N = floor(c).toVar(), one: N = hash(vec3(k, salt)), two: N = hash(vec3(k, salt + 2.3)), three: N = hash(vec3(k, salt + 4.1)), r: N = three.mul(three).mul(r1 - r0).add(r0), d: N = length(fract(c).sub(vec2(one, two).mul(0.6).add(0.2))).mul(S).mul(a.a.sub(0.5).mul(ragged).add(1)); return clamp(r.sub(d).div(px.max(r.mul(0.18))).add(0.5), 0, 1).mul(clamp(r.mul(2).div(px), 0, 1)).mul(step(hash(vec3(k, salt + 7.7)), share)) as N; };
        const patchy: N = smoothstep(0.5, 0.8, slow).toVar(), broad: N = smoothstep(0.5, 0.8, vast).toVar(), blot: N = smoothstep(0.36, 0.2, over(layer.concreteWorn, 5.3).a).toVar();
        // Concrete cast on the spot, in fields of a few metres: a joint is sawn between them, water stands along it, and here and there one has cracked.
        If(cast, () => {
          const w: N = paint.a.mul(255).sub(1).div(253).mul(Math.PI / 2).toVar(), cs: N = w.cos().toVar(), sn: N = w.sin().toVar(), F = 2.7, r: N = vec2(st.x.mul(cs).add(st.y.mul(sn)), st.y.mul(cs).sub(st.x.mul(sn))).div(F).toVar(), at: N = floor(r).toVar(), away: N = (float(0.5) as N).sub(abs(fract(r).sub(0.5))).mul(F).toVar(), gap: N = min(away.x, away.y).toVar();
          const seen: N = smoothstep(0.6, 0.1, px.div(F)), one: N = hash(vec3(at, 4.3)), line: N = clamp((float(0.005) as N).sub(gap).div(px).add(0.5), 0, 1).mul(min(px.reciprocal().mul(0.01), 1)), damp: N = smoothstep(0.24, 0, gap.add(slow.sub(0.5).mul(0.5))).mul(0.16);
          base.mulAssign(one.sub(0.5).mul(0.17).add(step(0.93, hash(vec3(at, 8.9))).mul(0.12)).mul(seen).add(0.9).mul(mix(vec3(0.86, 0.845, 0.82), vec3(1.08), patchy.mul(0.55).add(broad.mul(0.45)))).mul(damp.add(blot.mul(0.16)).oneMinus()));
          const torn: N = smoothstep(0.62, 0.8, hash(vec3(at, 2.2)).mul(0.6).add(slow.mul(0.5))), crack: N = smoothstep(0.33, 0.17, (over(layer.asphaltWorn, 3.4) as N).g).mul(torn);
          base.mulAssign(max(line.mul(0.72), crack.mul(0.6)).oneMinus()); rough.assign(rough.max(0.85));
        }).Else(() => {
          const at: N = cell, seen: N = smoothstep(0.7, 0.15, px.mul(4).div(size));
          // Where the ground was opened for a pipe the stones were laid again, some of them new; and none lies quite level any more.
          const dug: N = st.div(vec2(6.7, 5.1)).toVar(), hole: N = floor(dug).toVar(), size2: N = vec2(hash(vec3(hole, 21.7)), hash(vec3(hole, 27.1))).mul(0.3).add(0.1).toVar(), within: N = abs(fract(dug).sub(0.5).add(vec2(hash(vec3(hole, 31.9)), hash(vec3(hole, 37.3))).sub(0.5).mul(0.3))).sub(size2.mul(0.5)).toVar(), again: N = step(max(within.x, within.y), 0).mul(step(0.62, hash(vec3(hole, 13.7)))).toVar();
          base.mulAssign(again.mul(hash(vec3(hole, 41.3)).sub(0.42).mul(0.3).add(step(0.72, hash(vec3(at, 17.9))).mul(0.12))).mul(seen).add(1));
          tilt.assign(vec2(hash(vec3(at, 43.7)), hash(vec3(at, 47.9))).sub(0.5).mul(again.mul(0.03).add(0.028)).mul(seen)); rough.assign(rough.sub(hash(vec3(at, 53.3)).mul(0.14).mul(seen)));
          trodden({ interlock:laid, layers, hash, st, gx, gy, px, cell, inner, dims, grain: a.a, base, rough });
          base.mulAssign(mix(vec3(0.95, 0.94, 0.925), vec3(1.0), patchy.mul(0.6).add(broad.mul(0.4)))); base.mulAssign(blot.mul(-0.07).add(1));
        });
        const gum: N = max(spot(0.43, 0.5, 0.009, 0.026, 3.1, 0.5), spot(0.71, 0.45, 0.01, 0.022, 11.7, 0.5)).mul(0.5), spill: N = max(spot(2.9, 0.34, 0.1, 0.42, 23.9, 1.6), spot(1.7, 0.2, 0.05, 0.2, 31.3, 1.8)).mul(select(cast, float(0.26), float(0.05)));
        base.mulAssign(gum.add(spill).clamp(0, 0.6).oneMinus()); rough.assign(mix(rough, float(0.6), gum));
      });
      If(flatY.and(indoor.not()).and(paved.or(cast).or(tarred)), () => { mottled({ layers, st, gx, gy, base, rough, much: select(tarred, float(0.1), float(0.16)) }); const sun: N = world.toSun; litter({ layers, hash, st, gx, gy, px: max(abs(gx.x).add(abs(gx.y)), abs(gy.x).add(abs(gy.y))).max(1e-5), base, rough, share: select(tarred, float(0.35), float(1)), sun: vec2(sun.x, sun.z.negate()).div(max(sun.y, 0.25)) }); });
    }
    if (!leaves && !lamps) If(tex.equal(int(layer.paint)).and(plain.not()).and(indoor.not()).and(paint.r.greaterThan(0.19)), () => { const w = worn({ layers, st, gx, gy, high: positionWorld.y.sub(ground(positionWorld).x), up: nw.y, age: instanced ? fract(piece.w.mul(37.1)) : vast, edge, cavity, base, rough }); base.assign(w.base); rough.assign(w.rough); metal.mulAssign(w.bare.oneMinus()); });
    base.assign(mix(base, base.mul(1.35).add(0.015), edge.mul(select(plain, float(0), float(0.35))).mul(smoothstep(0.4, 0.8, a.a))));
    rough.assign(mix(rough, 0.92, grime.mul(0.55))); metal.mulAssign(grime.mul(-0.5).add(1));
    const normal: N = normalize(Tw.mul(b.r.mul(2).sub(1)).add(select(flatY, vec3(0, 0, -1), vec3(0, 1, 0)).mul(b.g.mul(2).sub(1))).mul(grain).add(nw).add(vec3(tilt.x, 0, tilt.y))).toVar();
    if (!instanced) { normal.assign(normalize(normal.add(Tw.mul(panel.y).add(vec3(0, 1, 0).mul(panel.z)).mul(select(metalLayer, float(0.03), float(0.008)))))); rough.assign(mix(rough, 0.95, joint)); }
    const ao: N = select(plain, float(1), b.a).mul(cavity.mul(-0.35).add(1)).toVar(), glow: N = vec3(0).toVar();

    // Cars: what is painted smoother than anything else is lacquer, and the smoothest is their glass.
    if (own) If(tex.equal(int(layer.paint)).and(plain.not()).and(paint.r.lessThan(0.19)), () => {
      const kind: N | undefined = lamps ? attribute("lamps", "vec4").z : undefined; normal.assign(nw); ao.assign(1);
      If(paint.r.lessThan(0.08).and(kind ? kind.greaterThan(-0.5) : bool(true)), () => { base.assign(vec3(0.004)); rough.assign(0.008); glow.assign(cabin({ kind, to: own, way: view.negate(), seed: piece.w, sky: world.skylight, sun: world.sunlight, night: world.night })); }).Else(() => {
        const skin = lacquer({ colour: tint, at: positionGeometry, facing: abs(dot(view, nw)), seed: piece.w, noise: slow }); base.assign(skin.base.mul(cavity.mul(-0.6).add(1))); rough.assign(skin.rough.max(/* A coat of lacquer is no mirror: it is rippled like the skin of an orange. What is drawn of a car is flat pieces, and a mirror shows each of them. */ can.rays ? 0.045 : 0.19).max(paint.r.sub(0.17).max(0)).max(/* Drops stand on it, and what it mirrors comes apart in them. */ world.wet.mul(slow.mul(0.1).add(0.17))));
      });
    });
    // Walls seen from far off, and from near where no cell was baked.
    const pane: Pane | undefined = walls ? { at: vec2(0).toVar(), seed: float(0).toVar(), habit: float(0).toVar(), common: float(0).toVar(), single: float(0).toVar(), make: float(0).toVar(), lit: float(-1).toVar(), warmth: vec3(1).toVar() } : undefined, bare = { codes, hash, nw, Tw, view, tint, slow, night: world.night, lamps: world.lamps, toSun: world.toSun, base, rough, metal, ao, glow, normal, id, pane: pane!, ground: walls ? (ground(positionWorld) as N).x : float(0), far: length(cameraPosition.sub(positionWorld)), mean: { base: vec3(0).toVar(), rough: float(1).toVar(), metal: float(0).toVar(), ao: float(1).toVar(), glow: vec3(0).toVar(), much: float(0).toVar() } };
    if (walls) If(facing, () => facade(bare));
    If(id.equal(int(GLASS)).or(id.equal(int(SHOPGLASS))), () => {
      // A room behind the pane, met by the line of sight: floor, ceiling, walls, back; a curtain drawn part of the way.
      const shop: N = id.equal(int(SHOPGLASS)), into: N = vec3(dot(view, Tw), view.y, max(dot(view, nw), 0.05)).negate().toVar();
      const known: N = walls ? facing : bool(false), seed: N = instanced ? piece.w : walls ? select(known, pane!.seed, paint.a) : paint.a, grand: N = surf.r.greaterThan(0.5).and(shop.not()).and(known.not()), W: N = select(shop, float(5.2), float(3.4)), H: N = select(shop, float(3.0), select(grand, float(3.75), float(2.6))), D: N = select(shop, float(7), float(4.2));
      // Where on the pane: a part of the kit knows it, others carry it as a texture coordinate; the great glass walls of landmarks know nothing.
      const packs: N = instanced ? vec2(0) : walls ? select(known, pane!.at, uv()) : uv() as N, loose: N = instanced ? bool(false) : abs(packs.x).add(abs(packs.y)).lessThan(1e-5).and(known.not()), on: N = (instanced ? st : select(loose, vec2(fract(st.x.div(1.4)).sub(0.5).mul(1.4), fract(positionWorld.y.div(3.2)).mul(2.6).sub(0.85)), packs)).toVar();
      // Who sits there (city/behind.ts): the habit, what all panes of theirs have in common, and what each has of its own.
      const bits: N = instanced ? floor(piece.w.mul(65535).add(0.5)) : floor(paint.a.mul(255).add(0.5)), habit: N = (instanced ? floor(bits.div(4096)) : walls ? select(known, pane!.habit, floor(bits.div(16))) : floor(bits.div(16))).toVar(), common: N = instanced ? floor(bits.div(256)).mod(16).div(15) : walls ? select(known, pane!.common, paint.g) : paint.g, single: N = instanced ? bits.mod(256).sub(16).div(208) : walls ? select(known, pane!.single, bits.mod(16).sub(0.5).div(14)) : bits.mod(16).sub(0.5).div(14), is = (...h: Habit[]): N => h.map(n => abs(habit.sub(HABITS.indexOf(n))).lessThan(0.5) as N).reduce((x, y) => x.or(y));
      const u: N = select(loose, fract(st.x.div(W)).sub(0.5).mul(W), on.x.add(hash(vec3(seed, 2.9, 6.1)).sub(0.5).mul(1.2))), v: N = on.y.add(select(shop, float(0.1), select(grand, float(0), float(0.85))));
      const s: N = hash(vec3(seed, 0.37, 1.7)), s2: N = hash(vec3(seed, 5.1, 0.3)), s3: N = hash(vec3(seed, 9.7, 4.1));
      const tx: N = select(into.x.greaterThan(0), W.mul(0.5).sub(u), W.mul(-0.5).sub(u)).div(into.x.add(1e-4)), ty: N = select(into.y.greaterThan(0), H.sub(v), v.negate()).div(into.y.add(1e-4)), tz: N = D.negate().div(into.z);
      const t: N = max(min(tx, min(ty, tz)), 0).toVar(), hit: N = vec3(u, v, 0).add(into.mul(t)).toVar();
      const wall: N = mix(vec3(0.62, 0.58, 0.5), vec3(0.72, 0.74, 0.74), s), side: N = tx.lessThan(min(ty, tz)), deep: N = tz.lessThan(min(tx, ty));
      // What stands along the walls, a piece to each 0.9 m: shelves of books, cupboards, or a picture. Small things fade into
      // their mean before they are smaller than a pixel.
      const along: N = select(side, hit.z, hit.x), unit: N = floor(along.div(0.9)), across: N = abs(fract(along.div(0.9)).sub(0.5)).mul(0.9), kind: N = hash(vec3(unit, seed.mul(31), select(side, float(3), float(8)))), sharp: N = clamp(float(1.6).sub(length(positionWorld.sub(cameraPosition)).add(t).div(16)), 0, 1);
      const timber: N = mix(mix(vec3(0.13, 0.075, 0.045), vec3(0.5, 0.36, 0.23), s2), mix(vec3(0.3), vec3(0.66, 0.65, 0.62), s), step(0.55, s3)).toVar();
      const row: N = floor(hit.y.div(0.36)), high: N = hit.y.sub(row.mul(0.36)), spine: N = floor(along.div(0.047)), one: N = hash(vec3(spine, row, seed.mul(17))), hues = (h: N): N => cos(vec3(0, 1.5, 3.1).add(h.mul(41))).mul(0.09).add(vec3(0.3, 0.26, 0.22)), hue: N = hues(one).mul(fract(one.mul(13)).mul(1.5).add(0.2));
      const board: N = max(step(high, 0.024), step(0.43, across)), book: N = step(high, fract(one.mul(7)).mul(0.1).add(0.215)).mul(step(0.12, one)), books: N = mix(mix(timber.mul(0.16), hue.mul(select(fract(along.div(0.047)).lessThan(0.1), float(0.45), float(1))), book), timber, board);
      const shelves: N = mix(mix(vec3(0.2, 0.17, 0.15), timber, 0.3), books, sharp);
      const line: N = max(step(across, 0.004), step(0.445, across)), pull: N = step(abs(across.sub(0.035)), 0.007).mul(step(abs(hit.y.sub(0.72)), 0.06)), cupboard: N = timber.mul(line.mul(sharp).mul(-0.75).add(1)).mul(select(hit.y.lessThan(0.07), float(0.25), float(1))).add(pull.mul(sharp).mul(0.35));
      const art: N = step(across, 0.25).mul(step(abs(hit.y.sub(1.55)), 0.18)), paper: N = step(across, 0.232).mul(step(abs(hit.y.sub(1.55)), 0.162)), hung: N = mix(vec3(0.06), mix(vec3(0.7, 0.66, 0.58), hues(kind.mul(3)).mul(1.5), step(abs(hit.y.sub(1.5)).add(across), fract(kind.mul(29)).mul(0.2).add(0.06))), paper);
      const shelved: N = step(kind, 0.36).mul(step(hit.y, 1.86)), low: N = step(0.36, kind).mul(step(kind, 0.72)), closed: N = low.mul(step(hit.y, select(fract(kind.mul(11)).lessThan(0.4), float(1.88), float(0.92))));
      const bare: N = mix(wall, hung, art.mul(step(0.6, kind)));
      const furnished: N = mix(mix(bare, cupboard, closed), shelves, shelved).mul(smoothstep(-0.25, 0.6, hit.y).mul(0.4).add(0.6)).toVar();
      // A row of desks in the middle of the room, with screens on them.
      const reach: N = float(1.7).div(into.z.negate()), at: N = vec2(u, v).add(into.xy.mul(reach)), place: N = floor(at.x.div(1.25)), px: N = fract(at.x.div(1.25)).sub(0.5).mul(1.25), who: N = hash(vec3(place, seed.mul(53), 2));
      const top: N = step(abs(at.y.sub(0.71)), 0.018), leg: N = step(abs(abs(px).sub(0.56)), 0.018).mul(step(at.y, 0.71)), screen: N = step(abs(px.sub(who.sub(0.5).mul(0.3))), 0.27).mul(step(abs(at.y.sub(1.02)), 0.165)).mul(step(0.3, who)), stand: N = step(abs(px.sub(who.sub(0.5).mul(0.3))), 0.03).mul(step(abs(at.y.sub(0.8)), 0.09)).mul(step(0.3, who)), chair: N = step(length(vec2(px.sub(0.08), at.y.sub(0.78)).div(vec2(0.22, 0.26))).pow(1.5), 1).mul(step(who, 0.62));
      const desk: N = max(max(top, leg), max(screen, max(stand, chair))).mul(step(reach, t)).mul(step(abs(at.x), W.mul(0.5))).mul(step(0.4, s3)).mul(select(shop, float(0), float(1)));
      const thing: N = select(max(screen, max(stand, chair)).greaterThan(0.5), vec3(0.035, 0.037, 0.042), timber.mul(0.9));
      const inside: N = select(side.or(deep), furnished, select(into.y.greaterThan(0), vec3(0.85), mix(vec3(0.34, 0.24, 0.16), vec3(0.4), s2))).toVar(); inside.assign(mix(inside, thing, desk));
      // An empty room: walls, and a floor of bare concrete or new boards.
      If(is("empty").and(shop.not()), () => { inside.assign(select(side.or(deep), vec3(0.76, 0.75, 0.72), select(into.y.greaterThan(0), vec3(0.85), mix(vec3(0.42, 0.41, 0.39), vec3(0.5, 0.37, 0.24), step(0.5, common))))); });
      const lampAt: N = length(vec3(hit.x, hit.y.sub(H), hit.z.add(D.mul(0.45)))), fall: N = float(1).div(lampAt.mul(lampAt).mul(0.55).add(0.55));
      const tube: N = select(into.y.greaterThan(0).and(side.or(deep).not()), step(abs(hit.x), 0.6).mul(step(abs(hit.z.add(D.mul(0.45))), 0.09)), float(0));
      const burning: N = (world.lamps as N).mul(mix(float(ROOM_DAY), float(1), world.night)).toVar(); const lit: N = select(shop, step(0.12, s2), step(mix(float(0.75), float(0.56), world.night), s2)).toVar(), warmth: N = select(shop, mix(vec3(1, 0.86, 0.68), vec3(0.92, 0.97, 1), s3), mix(vec3(1, 0.78, 0.52), vec3(0.95, 0.98, 1), step(0.45, s3))).toVar();
      // Who works has the lamps on, on the whole floor; an empty room is dark.
      lit.assign(select(shop, lit, select(is("lit", "dine"), float(1), select(is("empty", "dark"), float(0), max(lit, step(mix(float(0.45), float(0.62), world.night), common).mul(step(single, 0.8)))))));
      lit.mulAssign(select(shop, float(1), mix(float(0.12), float(0.62), fract(s3.mul(17)).pow(1.6)))); warmth.assign(select(is("dine").and(shop.not()), vec3(1, 0.74, 0.46), warmth)); if (walls) { lit.assign(select(known, pane!.lit.mul(0.62), lit)); warmth.assign(select(known, pane!.warmth, warmth)); }
      // By day a room has the light of its window: a quarter of the sky's on what is next to it, a fiftieth at the back.
      const heaven: N = mix(vec3(dot(world.skylight as N, vec3(0.3, 0.6, 0.1))), world.skylight as N, 0.6), day: N = select(shop, vec3(world.rooms), heaven.mul(float(0.2).div(hit.z.mul(hit.z).mul(1.6).add(1)).add(0.018)).div(Math.PI)).mul(select(shop, float(1).div(hit.z.negate().mul(0.8).add(1)), float(1))).toVar();
      const room: N = inside.mul(warmth.mul(lit).mul(fall).mul(burning).mul(0.55).add(day)).add(warmth.mul(tube).mul(lit).mul(burning).mul(4)).toVar();
      // What hangs behind the pane, 12 cm away, or sticks to it. It gets the daylight that the glass lets through, and gives it back: seen
      // from the street the blinds are the brightest of a front, where they are down.
      const back: N = float(0.12).div(into.z.negate()), cx: N = on.x.add(into.x.mul(back)).toVar(), cy: N = v.add(into.y.mul(back)).toVar(), pixel: N = (vec2 as N)(length(vec2(dFdx(on.x), dFdy(on.x))), length(vec2(dFdx(on.y), dFdy(on.y)))).toVar(), clear = (p: N, size: number): N => smoothstep(size * 0.55, size * 0.2, p);
      const cover: N = float(0).toVar(), cloth: N = vec3(0.6).toVar(), glows: N = float(0.16).toVar(), head: N = select(grand, float(3.6), float(2.42)), foot: N = select(grand, float(1.05), float(0.9));
      If(shop.not(), () => {
        const level = (h: N): N => mix(foot, head, clamp(h, 0, 1)), office: N = mix(vec3(0.74, 0.74, 0.71), select(common.lessThan(0.5), vec3(0.66, 0.62, 0.53), vec3(0.5, 0.52, 0.54)), step(0.55, hash(vec3(habit, common, 3.3))));
        If(is("roller", "rollers", "shut"), () => {
          const h: N = select(is("shut"), float(-1), select(is("roller"), common.mul(0.75).add(single.sub(0.5).mul(0.12)).add(step(0.86, single).mul(0.4)), single.mul(1.25).sub(0.1))), edge: N = level(h).sub(select(h.lessThan(0), float(1), float(0)));
          cover.assign(step(edge, cy)); cloth.assign(office.mul(select(cy.sub(edge).lessThan(0.025), float(0.6), float(1))).mul(sin(cx.mul(2.1).add(single.mul(9))).mul(0.02).add(0.98)));
        }).ElseIf(is("slats", "tilted"), () => {
          const edge: N = level(select(is("tilted"), common.mul(0.4).sub(0.2), single.mul(single).mul(1.1).sub(0.15)).add(step(0.9, single).mul(0.5))), k: N = fract(cy.div(0.05)), seen: N = clear(pixel.y, 0.05), gap: N = select(is("tilted"), float(0.42), float(0.1));
          cover.assign(step(edge, cy).mul(mix(gap.oneMinus(), step(gap, k), seen))); cloth.assign(office.mul(mix(float(0.78), smoothstep(0, 0.9, k).mul(0.45).add(0.55), seen)).mul(select(abs(fract(cx.div(0.6)).sub(0.5)).lessThan(0.012), float(0.7), float(1))));
        }).ElseIf(is("upright"), () => {
          // Slats of nine centimetres that stand, drawn from one side, each turned a little otherwise than the next.
          const from: N = select(common.lessThan(0.5), float(1), float(-1)), share: N = select(single.greaterThan(0.72), float(0.35), select(single.greaterThan(0.2), float(2), float(0.8))), k: N = fract(cx.div(0.089)), which: N = floor(cx.div(0.089)), seen: N = clear(pixel.x, 0.089), open: N = fract(common.mul(7)).mul(0.5);
          cover.assign(step(cx.mul(from).add(0.75).div(1.5), share).mul(mix(open.oneMinus(), step(open, k), seen))); cloth.assign(office.mul(mix(float(0.8), mix(float(0.62), float(1), k).mul(hash(vec3(which, seed, 1)).mul(0.16).add(0.9)), seen)));
        }).ElseIf(is("drapes", "lace"), () => {
          const lace: N = is("lace"), parted: N = select(lace, select(single.greaterThan(0.85), float(0.3), float(0)), single.mul(0.75)), far: N = step(parted, abs(cx)), fold: N = sin(cx.mul(mix(float(52), float(83), common)).add(sin(cx.mul(17).add(single.mul(20))).mul(1.4))), seen: N = clear(pixel.x, 0.09), hue: N = select(common.lessThan(0.3), vec3(0.62, 0.55, 0.44), select(common.lessThan(0.5), vec3(0.4, 0.45, 0.5), select(common.lessThan(0.65), vec3(0.5, 0.36, 0.28), select(common.lessThan(0.8), vec3(0.44, 0.47, 0.36), vec3(0.7, 0.68, 0.63)))));
          cover.assign(mix(float(select(lace, float(0), float(0.45))).mul(step(0.5, common)), select(lace, float(0.82), float(1)), far)); cloth.assign(mix(vec3(0.78, 0.78, 0.76), select(lace, vec3(0.8, 0.8, 0.77), hue), far).mul(fold.mul(seen).mul(0.17).add(0.83))); glows.assign(select(lace, float(0.3), float(0.14)));
        }).ElseIf(is("stacked"), () => {
          // The backs of cupboards that stand against the window, one firm's all alike; in some panes cartons on them, or cartons alone.
          const c: N = cx.add(single.mul(5)), col: N = floor(c.div(0.88)), a1: N = hash(vec3(col, seed, 4)), rim: N = foot.add(select(common.lessThan(0.5), float(0.32), float(0.78))).toVar(), box: N = floor(c.div(0.44)), a2: N = hash(vec3(box, seed, 7)), heap: N = rim.add(floor(a2.mul(3.4).sub(1.3)).max(0).mul(0.3));
          const seam: N = step(fract(c.div(0.88)), 0.012).mul(clear(pixel.x, 0.05)), back: N = select(common.mul(8).fract().lessThan(0.45), vec3(0.44, 0.44, 0.42), select(common.mul(8).fract().lessThan(0.7), vec3(0.24, 0.25, 0.26), vec3(0.3, 0.2, 0.12))), carton: N = mix(vec3(0.34, 0.24, 0.15), vec3(0.45, 0.34, 0.23), fract(a2.mul(17))).mul(step(abs(fract(c.div(0.44)).sub(0.5)), 0.47).mul(0.45).add(0.55)), stands: N = step(a1, 0.82).mul(step(cy, rim)), lies: N = step(0.35, single).mul(step(cy, heap)).mul(step(rim, cy));
          cover.assign(max(stands, lies)); cloth.assign(select(stands.greaterThan(0.5), back.mul(seam.mul(-0.6).add(1)), carton)); glows.assign(0.03);
        }).ElseIf(is("film"), () => {
          const edge: N = select(common.lessThan(0.55), float(9), foot.add(0.75)); cover.assign(step(v, edge).mul(0.9)); cloth.assign(select(common.greaterThan(0.86), vec3(0.42, 0.55, 0.6), vec3(0.66, 0.68, 0.68))); glows.assign(0.42);
        }).ElseIf(is("dark"), () => {
          cover.assign(0.97); cloth.assign(select(common.lessThan(0.5), vec3(0.018), select(common.lessThan(0.7), vec3(0.06, 0.02, 0.022), select(common.lessThan(0.85), vec3(0.02, 0.03, 0.07), vec3(0.12, 0.09, 0.06))))); glows.assign(0.02);
        }).ElseIf(is("paper"), () => {
          const bar: N = max(step(abs(fract(cx.div(0.27)).sub(0.5)), 0.03).mul(clear(pixel.x, 0.12)), step(abs(fract(cy.div(0.31)).sub(0.5)), 0.026).mul(clear(pixel.y, 0.12))); cover.assign(1); cloth.assign(mix(vec3(0.72, 0.69, 0.6), vec3(0.2, 0.12, 0.07), bar)); glows.assign(0.4);
        });
      });
      const seen: N = cover.mul(0.97).toVar();
      room.assign(mix(room, cloth.mul(warmth.mul(lit).mul(burning).mul(glows)), seen));
      // One building, one glass: clear and a little green at its edge, coated against the sun and nearly a mirror by day, or bronze.
      // Two panes of it give back a seventh of the light that falls on them straight, a coated one a third.
      const make: N = instanced ? select(shop, float(0), fract(dot(piece.rgb, vec3(173.1, 91.7, 57.3)))) : select(loose, float(0.7), walls ? select(known, pane!.make, paint.b) : paint.b), coated: N = smoothstep(0.52, 0.56, make).toVar(), hued: N = fract(make.mul(23.7));
      const sheen: N = mix(select(shop, vec3(0.085, 0.09, 0.09), mix(vec3(0.15, 0.158, 0.158), vec3(0.135, 0.17, 0.162), step(0.3, make))), select(hued.lessThan(0.4), vec3(0.27, 0.3, 0.33), select(hued.lessThan(0.75), vec3(0.23, 0.3, 0.34), vec3(0.33, 0.27, 0.2))), coated);
      const through: N = mix(vec3(0.92, 0.97, 0.95), select(hued.lessThan(0.75), vec3(0.3, 0.35, 0.37), vec3(0.4, 0.31, 0.22)), coated);
      // Rain runs down it and dries, dust lies along the sill: a thin grey over what it shows, where the sky or the sun falls on it.
      const film: N = clamp(thin.sub(0.42).mul(0.5).max(0).add(slow.sub(0.3).max(0).mul(0.05)).add(select(loose.or(grand), float(0), smoothstep(0.22, 0, on.y).mul(0.06))), 0, 0.16).mul(select(shop, float(0.5), float(1))).toVar(), open: N = max(dot(nw, world.toSun), 0).mul(world.sunlight.div(max(world.toSun.y, 0.08))).mul(0.25).add((world.skylight as N).mul(0.3));
      glow.assign(room.mul(through).mul(film.oneMinus()).add(open.mul(vec3(0.3, 0.29, 0.27)).mul(film).div(Math.PI))); 
      // Both at once: a mirror, and behind it cloth that the light reaches through the glass and leaves again through it.
      const mirror: N = sheen.mul(film.mul(2).oneMinus()), bounced: N = cloth.mul(through).mul(through).mul(seen).mul(0.74); base.assign(mirror.add(bounced)); metal.assign(clamp(dot(mirror, vec3(1)).div(dot(mirror.add(bounced), vec3(1))), 0, 1)); rough.assign(slow.mul(0.012).add(0.008).add(film.mul(0.1))); ao.assign(1);
      // No pane hangs quite straight nor is quite flat: what it mirrors breaks from one to the next. Two panes with air between them bulge
      // or hollow with the weather, hardened ones have waves as wide as the rollers that carried them.
      const lens: N = s3.sub(0.45).mul(0.022), roller: N = step(0.7, make).mul(0.0011).add(0.0004);
      normal.assign(normalize(nw.add(Tw.mul(s.sub(0.5).mul(0.02).add(u.mul(lens)).add(sin(st.x.mul(2.3).add(s2.mul(6))).mul(0.003)))).add(vec3(0, 1, 0).mul(s3.sub(0.5).mul(0.016).add(on.y.sub(0.75).mul(lens)).add(sin(st.y.mul(21).add(s.mul(6))).mul(roller))))));
    });
    If(id.equal(int(EMISSIVE)), () => {
      // Faces of signs: years of soot run down them, `cavity` says how many; it stops light from within as well.
      const film: N = (instanced ? float(0) : paint.g.mul(streak.mul(0.75).add(slow.mul(0.5))).clamp(0, 0.85) as N).toVar(); base.mulAssign(mix(vec3(1), vec3(0.42, 0.38, 0.31), film)); rough.assign(mix(rough, 0.7, film));
      glow.assign(tint.mul(paint.a.mul(paint.a)).mul(world.lamps).mul(mix(float(LAMP_DAY), float(LAMP_NIGHT), world.night)).mul(film.mul(-0.75).add(1)));
    });
    If(id.equal(int(BEAM)), () => {
      let on: N = tint.mul(paint.a.mul(paint.a)).mul(world.night).mul(LAMP_NIGHT);
      if (lamps) {
        // Brakes light the red ones, by day as well; the outer end of every lamp is the indicator's.
        const state: N = attribute("lamps", "vec4"), red: N = step(tint.g.mul(4), tint.r), z: N = positionGeometry.z, side: N = step(0.5, state.y.mul(sign(z))), end: N = smoothstep(0.76, 0.79, abs(z).div(state.w)),
          // Rows of diodes behind a fluted lens: bright spots in a dark red, until they are smaller than a pixel.
          row = (v: N, m: number): N => { const q: N = v.div(m), w: N = length(cameraPosition.sub(positionWorld)).mul(0.0012 / m); return mix(cos(q.mul(6.2832)).mul(0.5).add(0.5), float(0.5), smoothstep(0.25, 0.7, w)); }, rows: N = row(positionGeometry.y, 0.027).mul(row(z, 0.019)).mul(2.6).add(0.12);
        on = mix(on.add(vec3(1, 0.035, 0.02).mul(red).mul(state.x).mul(rows).mul((mix as N)(float(0.7), float(5), world.night))), vec3(1, 0.36, 0.03).mul((mix as N)(float(4), float(7), world.night)), end.mul(side).mul(world.blink));
      }
      glow.assign(on.mul(world.lamps)); metal.assign(0.5);
      // A red lens lets light in and little of it out again: by day it is a dark red with the sky on it, not a painted one.
      if (lamps) { const red: N = step(tint.g.mul(4), tint.r); base.assign(mix(base, vec3(0.16, 0.006, 0.008), red)); metal.assign(red.mul(-0.5).add(0.5)); rough.assign(mix(rough, float(0.08), red)); }
    });
    If(id.equal(int(CABIN)), () => {
      const seat: N = floor(st.x.div(0.46)), who: N = hash(vec3(seat, piece.w.mul(91), 2.7)), body: N = length(vec2(fract(st.x.div(0.46)).sub(0.5).mul(1.9), max(st.y.sub(who.mul(0.22).add(2.1)), 0).mul(2.4))), seen: N = smoothstep(0.62, 0.74, body).max(step(0.62, who)).mul(smoothstep(1.9, 2.1, st.y).mul(0.6).add(0.4));
      base.assign(vec3(0.02, 0.024, 0.027)); rough.assign(0.05); metal.assign(0); glow.assign(vec3(1, 0.95, 0.86).mul(mix(seen.mul(0.3).add(0.5), seen.mul(0.92).add(0.08), world.night)).mul(world.lamps).mul(mix(float(0.03), float(1.1), world.night)));
    });
    If(id.equal(int(FLOOD)), () => { glow.assign(tint.mul(paint.a.mul(paint.a)).mul(world.night).mul(world.lamps).mul(LAMP_NIGHT)); });
    if (!instanced) If(id.equal(int(TUFT)), () => {
      // Leaves by the handful: lit ones, and the dark between them, until they are smaller than a pixel.
      const at = (m: number, l: number): N => (texture(layers.a, st.div(m).add(vec2(m * 0.13, m * 0.37))) as N).depth(int(l)).grad(gx.div(m), gy.div(m)).a, one: N = at(3.1, layer.lithin), two: N = at(1.3, layer.gravel), leafy: N = one.mul(0.55).add(two.mul(0.6)).toVar();
      base.mulAssign(smoothstep(0.3, 0.78, leafy).mul(1.15).add(0.3)); ao.assign(smoothstep(0.25, 0.6, leafy).mul(0.6).add(0.4)); rough.assign(0.8); normal.assign(normalize(nw.add(Tw.mul(one.sub(0.5))).add(vec3(0, 1, 0).mul(two.sub(0.5))).add(vec3(0, 0.25, 0))));
    });
    if (!instanced) If(id.equal(int(60)), () => {
      // Water: ripples of three sizes that run across each other; what is too far away to be seen of them makes it duller.
      const run = (m: number, dx: number, dz: number, l: number): N => { const o: N = vec2(world.time.mul(dx), world.time.mul(dz)); return (texture(layers.b, st.add(o).div(m)) as N).depth(int(l)).grad(gx.div(m), gy.div(m)).rg.mul(2).sub(1); }, far: N = length(cameraPosition.sub(positionWorld)).toVar();
      const slope: N = run(2.3, 0.21, 0.13, layer.lithin).mul(0.05).add(run(7.7, -0.3, 0.22, layer.lithin).mul(0.07)).add(run(29, 0.5, -0.41, layer.sheet).mul(0.08)); normal.assign(normalize(vec3(slope.x, 1, slope.y.negate())));
      base.assign(vec3(0.011, 0.026, 0.029)); metal.assign(0); ao.assign(1); rough.assign(smoothstep(20, 900, far).mul(0.2).add(0.05));
    });
    if (signs) If(id.equal(int(SIGN)), () => {
      const sheet: N = int(paint.g.mul(255).add(0.5)).toVar(), at: N = uv().toVar(), firm: N = sheet.equal(int(FIRMS));
      // Every vehicle has a number of its own, and picks its plates and its firm from the sheet by it.
      if (instanced) { const own: N = fract(piece.w.mul(97.31)), /* Who takes passengers for money has green ones, whatever the car. */ hired: N = piece.w.greaterThanEqual(1), rows: N = select(at.y.greaterThan(0.5).and(hired.not()), float(4), float(2)), kin: N = select(hired, select(at.y.greaterThan(0.5), float(-0.75), select(at.y.greaterThan(0.25), float(-0.25), float(0))), float(0)), n: N = floor(own.mul(rows).mul(4)); at.addAssign(select(sheet.equal(int(PLATES)), vec2(n.mod(4).div(4), floor(n.div(4)).div(-8).add(kin)), select(firm, vec2(0, floor(own.mul(STRIPE.count)).div(-STRIPE.count)), vec2(0)))); }
      const g: N = (texture(signs, at) as N).depth(sheet).toVar(), c: N = g.rgb.pow(2.2);
      base.assign(c.mul(tint).mul(select(firm, float(1), float(0.9)))); rough.assign(0.35); metal.assign(0); ao.assign(1); glow.assign(c.mul(tint).mul(paint.a).mul(world.lamps).mul(mix(float(0.12), float(2.2), world.night)));
    });
    /** How much of road paint there is. */ const painted: N = float(0).toVar();
    if (!instanced) If(paintOn, () => {
      // White lines get a thin pigmented coat. Rubber and coloured
      // treatments keep their own binder below.
      If(min(tint.r, min(tint.g, tint.b)).greaterThan(0.19), () => {
        const { coverage, reflectance, roughness } = whitePaint({ layers, st, gx, gy, paint, slow }, aggregate);
        base.assign(mix(base, tint.mul(reflectance), coverage));
        rough.assign(mix(rough, roughness, coverage));
        metal.assign(0);
        normal.assign(normalize((mix as N)(normal, nw, coverage.mul(0.43))));
        ao.assign(mix(ao, 1, coverage.mul(0.47)));
        painted.assign(coverage);
      }).Else(() => {
        // Paint lies on the stones of the road and goes from their tops first, `cavity` says how much of it is gone; what is left holds
        // together in flakes, and is grey where wheels have gone over it. Rubber is such a paint, too.
        const grain = (l: number, m: number): N => (texture(layers.a, st.div(m)) as N).depth(int(l)).grad(gx.div(m), gy.div(m)), foot: N = clamp(length(gx).add(length(gy)).mul(7), 0, 1), dark: N = step(dot(tint, vec3(0.33)), 0.04), top: N = dot(grain(layer.asphalt, 3).rgb, vec3(0.33)).toVar();
        const flake: N = grain(layer.sheet, 0.83).a.mul(0.55).add(grain(layer.sheet, 2.3).a.mul(0.45)), fine: N = top.mul(0.6).add(dot(grain(layer.asphalt, 1.7).rgb, vec3(0.33)).mul(0.4)).sub(0.5).mul(1.5).add(0.5), n: N = smoothstep(0.32, 0.68, flake).mul(mix(float(0.32), float(0.15), dark)).add(smoothstep(0.25, 0.75, fine).mul(mix(float(0.68), float(0.85), dark))), split: N = smoothstep(0.37, 0.22, grain(layer.asphaltWorn, 2.3).g).mul(dark.oneMinus()).toVar(), beside: N = smoothstep(0.47, 0.36, (texture(layers.a, st.div(2.3)) as N).depth(int(layer.asphaltWorn)).grad(gx.div(2.3).add(vec2(0.012, 0)), gy.div(2.3).add(vec2(0, 0.012))).g).mul(dark.oneMinus()), /* The road cracks and the paint with it: it breaks along the crack and comes off beside it first. */ worn: N = clamp(paint.g.mul(0.5).add(beside.mul(paint.g.mul(0.9).add(0.1)).mul(0.2)), 0, 1).toVar();
        // Paint chips away on the aggregate. The sheet scan has median
        // height 0.67 and the stone scan median 0.5. Centre their difference
        // before thresholding so a worn stripe can expose individual stones.
        const use: N = smoothstep(0.025, 0.32, paint.g).mul(dark.oneMinus()).toVar();
        const grit: N = fine.sub(0.5).mul(1.48).add(flake.sub(0.67).mul(0.67));
        const binder: N = n.add(grit.mul(1.62).sub(0.096).mul(use)).toVar();
        const gone: N = worn.mul(0.48).add(0.146).add(use.mul(0.184)).min(0.465);
        const soft: N = mix(float(0.048), float(0.184), foot);
        const left: N = smoothstep(gone.sub(soft), gone.add(soft), binder).mul(mix(smoothstep(0, 0.4, n.sub(worn.mul(0.7))).mul(0.35).add(0.65), float(0.8), dark)).mul(split.mul(smoothstep(0.02, 0.2, paint.g)).mul(0.85).oneMinus()).toVar();
        const run: N = exp(paint.a.mul(2).sub(0.76).div(0.3).pow(2).negate()).mul(clamp(float(0.92).sub(paint.r).div(0.6), 0, 1)), soiled: N = smoothstep(0.34, 0.7, slow.mul(0.45).add(flake.mul(0.55))).mul(0.55).add(run.mul(0.6)).add(worn.mul(0.35)).add(fine.oneMinus().mul(0.18)).mul(dark.oneMinus()).clamp(0, 1), coat: N = tint.mul(slow.mul(0.2).add(0.8)).mul(mix(vec3(0.96), vec3(0.52, 0.51, 0.49), soiled));
        base.assign(mix(base, coat, left)); rough.assign(mix(rough, mix(float(0.6), float(0.5), dark).add(grit.mul(use).mul(0.29)), left)); metal.assign(0); normal.assign(normalize((mix as N)(normal, nw, left.mul(0.5)))); ao.assign(mix(ao, 1, left.mul(0.5))); painted.assign(left.mul(dark.oneMinus()));
      });
    });
    if (walls) If(facing, () => { const { base: b1, rough: r1, metal: m1, ao: a1, glow: g1, much } = bare.mean; base.assign(mix(base, b1, much)); rough.assign(mix(rough, r1, much)); metal.assign(mix(metal, m1, much)); ao.assign(mix(ao, a1, much)); glow.assign(mix(glow, g1, much)); normal.assign(normalize((mix as N)(normal, nw, much))); });
    if (fittings) If(profile.equal(fixture.shutter), () => {
      shutterWear({layers, gx, gy, base, rough, age:fract(piece.w)}, positionGeometry);
    });
    if (fittings) If(profile.greaterThan(0).and(profile.lessThan(fixture.room)), () => {
      shelfShade(profile, positionGeometry, ao, rough);
    });
    if (lamps) glow.addAssign(lampless(base, nw).mul(metal.mul(-0.6).add(1)));
    // A pendant sees the top of a table, while the legs are screened.
    // Lamp offsets and seat heights here correspond to kit/interior.ts.
    if(fittings) If(profile.greaterThanEqual(reading),()=>{
      shelfShade(float(fixture.books),p,ao,rough);
      readingLight(profile.sub(reading),p,n,base,glow,world.lamps,world.night);
    });
    if(fittings) If(profile.greaterThanEqual(fixture.dining).and(profile.lessThan(reading)),()=>{
      const code:N=profile.sub(fixture.dining), level:N=floor(code.div(4)), kind:N=code.sub(level.mul(4));
      const table:N=kind.equal(seatLight.table), bar:N=kind.equal(seatLight.bar), seat:N=kind.equal(seatLight.stool);
      const local:N=world.dining;
      const src:N=vec3(1,.78,.545).mul(world.lamps);
      const power:N=mix(local.x,local.y,world.night);
      If(table.or(bar),()=>{
        const opening:N=level.mul(lampStep).add(lampBottom);
        const v:N=vec3(0,opening,select(bar,float(.1),float(0))).sub(p), r2:N=dot(v,v).max(.22);
        const l:N=normalize(v), cone:N=max(l.y,0);
        const seen:N=select(bar,smoothstep(.965,1.04,p.y),
          max(smoothstep(.675,.735,p.y),smoothstep(.38,.57,abs(p.z)).mul(smoothstep(.38,.49,p.y))));
        const fall:N=cone.pow(3.2).mul(seen).div(r2).mul(power).mul(1.92).toVar();
        if(layers.setting){
          const height:N=select(bar,float(settingLight.counter.top),float(settingLight.table.top));
          If(n.y.greaterThan(.93).and(id.equal(int(layer.wood))).and(abs(p.y.sub(height)).lessThan(.003)),()=>{
            const access:N=settingVisibility(layers.setting!,p,bar,level);
            fall.mulAssign(access.x);
            // The ray geometry contains the worktop and skips the dishes.
            // Correct only local diffuse access. The pendant uses its own visibility.
            ao.mulAssign(access.y);
            base.mulAssign(access.y.mul(.67).add(.33));
          });
        }
        const matte:N=base.mul(max(dot(n,l),0));
        const h:N=normalize(l.sub(own!)), shine:N=max(dot(n,h),0).pow(39).mul(.044);
        const response:N=matte.add(shine).toVar();
        If(table.and(id.equal(int(layer.paint))),()=>{
          If(p.y.lessThan(.1),()=>{ normal.assign(pressedFoot(p,n,nw,true).normal); });
          If(p.x.greaterThan(-.02).and(p.y.greaterThan(.739)).and(p.y.lessThan(.769)).and(n.y.greaterThan(.25)),()=>{
            response.assign(saucerLight(p,n,nw,l,own!.negate(),base,ao,rough,normal));
          });
        });
        glow.addAssign(src.mul(fall).mul(response));
        base.mulAssign(smoothstep(.04,.58,p.y).mul(.38).add(.62));
      });
      If(seat,()=>{
        const seatTop:N=smoothstep(.638,.711,p.y);
        base.mulAssign(mix(float(.51),float(1),seatTop));
        glow.addAssign(src.mul(power).mul(.42).mul(base).mul(max(n.y,0)).mul(seatTop));
        ao.mulAssign(smoothstep(.005,.08,p.y).mul(.53).add(.47));
        If(p.y.lessThan(.58),()=>{
          const {normal:turned,axis}=pressedFoot(p,n,nw,false);
          normal.assign(turned);
          If(level.lessThan(12),()=>{
            const reflected:N=steelHighlight(level,p,axis,own!.negate(),rough.max(.375));
            glow.addAssign(src.mul(power).mul(reflected).mul(1.47));
          });
        });
      });
      If(kind.equal(seatLight.pendant).and(id.notEqual(int(EMISSIVE))),()=>{
        const edge:N=smoothstep(-.779,-.943,p.y);
        const inside:N=smoothstep(.25,-.15,dot(n.xz,p.xz.mul(6)));
        glow.addAssign(src.mul(base).mul(power).mul(inside.mul(1.72).add(.27)).mul(edge));
        rough.assign(.28);
      });
    });
    // The streets by night, beyond the few lamps that are lights of their own: pools of light along them, that reach up the walls.
    if (!instanced) If(world.night.greaterThan(0.01), () => {
      const off: N = length(cameraPosition.sub(positionWorld)).toVar(), from: N = max(smoothstep(70, 150, off), world.unlit).mul(/* From afar one sees less of the ground between the houses, and what one sees is the orange of many lamps. */ mix(float(1), float(0.14), smoothstep(150, 3000, off))).toVar(), here: N = ground(positionWorld).toVar(), high: N = positionWorld.y.sub(here.x), street: N = tex.equal(int(layer.asphalt)).or(tex.equal(int(layer.asphaltWorn))).or(tex.equal(int(layer.paverBlock))).or(tex.equal(int(layer.paverSlab))).or(tex.equal(int(layer.stonePave))).or(id.equal(int(MARKING))).or(id.equal(int(STREET))).and(nw.y.greaterThan(0.8));
      const lamps: N = (texture(layers.a, st.div(83)) as N).depth(int(layer.sheet)).grad(gx.div(83), gy.div(83)).a, warm: N = smoothstep(0.35, 0.65, vast), pools: N = smoothstep(0.25, 0.75, lamps).mul(0.3).add(0.12).mul(here.y.mul(1.25).add(0.12)), /* Lamps light the lowest storeys most, but the street and the houses across hand it on; and what no lamp reaches has the glow of all of the city. */ over: N = mix(float(0.026), float(0.017), smoothstep(0.3, 0.8, nw.y)).mul(dot(nw, vec3(0.62, 0.2, -0.45)).mul(0.5).add(0.85)), walls: N = exp(max(high.sub(3), 0).div(-26)).mul(here.y.mul(0.13).add(0.015)).mul(select(nw.y.greaterThan(0.8), smoothstep(5, 2, high), select(nw.y.lessThan(-0.5), float(0.35), float(1))));
      glow.addAssign(base.mul(metal.oneMinus()).mul(mix(mix(vec3(1, 0.93, 0.8), vec3(1, 0.74, 0.46), warm), vec3(1, 0.7, 0.42), smoothstep(400, 3000, off).mul(0.8)).mul(select(street, pools, walls)).mul((world.night as N).mul(world.night)).add(vec3(0.86, 0.88, 1).mul(over).mul((world.night as N).pow(3)))).mul(world.lamps).mul(from));
    });
    // Nothing out of doors stays as white as paper: old paint, tiles and boards send back two thirds of the light, not nine tenths.
    if (!leaves) base.mulAssign(select(indoor, float(1), smoothstep(0.42, 0.95, dot(base, vec3(0.3, 0.59, 0.11))).mul(-0.33).add(1)));
    // Rain darkens what drinks it and stands in the low places of the ground.
    const up: N = smoothstep(0.7, 0.98, nw.y), pool: N = smoothstep(0.5, 0.64, slow.add(a.a.mul(-0.12))).mul(up).mul(/* Road paint lies higher than the stones round it: water runs off it. */ painted.mul(-0.9).add(1));
    // Runoff under a cladding joint beads more than the dry panel.
    if (!instanced && !leaves) {
      const pavement:N=id.equal(int(layer.asphaltWorn)).or(walkway);
      const transfer:N=clamp((uv() as N).negate(),0,1).toVar();
      If(pavement.and(nw.y.greaterThan(.93)).and(transfer.x.add(transfer.y).greaterThan(.001)),()=>{
        // A short, sheltered private apron uses a coarser, lighter
        // aggregate than wheel tracks. Preserve the same ground surface.
        const fill:N=world.threshold;
        const stone:N=texture(layers.a,st.div(1.18)).depth(int(layer.concreteWorn)).grad(gx.div(1.18),gy.div(1.18)).rgb;
        const returnTint:N=stone.mul(stone).mul(.51).add(.052).mul(vec3(1,.975,.94));
        const amount:N=transfer.x.mul(fill.x);
        const occlusion:N=cavity.mul(-.63).add(1);
        base.assign(mix(base,returnTint.mul(occlusion),amount));
        rough.assign(mix(rough,float(.79),amount));
        ao.assign(mix(ao,occlusion,amount));
        const energy:N=transfer.y.mul(transfer.y).mul(world.lamps).mul(world.night).mul(fill.y)
          .mul(mix(float(.55),float(1.42),transfer.x));
        glow.addAssign(base.mul(energy).mul(vec3(1,.725,.452)));
      });
      if(layers.floorLights){
        // The stone treads receive light from the window above them.
        // Vertical panels may carry an unrelated pair of cladding UVs.
        const step:N=id.equal(int(layer.granite)).or(id.equal(int(layer.metal))).or(id.equal(int(layer.paint)));
        const amount:N=(uv() as N).y.negate().sub(2);
        If(step.and(nw.y.greaterThan(.98)).and(abs((uv() as N).x).lessThan(.0005)).and(amount.greaterThan(.001)).and(amount.lessThan(1.01)),()=>{
          const incident:N=amount.mul(amount).mul(world.lamps).mul(world.night).mul(world.threshold.y);
          glow.addAssign(base.mul(vec3(1,.725,.452)).mul(incident).mul(metal.oneMinus()));
        });
      }
      if(layers.floorLights)If(pavement.and(nw.y.greaterThan(.93)),()=>{
        layers.floorLights!.contact(p,base,ao,glow);
      });
    }
    // A canopy changes the reflection on the stones as well as their colour.
    const water: N = mix(damp.mul(0.33).add(0.25), float(1), up);
    const soaked: N = world.wet.mul(select(plain.or(indoor), float(0), water.mul(shelter.mul(-0.86).add(1))));
    base.mulAssign(mix(float(1), mix(float(0.52), float(0.8), metal), soaked));
    rough.assign((mix as N)(rough, (mix as N)(rough.mul(0.5), float(0.03), pool), soaked)); normal.assign(normalize((mix as N)(normal, nw, soaked.mul(pool.mul(0.7).add(0.3)))));
    // Drops make rings in what stands.
    if (!instanced) If(world.rain.mul(up).greaterThan(0.02), () => {
      const near: N = clamp(float(1.4).sub(length(cameraPosition.sub(positionWorld)).div(18)), 0, 1), rings = (k: number): N => { const g: N = positionWorld.xz.mul(k === 0 ? 2.6 : 3.7).add(k * 3.3), c: N = floor(g), r: N = hash(vec3(c, k)), age: N = fract(world.time.mul(1.15).add(r)), turn: N = floor(world.time.mul(1.15).add(r)), at: N = vec2(hash(vec3(c, turn)), hash(vec3(c.yx, turn.add(5)))).mul(0.6).add(0.2), d: N = fract(g).sub(at), l: N = length(d), wave: N = sin(l.mul(46).sub(age.mul(24))).mul(smoothstep(0.09, 0, abs(l.sub(age.mul(0.42))))).mul(age.oneMinus()).mul(step(r, world.rain.mul(0.9).add(0.1))); return d.div(l.add(1e-3)).mul(wave); };
      const w: N = rings(0).add(rings(1)).mul(near).mul(soaked).mul(0.3); normal.assign(normalize(normal.add(vec3(w.x, 0, w.y))));
    });
    // Between the road and a vehicle's floor, a hand and a half apart, comes only the sky that is seen past its edges; and its side stands before half of what is beside it.
    if (!instanced) If((world.riding as N).greaterThan(0).and(up.greaterThan(0.5)), () => {
      const open: N = float(1).toVar(); Loop({ start: int(0), end: world.riding as N, type: "int", condition: "<" }, ({ i }: { i: N }) => {
        const a: N = (world.rides as N).element(i.mul(2)), c: N = (world.rides as N).element(i.mul(2).add(1)), to: N = positionWorld.xz.sub(a.xy), q: N = vec2(abs(dot(to, a.zw)), abs(to.x.mul(a.w).sub(to.y.mul(a.z)))).sub(c.xy.sub(0.12));
        If(max(q.x, q.y).lessThan(1.6).and(abs(positionWorld.y.sub(c.z)).lessThan(0.9)), () => { const d: N = length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(0.12), H: N = float(1.35), seen: N = select(d.lessThan(0), float(0.03).div(d.mul(d).add(0.06)), float(0.5).add(d.div(sqrt(d.mul(d).add(H.mul(H)))).mul(0.5))); open.assign(min(open, mix(float(1), seen, (c.w as N).mul(smoothstep(1.6, 0.3, d))))); });
      }); /* Rays find the most of it once they have settled: this is for the rest. */ ao.mulAssign((open.mul(0.96).add(0.04) as N).pow(0.55));
    });
    // Very close to a shoe the contact depends on a few centimetres
    // and changes faster than accumulated sky visibility. Use the visible
    // heel and toe, with a wider and fainter penumbra as the foot lifts.
    const contacts = layers.floorLights ?? world;
    if (!instanced && !leaves) If((contacts.walking as N).greaterThan(0).and(up.greaterThan(.62))
      .and(length(cameraPosition.sub(positionWorld)).lessThan(layers.floorLights ? walkingFeet.radius+1 : 9)), () => {
      const shade: N = float(0).toVar();
      Loop({ start: int(0), end: contacts.walking as N, type: "int", condition: "<" }, ({ i }: { i: N }) => {
        const line: N = (contacts.soles as N).element(i.mul(2)), patch: N = (contacts.soles as N).element(i.mul(2).add(1));
        const q: N = positionWorld.xz.sub(line.xy), lift: N = patch.x.sub(positionWorld.y);
        If(dot(q,q).lessThan(.42).and(abs(lift).lessThan(.115)), () => {
          const t: N = clamp(dot(q,line.zw).div(max(dot(line.zw,line.zw),.0001)), 0, 1);
          const d: N = length(q.sub(line.zw.mul(t))), h: N = max(float(0), lift.add(mix(patch.y,patch.z,t)));
          if (layers.floorLights) {
            // A tight contact along the sole and a broader, softer one
            // at the ankle. Approximate its projected solid angle with
            // a sphere, then combine the uncovered fractions of sky.
            const r: N = max(float(0),d.sub(.041)).div(h.mul(.6).add(.064));
            const fill: N = float(.56).div(r.mul(r).add(1)).mul(float(.046).div(h.add(.046))).mul(smoothstep(.38,.18,d));
            const leg: N = q.sub(line.zw.mul(.21));
            const height: N = max(float(0),lift.add(patch.y)).add(.188);
            const r2: N = dot(leg,leg).add(height.mul(height));
            const calf: N = height.mul(.0131).div(r2.mul(sqrt(r2)));
            const shelter: N = fill.add(fill.oneMinus().mul(calf)).mul(smoothstep(.63,.38,d));
            const foot: N = shelter.mul(patch.w).mul(smoothstep(.19,.105,h)).mul(smoothstep(.115,.048,abs(lift)));
            shade.assign(shade.add(shade.oneMinus().mul(foot)));
          } else {
            const r: N = max(float(0),d.sub(.037)).div(h.mul(.59).add(.055));
            const fill: N = float(.67).div(r.mul(r).add(1)).mul(float(.046).div(h.add(.046)));
            shade.assign(max(shade, fill.mul(smoothstep(.32,.135,d)).mul(patch.w)
              .mul(smoothstep(.195,.1,h)).mul(smoothstep(.115,.045,abs(lift)))));
          }
        });
      });
      if (layers.floorLights) {
        // Limit overlapping footprints, including the two feet of
        // someone standing still. Keep some directional light.
        const shelter: N = shade.min(.81);
        ao.mulAssign(shelter.mul(-.80).add(1));
        base.mulAssign(shelter.mul(-.455).add(1));
        glow.mulAssign(shelter.mul(-.67).add(1));
      } else ao.mulAssign(shade.oneMinus());
    });
    // A leaf is thin: from the side away from the light it shows what falls on the other, greener and yellower for the way through.
    if (leaves) {
      const bright: N = world.toSun.mul(0.6).add(vec3(0, 1, 0)), away: N = dot(normal, bright).lessThan(0).and(world.night.lessThan(0.5)).toVar();
      normal.assign(select(away, normal.negate(), normal)); base.assign(base.mul(select(away, vec3(1.46, 1.4, 0.4), vec3(0.86, 0.87, 0.78)))); rough.assign(select(away, float(1), instanced ? rough : /* Many small ones never mirror the sun all at once. */ max(rough, 0.85)));
      // And it scatters what it takes in on both sides, so that its light hangs less on how it is turned than a wall's: a crown is a cloud, not a heap of mirrors.
      normal.assign(normalize(normal.add(normalize(bright).mul(0.75)))); base.mulAssign(1.04);
      // How much of the sky each spray sees between the others was counted when the tree was made (kit/trees.ts).
      const open: N = cavity.oneMinus().toVar(); ao.assign(open.mul(0.68).add(0.32));
      // What the others let through and hand on: rays meet crowns that are closed, and would leave them black inside.
      glow.addAssign(base.mul(open.mul(3.2).add(0.6)).mul((world.skylight as N).mul(0.06).add((world.sunlight as N).mul(0.014))).mul(vec3(1.08, 1.0, 0.76)).div(Math.PI));
    }
    if (!instanced && !leaves) {
      If(id.equal(int(DINING)),()=>{
        const transfer:N=vec4(uv().max(0),paint.gb).toVar();
        const finish:N=paint.a.mul(255).round(),display:N=finish.mod(128).greaterThanEqual(64);
        const slab:N=finish.greaterThanEqual(128),wood:N=finish.mod(64).equal(float(layer.wood));
        if (layers.floorLights) If(slab.and(display.not()),()=>layers.floorLights!.apply(p,transfer));
        const open:N=clamp(transfer.y,0,1), sun:N=transfer.z;
        const horizontal:N=nw.y.greaterThan(.9);
        const timber:N=texture(layers.a,st.div(1.45)).depth(int(layer.wood)).grad(gx.div(1.45),gy.div(1.45)).rgb;
        const fine:N=texture(layers.a,st.div(1.9)).depth(int(layer.concreteWorn)).grad(gx.div(1.9),gy.div(1.9)).r.sub(.5);
        const color:N=tint.mul(select(wood,timber.mul(timber).mul(3.1).add(.12),vec3(fine.mul(.63).add(1)))).toVar();
        const local:N=world.dining, sunlit:N=sun.mul(1.3).add(.36).min(1);
        const indirect:N=open.mul(.83).add(.17).mul(mix(sunlit,float(.61),world.night));
        base.assign(color.mul(indirect));ao.assign(open);normal.assign(nw);metal.assign(0);
        rough.assign(clamp(paint.r.add(fine.mul(.17)).sub(select(horizontal,float(.12),float(0))),.23,.87));
        If(slab,()=>{
          shopFloor({layers,st,gx,gy,base:color,rough},paint.r.mul(255).round(),normal,hash,wood,tint);
          base.assign(color.mul(indirect));
        });
        const direct:N=transfer.x.mul(transfer.x).mul(mix(local.x,local.y,world.night));
        // The bounce is integrated using the same wattage as the direct
        // term. The separately tuned display track keeps its own gain.
        const watts:N=select(display,local.z,mix(local.x,local.y,world.night));
        const returned:N=transfer.w.mul(transfer.w).mul(.25).mul(watts);
        const bounced:N=returned.add(.005).mul(open.mul(.68).add(.32)).mul(mix(float(.68),float(1),world.night));
        const source:N=select(display,vec3(1,.866,.687),vec3(1,.755,.512));
        const track:N=world.showcase;
        const received:N=select(display,direct.mul(mix(track.x,track.y,world.night)).add(bounced.mul(track.z)),direct.add(bounced));
        glow.assign(color.mul(source).mul(world.lamps).mul(received));
        // Grazing rays catch the fibres along the silhouette.
        If(display.and(slab.not()).and(finish.mod(64).equal(float(INDOOR))).and(paint.r.greaterThan(.61)),()=>{
          const rim:N=clamp(dot(view,nw),0,1).oneMinus().pow(3);
          const sheen:N=rim.mul(.125).mul(open);
          base.addAssign(color.sqrt().mul(sheen));
          glow.addAssign(color.sqrt().mul(source).mul(sheen).mul(received).mul(world.lamps));
        });
      });
      // Opaque receivers in a fixed lit cabinet. uv.x^2 is the integral
      // of cosines over the strip. uv.y is the open part of a hemisphere
      // in the immediate vicinity, independent of camera and time.
      If(id.greaterThanEqual(int(CASE_WAX)).and(id.lessThanEqual(int(CASE_DECK))), () => {
        const plate: N = id.equal(int(CASE_PLATE)), wood: N = id.equal(int(CASE_WOOD)), wax:N=id.equal(int(CASE_WAX));
        const transfer:N=clamp(uv(),0,1).toVar(), open:N=transfer.y, tube:N=transfer.x.mul(transfer.x);
        const controls:N=world.display, radiance:N=mix(controls.x,controls.y,world.night);
        const light:N=vec3(1,.858,.693).mul(radiance).mul(world.lamps);
        const details:N=texture(layers.a, st.div(1.1)).depth(int(layer.wood)).grad(gx.div(1.1),gy.div(1.1)).rgb;
        const fleck:N=texture(layers.a, st.div(.093)).depth(int(layer.granite)).grad(gx.div(.093),gy.div(.093)).r.sub(.5).toVar();
        const pigment:N=select(wood,details.mul(details).mul(3.6).add(.13),
          vec3(fleck.mul(select(wax,float(.89),float(.11))).add(1))).toVar();
        // Millimetre variations in the sealed surface and uneven browning
        // on the fried side. Texture coordinates stay fixed to the case.
        const albedo:N=tint.mul(pigment).toVar(), openness:N=select(plate,open.pow(1.65),open).mul(controls.z).add(controls.z.oneMinus());
        If(wax.and(paint.a.greaterThan(.001)).and(paint.a.lessThan(.81)),()=>{
          const grains:N=texture(layers.a,st.div(.176)).depth(int(layer.concreteWorn))
            .grad(gx.div(.176),gy.div(.176)).rgb;
          const variance:N=grains.r.sub(.5).mul(1.12).add(fleck.mul(.72));
          const brown:N=paint.a.mul(1.275),crust:N=brown.mul(smoothstep(.041,-.08,variance));
          const bubbles:N=smoothstep(.061,.182,variance);
          albedo.mulAssign(mix(vec3(1),vec3(.51,.31,.175),crust));
          albedo.assign(mix(albedo,vec3(.82,.58,.279),bubbles.mul(brown).mul(.44)));
        });
        // Minute patches of oil on the sealed broth share the same
        // transfer, but catch the strip at slightly different angles.
        const broth:N=wax.and(paint.a.greaterThan(.84));
        If(broth,()=>{
          const shine:N=texture(layers.a,st.div(.295)).depth(int(layer.concreteWorn))
            .grad(gx.div(.295),gy.div(.295)).r.sub(.5);
          const gold:N=smoothstep(.068,.167,shine.add(fleck.mul(.27)));
          albedo.assign(mix(albedo,vec3(.95,.48,.087),gold.mul(.51)));
          normal.assign(normalize(nw.add(Tw.mul(shine.mul(.17))).add(cross(nw,Tw).mul(fleck.mul(.23)))));
        });
        // Keep the direct diffuse term separate from sky visibility: a
        // dish can be shielded from the sky and fully exposed to a lamp.
        base.assign(albedo.mul(openness));
        ao.assign(openness.sqrt());
        rough.assign(clamp(paint.r.add(fleck.mul(select(plate,float(.07),float(.24)))),.105,.88));
        metal.assign(0);
        // The two spare finish bytes encode the first angular moment
        // of the visible part of both strips (upper octahedral map).
        // Diffuse transfer is fixed. The broad reflection of the strips
        // moves over the glaze as the viewer walks past it.
        const hemi:N=paint.gb.mul(2).sub(1);
        const incident:N=normalize(vec3(hemi.x,max(.001,float(1).sub(abs(hemi.x)).sub(abs(hemi.y))),hemi.y));
        const halfway:N=normalize(incident.add(view).add(vec3(0,.0001,0)));
        const vl:N=clamp(dot(normal,incident),0,1), vv:N=clamp(dot(normal,view),0,1);
        const vh:N=clamp(dot(view,halfway),0,1), nh:N=clamp(dot(normal,halfway),0,1);
        const alpha:N=rough.mul(rough).add(.097),a2:N=alpha.mul(alpha),k:N=alpha.mul(.5);
        const D:N=nh.mul(nh).mul(a2.sub(1)).add(1);
        const fresnel:N=vh.oneMinus().pow(5).mul(.962).add(.038);
        const lobe:N=a2.mul(fresnel).div(D.mul(D).mul(4)
          .mul(vl.mul(k.oneMinus()).add(k)).mul(vv.mul(k.oneMinus()).add(k)));
        const shine:N=min(lobe,float(1.1)).mul(smoothstep(.005,.12,vl)).mul(smoothstep(.005,.1,vv));
        glow.assign(albedo.add(shine.mul(world.luster)).mul(light).mul(tube));
      });
      If(id.equal(int(CASE_STRIP)),()=>{
        base.assign(tint.mul(.7));glow.assign(tint.mul(world.lamps).mul(mix(float(.32),float(1.94),world.night)));
        rough.assign(.32);metal.assign(0);ao.assign(1);
      });
    }
    // Fresh white paint throws back four fifths of the light, a wall that has stood in a street for years six tenths. Nothing here is brand new.
    if (!leaves) { const most: N = max(base.r, max(base.g, base.b)).toVar(); base.mulAssign(mix(min(float(1), most.sub(0.42).mul(0.5).add(0.42).div(most.max(0.01))), float(1), metal)); }
    if (showing.on) If((showing.now as N).add(showing.next).greaterThan(0), () => { const { tint: t, is } = shown(base, instanced ? float(0) : attribute("span", "float")); base.assign(t); glow.assign(select(is, t.mul(showing.light).mul(0.12), glow)); rough.assign(select(is, float(0.85), rough)); metal.assign(select(is, float(0), metal)); normal.assign(select(is, nw, normal)); });
    return Surface(vec4(base, ao), vec4(glow, rough), vec4(normal, metal));
  });
  // Read through one struct, so that the body runs once.
  const out: N = (shade as any)().toVar();
  m.colorNode = out.get("base").rgb; m.aoNode = out.get("base").a; m.emissiveNode = out.get("glow").rgb; m.roughnessNode = out.get("glow").a;
  m.normalNode = (cameraViewMatrix as N).transformDirection(out.get("normal").xyz); m.metalnessNode = out.get("normal").a;
  // What is rough is full of hollows, and what mirrors in there does not come out. Without this, sky and sun lie on every road like a haze.
  const hollow: N = mix(float(1), float(HOLLOW), smoothstep(0.45, 0.88, out.get("glow").a));
  // A car stands between houses. Without rays it would mirror a sky that begins at its door handles.
  m.specularIntensityNode = lamps && !can.rays ? hollow.mul(mix(float(0.24), float(1), smoothstep(0.02, 0.75, reflect(normalize(positionWorld.sub(cameraPosition)), out.get("normal").xyz).y))) : hollow;
  m.userData.threeRTHitMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  m.userData.threeRTDrawn = showing.on;
  return m;
}
