// One material for the whole city. A vertex says what it is made of (`surf`: tint and layer; `paint`: roughness,
// cavity, edge, and a spare value); the layers give it relief at true scale; dirt, wear and wet come on top.
import * as THREE from "three/webgpu";
import { Fn, If, Loop, abs, acos, atan, attribute, cameraPosition, cameraViewMatrix, clamp, cos, cross, dFdx, dFdy, dot, equirectUV, exp, float, floor, fract, int, length, max, min, mix, normalGeometry, normalMap, normalView, normalViewGeometry, bool, normalWorldGeometry, normalize, positionGeometry, positionWorld, reflect, screenUV, select, sign, sin, smoothstep, sqrt, step, struct, texture, uniform, uniformArray, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { interleavedGradientNoise, positionView, screenCoordinate } from "three/tsl";
import { CLUSTER_TRIANGLES, drawnInstance, drawnTriangle } from "@threert/three/virtual";
import { asphalt, whitePaint } from "./asphalt.ts";
import { LEAF_METRES, LEAF_TILE, leafCutout } from "./foliage.ts";
import { mottled, litter, trodden } from "./paving.ts";
import { mosaic, weathered, worn } from "./wear.ts";
import { FIRMS, PLATES, STRIPE } from "../bake/kit/numbers.ts";
import { BEAM, CABIN, FLOOD, HABITS, INDOOR, STREET, TUFT, EMISSIVE, FACADE, GLASS, LAYERS, MARKING, SHOPGLASS, SIGN, STONES, layer, type Habit } from "../bake/layers.ts";

import { atlasBytes, atlasFormat, planParts, type AstcParts, type FileParts } from "./atlas.ts";
import type { BlockCache } from "@threert/three/content";
import { cabin, lacquer, ownFrame } from "./cabin.ts";
import { faded } from "./fade.ts";
import { facade, packed as wallOf, stuff, type Pane } from "./facade.ts";

type N = any;
export type Layers = { a: THREE.DataArrayTexture; b: THREE.DataArrayTexture };

/** What the device can do. */
export const can = { compactVaryings: false, /** Read BC7 when available. */ bc7: true, /** Begin with pictures of half the size: over a line the larger ones take as long as the city. */ small: false, /** Rays find what lacquer and glass mirror. Without them it is the sky alone. */ rays: true };
/** What makes those that began so as fine as they are. */
const larger: (() => Promise<void>)[] = [];
export async function sharpen(calm: () => Promise<void>) { for (const f of larger.splice(0)) { await calm(); await f().catch(e => console.warn(e)); } }
/** BC7 and ASTC 4x4 both use sixteen bytes per 4x4 block. Each
 * mip level contains every layer. Raw RGBA only carries the base level. */
function pictures(url: string, size: number, layers: number, compressed: boolean, plain = size,
                  parts?: FileParts, cache?: BlockCache, mobile?: AstcParts) {
  const format = atlasFormat(url.slice(url.lastIndexOf("/") + 1), compressed, can.bc7, atlasBytes(size, layers, true), parts && mobile);
  const packed = format !== "rgba";
  if (!packed) size = plain;
  if (format === "astc") parts = mobile;
  const path = url + (format === "astc" ? "-astc.bin" : packed ? ".bc7" : ".bin");
  const fromParts = parts && planParts(path, parts, atlasBytes(size, layers, packed), fetch, cache);
  const read = async (r: Response) => new Uint8Array(await r.arrayBuffer());
  const whole = async (priority: "auto" | "low" = "auto") => {
    if (fromParts) return fromParts();
    const r = await fetch(path, { priority });
    if (!r.ok) throw new Error("Cannot load texture " + path);
    return read(r);
  };
  const levels = (bytes: Uint8Array, from: number) => {
    const mips: { data: Uint8Array; width: number; height: number }[] = [];
    for (let s = from, at = 0; s >= 4; at += s * s * layers, s /= 2)
      mips.push({ data: bytes.subarray(at, at + s * s * layers), width: s, height: s });
    return mips;
  };
  return async () => {
    const small = !parts && packed && can.small ? await fetch(url + "-small.bc7").then(r => r.ok ? read(r) : undefined) : undefined;
    const width = small ? size / 2 : size, bytes = small ?? await whole();
    if (bytes.byteLength !== atlasBytes(width, layers, packed)) throw new Error("Incomplete atlas " + url);
    const codec = format === "astc" ? THREE.RGBA_ASTC_4x4_Format : THREE.RGBA_BPTC_Format;
    const t = packed ? new THREE.CompressedArrayTexture(levels(bytes, width) as any, width, width, layers, codec as any, THREE.UnsignedByteType) as unknown as THREE.DataArrayTexture : new THREE.DataArrayTexture(bytes, width, width, layers);
    if (!packed) { t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; }
    t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = !packed; t.anisotropy = 8; t.needsUpdate = true;
    if (small) larger.push(async () => {
      const m = levels(await whole("low"), size);
      t.dispose(); (t as any).image = { width: size, height: size, depth: layers }; t.mipmaps = m as any; t.needsUpdate = true;
    });
    return t;
  };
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
  const m = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.02, metalness: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide }), n: N = normalize(normalWorldGeometry), way: N = positionWorld.sub(cameraPosition), one: N = (float(1) as N).sub(clamp(abs(dot(normalize(way), n)), 0, 1)).pow(5).mul(0.96).add(0.04), both: N = one.mul(2).div(one.add(1));
  // What hands, rain and a cloth leave on it. Dirt gathers on the sill and in the corners of the frame, a cloth leaves bows, and now and
  // then there is a palm at the height of a hand, each its own. By height over the pavement: a mark stays where it is when one climbs a slope.
  const p: N = positionWorld, along: N = p.x.mul(n.z).sub(p.z.mul(n.x)).toVar(), wave = (x: N, y: N): N => sin(x).mul(sin(y)).mul(0.5).add(0.5), u: N = (uv() as N).x, v: N = (uv() as N).y, seen: N = smoothstep(26, 6, length(way)), high: N = p.y.sub(ground(p).x).toVar();
  const spot: N = along.div(1.3).toVar(), own: N = hash(vec3(floor(spot), 2.3, 5.9)).toVar(), rise: N = high.sub(own.mul(0.43).add(0.97)).toVar(), s: N = spot.fract().sub(fract(own.mul(9.47)).mul(0.5).add(0.25)).mul(1.3).add(rise.mul(own.sub(0.5)).mul(0.61)).add(sin(rise.mul(14)).mul(0.014)).toVar();
  const hands: N = smoothstep(1, 0.06, length(vec2(s.mul(11), rise.mul(5.9)))).mul(wave(s.mul(154), rise.mul(16).add(1.4)).mul(0.56).add(0.29)).mul(smoothstep(0.45, 0.88, fract(own.mul(27.13))));
  const grime: N = wave(along.mul(13.17).add(sin(p.y.mul(3.6))), p.y.mul(7.3)).toVar(), grit: N = smoothstep(0.095, 0, v).mul(grime.mul(0.28).add(0.36)).add(smoothstep(0.68, 0.08, high).mul(0.19)).add(smoothstep(0.033, 0, min(u, u.oneMinus())).mul(0.14));
  const wiped: N = wave(along.mul(4.05).add(sin(p.y.mul(2.37)).mul(1.4)), p.y.mul(3.7).add(sin(along.mul(1.7)).mul(1.9))).mul(grime).mul(0.6), water: N = smoothstep(0.74, 0.98, wave(along.mul(47).add(sin(p.y.mul(4.3)).mul(0.34)), p.y.mul(1.8))).mul(world.wet);
  const residue: N = clamp(grit.add(hands.mul(0.21)).add(wiped.mul(0.107)).add(water.mul(0.29)), 0, 1).mul(seen).toVar(), film: N = residue./* Light finds it as if nothing stood in its way, so that in the shade it would be the brightest thing in the street. */mul(0.012);
  m.roughnessNode = residue.mul(0.05).add(0.02); m.opacityNode = both.add(film).min(1); m.metalnessNode = both.div(both.add(film)); m.colorNode = mix(vec3(0.62, 0.6, 0.56), vec3(1), both.div(both.add(film)));
  // Rolled, hardened and hung in a frame: it bulges a little and has waves as wide as the rollers.
  m.normalNode = normalize((cameraViewMatrix as N).mul(vec4(n.add(vec3(n.z, 0, n.x.negate()).mul((uv() as N).x.sub(0.5).mul(0.009).add(sin(along.mul(3.9)).mul(0.0016)))).add(vec3(0, 1, 0).mul(v.sub(0.5).mul(0.008).add(sin(p.y.mul(19)).mul(0.0011)))), 0)).xyz); m.userData.threeRTThinReflection = true;
  // Rays pass; what they are told of the surface need not know the camera.
  m.userData.threeRTHitMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 1, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
  return m;
}

type Sheet = { size: number; plain?: number; parts?: FileParts };

/** Plan all three arrays first, so staged uploads report the same total
 * as parallel reads. Surface maps repeat. Signs must clamp at the edges. */
export async function loadSurfaces(base: string, cache?: BlockCache, mobile?: Promise<AstcParts | undefined>,
                                   install?: (map: THREE.DataArrayTexture) => Promise<void>) {
  const [l, s, astc] = await Promise.all([
    fetch(base + "/layers.json").then(r => r.json() as Promise<Sheet & { layers: string[]; packed?: string[] }>),
    fetch(base + "/signs.json").then(r => r.json() as Promise<Sheet & { layers: number; packed?: boolean }>),
    mobile
  ]);
  const layer = (k: string) => pictures(base + "/layers-" + k, l.size, l.layers.length, !!l.packed?.includes(k), l.plain, l.parts, cache, astc);
  const a = layer("a"), b = layer("b"), signs = pictures(base + "/signs", s.size, s.layers, !!s.packed, s.plain, s.parts, cache, astc);
  const load = async (read: typeof a, repeat: boolean) => {
    const texture = await read();
    if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    await install?.(texture);
    return texture;
  };
  const [first, second, ads] = install
    ? [await load(a, true), await load(b, true), await load(signs, false)]
    : await Promise.all([load(a, true), load(b, true), load(signs, false)]);
  return [{ a: first, b: second }, ads] as const;
}

/** By night in streets whose lamps are no lights: what whoever moves there gets of them. */
const lampless = (base: N, n: N): N => base.mul(vec3(1, 0.84, 0.6)).mul(n.y.mul(0.3).add(0.7).mul(0.13)).mul((world.night as N).mul(world.night).mul(world.lamps).mul(world.unlit));

/** People: pictures of cloth and skin, one layer to each, and clothes that take other colours. `piece`: the colour of the
 *  coat, or less than nought for that of the picture, and a number of the person's own. */
export async function folkMaterial(base: string, size: number, people: readonly { mean: readonly number[]; /** Its colours are on its corners, not in a picture. */ plain?: boolean }[], /** Mean of the white paint of the car whose picture is the last. */ car?: number): Promise<THREE.MeshStandardNodeMaterial> {
  const [a, b] = await Promise.all(["a", "b"].map(async k => { const t = new THREE.DataArrayTexture(new Uint8Array(await (await fetch(`${base}/folk-${k}.bin`)).arrayBuffer()), size, size, Math.max(1, people.length + (car ? 1 : 0))); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }));
  const m = new THREE.MeshStandardNodeMaterial(), surf: N = attribute("surf", "vec4"), piece: N = attribute("piece", "vec4"), who: N = varying(surf.a.mul(255).add(0.5).floor(), "vPerson"); who.setInterpolation?.("flat", "either");
  // People: `lamps` says how much of the way from the pose before is still to go, and was in the last frame. Cars have
  // none of it.
  const came = (read: (name: string) => N) => { const l: N = read("lamps"), d: N = read("paint").xyz.mul(255).sub(128).mul(0.2 / 127), body: N = read("surf").w.mul(255).lessThan(people.length - 0.5), of = (k: N): N => select(body, d.mul(k), vec3(0)) as N; return { now: of(l.x), before: of(l.y) }; };
  m.userData.threeRTMorph = came;
  const layer: N = int(who.add(0.5)), c: N = (texture(a, uv()) as N).depth(layer).toVar(), n: N = (texture(b, uv()) as N).depth(layer).toVar(), plain: N = people.reduce((l, p, i) => p.plain ? l.or(layer.equal(int(i))) : l, bool(false) as N).toVar(), rgb: N = select(plain, surf.rgb.pow(2.2), c.rgb.pow(2.2)).toVar(), seed: N = piece.w;
  let mean: N = vec2(0.05); people.forEach((p, i) => { mean = select(layer.equal(int(i)), vec2(p.mean[0], p.mean[1]), mean); });
  // Trousers and skirts: dark ones mostly.
  const pick: N = fract(seed.mul(37.7)), legs: N = select(pick.lessThan(0.3), vec3(0.018, 0.019, 0.022), select(pick.lessThan(0.5), vec3(0.028, 0.04, 0.085), select(pick.lessThan(0.66), vec3(0.16, 0.16, 0.165), select(pick.lessThan(0.82), vec3(0.3, 0.235, 0.16), vec3(0.075, 0.05, 0.035)))));
  const light: N = dot(rgb, vec3(0.3, 0.59, 0.11)), folds = (own: N): N => clamp(light.div(own).pow(0.7), 0.35, 2), other: N = step(0, piece.r);
  if (car) mean = select(layer.equal(int(people.length)), vec2(car, 0.05), mean);
  m.colorNode = mix(mix(rgb, piece.rgb.mul(folds(mean.x)), n.a.mul(other)), legs.mul(folds(mean.y)), c.a.mul(other)).mul(world.wet.mul(-0.25).add(1)); m.roughnessNode = n.b.max(0.45); m.metalness = 0;
  const own = showing.on ? shown(m.colorNode) : undefined; if (own) { m.colorNode = own.tint; m.emissiveNode = select(own.is, own.tint.mul(showing.light).mul(0.12), vec3(0)); m.userData.threeRTDrawn = true; }
  let lacquered: N;
  if (car) {
    // Paint and panes shine; lenses light up at night, the red ones as well when it brakes, the outer ends to signal.
    const is: N = layer.equal(int(people.length)), p: N = positionGeometry, state: N = attribute("lamps", "vec4"), dark: N = smoothstep(0.05, 0.02, light), pane: N = dark.mul(step(0.93, p.y)), red: N = smoothstep(0.12, 0.3, rgb.r.sub(rgb.g.mul(2))), front: N = step(1.9, p.x).mul(step(0.56, p.y)).mul(step(p.y, 0.82)).mul(step(0.5, abs(p.z))).mul(n.a.oneMinus()).mul(smoothstep(0.03, 0.3, light));
    const own: N = ownFrame()(normalize(positionView)).toVar(), way: N = normalize(positionWorld.sub(cameraPosition)), facing: N = abs(dot(way, normalize(normalWorldGeometry))), noise: N = sin(p.x.mul(2.9).add(seed.mul(40))).mul(sin(p.y.mul(7.3).add(p.z.mul(2.1)))).mul(0.5).add(0.5);
    const skin = lacquer({ colour: m.colorNode as N, at: p, facing, seed, noise }), inner: N = vec3(0).toVar(); lacquered = select(is, max(n.a, pane), float(0));
    m.colorNode = mix(mix(m.colorNode as N, skin.base, select(is, n.a, float(0))), vec3(0.004), select(is, pane, float(0))); m.roughnessNode = select(is, mix(mix(n.b.max(0.2), skin.rough, n.a), float(0.008), pane), n.b.max(0.45));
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
  /** The air between: what it adds where nothing else is seen, and one over the metres in which it takes two thirds. */
  /* The first is the same all round; the others turn with the angle from the sun, once to three times. */
  haze: Array.from({ length: 8 }, () => uniform(new THREE.Vector3())), thick: uniform(1 / 9000),
  /** For the air in the streets: how far down between the houses the sun reaches, in metres, and how high the eye is over the ground. */ reach: uniform(20), eye: uniform(1.7), /** 1 where the street that one stands in has no lamps that are lights of their own. */ unlit: uniform(0),
  /** How hard it rains, 0 to 1; seconds. */ rain: uniform(0), time: uniform(0),
  /** 1 while the indicators of cars are lit. */ blink: uniform(0), /** The number of the frame, 0 to 63. */ grain: uniform(0),
  /** Signed axle offsets, half track and tyre width. Zero on static bodies. */
  axles: uniformArray(Array.from({ length: RIDES }, () => new THREE.Vector4()), "vec4"),
  /** The shade that rays gather over many frames comes too late under vehicles that move. Of the nearest: middle and way, half its length and width, the height of its road, how much of it there is. */ rides: uniformArray(Array.from({ length: RIDES * 2 }, () => new THREE.Vector4()), "vec4"), riding: uniform(0, "int"),
  /** For what no ray lights: to the sun, its light, and that of the sky on level ground. */ toSun: uniform(new THREE.Vector3(0, 1, 0)), sunlight: uniform(new THREE.Color()), skylight: uniform(new THREE.Color()),
};

/** Of a place: the ground's height there, and how bright the street lamps make it, 0 to 1. */
const land: N = texture(new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGFormat, THREE.HalfFloatType)), region: N = uniform(new THREE.Vector4(0, 0, 1, 1));
export const ground = (p: N): N => land.sample(p.xz.sub(region.xy).div(region.zw)).level(0).xy;
/** Before the first picture. */
export async function loadGround(base: string): Promise<void> {
  const r = await fetch(`${base}/ground.bin`).catch(() => undefined); if (r?.ok) setGround(await r.arrayBuffer());
}
export function setGround(b: ArrayBuffer) {
  const [w, h, x, z, m] = new Int32Array(b, 0, 5), t = new THREE.DataTexture(new Uint16Array(b, 20), w, h, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; land.value = t; region.value.set(x, z, w * m, h * m);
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
const hash = (p: N): N => fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))).mul(43758.5453));
const metres = LAYERS.map(l => l[1]);

/** Scans that are of one stuff all over, and look alike at any size. */
const ALIKE = ["concrete", "concreteWorn", "plaster", "lithin", "granite", "wood", "soil", "gravel"] as const;
/** The share of a mirror's light that a surface as rough as asphalt keeps. */
const HOLLOW = 0.3;
let ordinary: THREE.DataTexture | undefined, folded: THREE.DataTexture | undefined;
function leafTile(sprigs?: () => Uint8Array) {
  let cutout = sprigs ? folded : ordinary;
  if (!cutout) {
    cutout = new THREE.DataTexture(sprigs ? sprigs() : leafCutout(), LEAF_TILE, LEAF_TILE,
      sprigs ? THREE.RGBAFormat : THREE.RedFormat);
    if (sprigs) folded = cutout; else ordinary = cutout;
    cutout.wrapS = cutout.wrapT = THREE.RepeatWrapping;
    cutout.magFilter = THREE.LinearFilter;
    cutout.minFilter = THREE.LinearMipmapLinearFilter;
    cutout.generateMipmaps = true;
    cutout.needsUpdate = true;
  }
  return cutout;
}

/** Stagger the projection by depth so overlapping branches do not have
 * identical holes. Anchor it in the world and fade to full coverage as
 * the projected leaves get too small to resolve. */
const sprays = (groups: boolean, sprigs?: () => Uint8Array): N => Fn(() => {
  const p: N = positionWorld, x: N = dFdx(p).toVar(), y: N = dFdy(p).toVar();
  const n: N = abs(cross(x, y)).toVar(), px: N = min(length(x), length(y));
  const at: N = select(n.y.greaterThan(max(n.x, n.z)),
    p.xz.add(p.y.mul(vec2(0.52, -0.21))),
    select(n.x.greaterThan(n.z), p.zy.add(p.x.mul(vec2(0.12, 0.53))), p.xy.add(p.z.mul(vec2(-0.42, 0.37))))
  ).toVar();
  // Across the street the mesh represents clumps, not individual leaves.
  // A larger projection preserves gaps when the fine texture has averaged out.
  if (groups) {
    const spray: N = texture(leafTile(), at.div(LEAF_METRES * 6));
    return vec2(spray.r.sub(smoothstep(0.16, 0.42, px).oneMinus().mul(0.42)), 1);
  }
  if (sprigs) {
    const leaf: N = (attribute("piece", "vec4") as N).w.lessThan(0);
    const sample: N = texture(leafTile(sprigs), select(leaf, uv(), at.div(LEAF_METRES))).toVar();
    const fine = smoothstep(0.015, 0.055, px).oneMinus().mul(0.52);
    const blend: N = smoothstep(0.014, 0.085, px);
    const branch = blend.mul(-0.254).add(0.46);
    const light = mix(sample.b.mul(255 / 128), 1, blend);
    return select(leaf, vec2(sample.g.sub(branch), light), vec2(sample.r.sub(fine), 1));
  }
  const sample: N = texture(leafTile(), at.div(LEAF_METRES));
  return vec2(sample.r.sub(smoothstep(0.015, 0.055, px).oneMinus().mul(0.52)), 1);
})();

/** `instanced`: a part of the kit, textured in its own space and coloured by its instance. Else a tile of the city. */
export function cityMaterial(layers: Layers, { instanced = false, leaves = false, sprigs, signs, lamps = false, passing = false }: { /** What goes, or comes, over what stands in its place: an attribute `share` says of how many of its pixels there is something. */ passing?: boolean; instanced?: boolean; /** Seen from both sides. */ leaves?: boolean; sprigs?: () => Uint8Array; signs?: THREE.DataArrayTexture; /** Cars: an attribute `lamps` says how hard each brakes, to which side it signals (-1 left, 1 right), its kind, less than 0 for none, and half its width. */ lamps?: boolean } = {}): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial();
  if (leaves) m.side = THREE.DoubleSide;
  // Others in each frame: what puts the picture together over time makes a mixture of them.
  if (passing) { const share: N = varying(attribute("share", "float"), "vShare"); share.setInterpolation?.("flat", "either"); m.maskNode = interleavedGradientNoise((screenCoordinate.xy as N).add(world.grain.mul(5.588238))).lessThan(share); }
  // Use the same gaps in the stable and fading meshes. The second channel
  // modulates light on each leaflet of a folded spray.
  const foliage: N = leaves ? sprays(!instanced, sprigs).toVar() : undefined;
  if (leaves) {
    const gaps = foliage.x.greaterThanEqual(0);
    m.maskNode = passing ? gaps.and(m.maskNode) : gaps;
  }
  const walls = !instanced && !leaves, surf: N = attribute("surf", "vec4"), carried: N = attribute("paint", "vec4"), piece: N = instanced ? attribute("piece", "vec4") : vec4(1, 1, 1, 0) as N;
  // Not interpolated: between two layers there are others.
  const flat: N = varying(surf.a.mul(255).add(0.5).floor(), "vLayer" + (lamps ? "C" : instanced ? "I" : "T")); flat.setInterpolation?.("flat", "either");
  // The numbers of a wall are one for all of it as well (facade.ts).
  const codes: N | undefined = walls ? varying(wallOf(attribute("uv", "vec2"), carried), "vWall") : undefined; codes?.setInterpolation?.("flat", "either");

  const lightLeaves = (base: N, normal: N, rough: N, cavity: N, ao: N, glow: N) => {
    const bright: N = world.toSun.mul(0.6).add(vec3(0, 1, 0)), away: N = dot(normal, bright).lessThan(0).and(world.night.lessThan(0.5)).toVar();
    normal.assign(select(away, normal.negate(), normal)); base.assign(base.mul(select(away, vec3(1.46, 1.4, 0.4), vec3(0.86, 0.87, 0.78)))); rough.assign(select(away, float(1), instanced ? rough : /* Many small ones never mirror the sun all at once. */ max(rough, 0.85)));
    // And it scatters what it takes in on both sides, so that its light hangs less on how it is turned than a wall's: a crown is a cloud, not a heap of mirrors.
    normal.assign(normalize(normal.add(normalize(bright).mul(0.75)))); base.mulAssign(1.04);
    // How much of the sky each spray sees between the others was counted when the tree was made (kit/trees.ts).
    const open: N = cavity.oneMinus().toVar(); ao.assign(open.mul(0.68).add(0.32));
    // What the others let through and hand on: rays meet crowns that are closed, and would leave them black inside.
    glow.addAssign(base.mul(open.mul(3.2).add(0.6)).mul((world.skylight as N).mul(0.06).add((world.sunlight as N).mul(0.014))).mul(vec3(1.08, 1.0, 0.76)).div(Math.PI));
  };

  const shade = Fn(() => {
    const raw: N = int(flat.add(0.5)), tinted: N = raw.greaterThanEqual(128), id: N = raw.sub(select(tinted, 128, 0)).toVar(), facing: N = walls ? id.equal(int(FACADE)).toVar() : bool(false), paint: N = walls ? select(facing, vec4(0.9, 0, 0, 0), carried).toVar() : carried;
    // The vehicle shader can need 16 varyings. Reconstruct the world normal from the
    // interpolated view normal when the device cannot pass both across the stages.
    const worldNormal = can.compactVaryings ? normalViewGeometry.transformNormalByInverseViewMatrix(cameraViewMatrix) : normalWorldGeometry;
    const nw: N = normalize(worldNormal), view: N = normalize(cameraPosition.sub(positionWorld)), own: N | undefined = instanced && !leaves ? ownFrame()(normalize(positionView)).toVar() : undefined;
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
    // The kit already encodes leaf colour, exposure to the sky and folds.
    // Keep this overdraw-heavy pass independent of facades and traffic.
    if (instanced && leaves && !showing.on) {
      const texel: N = (texture(layers.a, st.add(shift)) as N).depth(int(layer.leaf)).grad(gx, gy).toVar();
      const tint: N = surf.rgb.pow(2.2).mul(select(tinted, piece.rgb, vec3(1)));
      const colour: N = tint.mul(texel.rgb.mul(texel.rgb).mul(2.8).add(0.3)).toVar();
      if (sprigs) colour.mulAssign(foliage.y);
      const base: N = mix(vec3(dot(colour, vec3(0.25, 0.68, 0.07))), colour, 1.1).max(0.002).mul(vec3(1.15, 1.07, 0.94)).toVar();
      const wet: N = world.wet.mul(nw.y.max(0).mul(0.75).add(0.25));
      base.mulAssign(paint.g.mul(-0.4).add(1).mul(wet.mul(-0.38).add(1)));
      const normal: N = nw.toVar(), rough: N = paint.r.max(0.74).mul(wet.mul(-0.45).add(1)).toVar();
      const ao: N = float(1).toVar(), glow: N = vec3(0).toVar();
      lightLeaves(base, normal, rough, paint.g, ao, glow);
      return Surface(vec4(base, ao), vec4(glow, rough), vec4(normal, 0));
    }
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
    const a: N = (texture(layers.a, q) as N).depth(tex as N).grad(gx.div(size), gy.div(size)).toVar(), b: N = (texture(layers.b, q) as N).depth(tex).grad(gx.div(size), gy.div(size)).toVar();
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
    const cavity: N = clamp(crease.add(footed), 0, 1), edge: N = paint.b, metalLayer: N = tex.equal(int(layer.metal)).or(tex.equal(int(layer.paint)));
    // Of a casting, a cabinet, a car's door and a mirror, the smoother one has less of the grain that was scanned. Coats of paint fill it.
    const grain: N = select(plain, float(0), select(metalLayer, smoothstep(0.2, 0.5, paint.r).mul(select(tex.equal(int(layer.paint)), float(0.45), float(1))), /* Sprayed render is fine-grained: what its scan has of it is lit from the side. */ select(tex.equal(int(layer.lithin)), float(0.35), float(1)))).toVar();
    const base: N = select(plain, tint, tint.mul(mix(vec3(1), a.rgb.mul(a.rgb).mul(4), grain.mul(0.75).add(0.25)))).toVar();
    // Paving has been trodden for years; the scans are of new stones.
    base.mulAssign(select(flatY.and(tex.equal(int(layer.paverSlab)).or(tex.equal(int(layer.paverBlock))).or(tex.equal(int(layer.stonePave)))), vec3(0.59, 0.585, 0.573), vec3(1)));
    const rough: N = select(plain, paint.r, select(metalLayer, paint.r.mul(b.b.mul(0.7).add(0.62)), b.b.mul(paint.r.mul(0.5).add(0.55)))).toVar();
    rough.assign(select(flatY.and(tex.equal(int(layer.paverSlab)).or(tex.equal(int(layer.paverBlock))).or(tex.equal(int(layer.stonePave)))), rough.max(0.8), rough));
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
    // Rain washes leaves. Light goes through them as well as back: from either side one shows about as much of both, 0.17 of it together.
    if (leaves) base.assign(mix(vec3(dot(base, vec3(0.25, 0.68, 0.07))), base, 1.12).max(0.002).mul(vec3(1.8, 1.69, 1.48)));
    base.mulAssign(mix(vec3(1), vec3(0.46, 0.42, 0.37), grime.mul(select(plain, float(0), float(0.85)))));
    // On the ground dirt is damp and holds together: it ends in an edge that follows the grain, dark by the wall, thin further out.
    if (!instanced) { const caked: N = smoothstep(0.3, 0.75, cavity.add(a.a.sub(0.5).mul(0.55)).add(thin.sub(0.5).mul(0.3))).mul(select(flatY.and(plain.not()), float(1), float(0.5))); base.mulAssign(mix(vec3(1), vec3(0.5, 0.47, 0.43), caked)); }
    /** How much water a wall keeps here. */ const damp: N = float(0).toVar();
    if (!instanced) { const laid: N = select(tex.equal(int(layer.granite)).or(metalLayer).or(tex.equal(int(layer.concrete))), float(0.2), float(0.05)); base.mulAssign(panel.x.mul(laid).add(1).mul(panel.w.mul(streak).mul(-0.22).add(1))); 
      If(sides.and(plain.not()).and(metalLayer.not()).and(stone.not()), () => {
        weathered({ layers, st, gx, gy, base, rough, high: positionWorld.y.sub(ground(positionWorld).x), south: nw.z, cavity, lip: panel.w, streak, damp });
        const square: N = tex.equal(int(layer.tile45)); If(square.or(tex.equal(int(layer.tile45x95))), () => { mosaic({ st, gx, gy, base, rough, damp, streak, panel, hash, square }); });
      });
      base.assign(mix(base, base.mul(0.22), joint)); }
    if (!instanced) base.assign(mix(base, clean.mul(slow.mul(0.3).add(0.8)), select(stone, float(0.8), float(0))));
    const indoor: N = id.equal(int(INDOOR)); base.mulAssign(select(indoor, float(1), slow.mul(select(flatY, float(0.07), float(0.26))).add(select(flatY, float(0.95), float(0.87))))); if (!instanced) base.mulAssign(select(indoor, float(1), vast.mul(select(flatY, float(0.24), float(0.36))).add(select(flatY, float(0.85), float(0.82)))));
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
          trodden({ layers, hash, st, gx, gy, px, cell, inner, dims, grain: a.a, base, rough });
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
      // Rain runs down it and dries, dust lies along the sill: a thin grey over what it shows. It is a surface like others, in the shade when its wall is.
      const film: N = clamp(thin.sub(0.42).mul(0.5).max(0).add(slow.sub(0.3).max(0).mul(0.05)).add(select(loose.or(grand), float(0), smoothstep(0.22, 0, on.y).mul(0.06))), 0, 0.16).mul(select(shop, float(0.5), float(1))).toVar();
      glow.assign(room.mul(through).mul(film.oneMinus())); 
      // Both at once: a mirror, and behind it cloth that the light reaches through the glass and leaves again through it.
      const mirror: N = sheen.mul(film.mul(2).oneMinus()), bounced: N = cloth.mul(through).mul(through).mul(seen).mul(0.74).mul(film.oneMinus()).add(vec3(0.3, 0.29, 0.27).mul(film)); base.assign(mirror.add(bounced)); metal.assign(clamp(dot(mirror, vec3(1)).div(dot(mirror.add(bounced), vec3(1))), 0, 1)); rough.assign(slow.mul(0.012).add(0.008).add(film.mul(0.1))); ao.assign(1);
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
      const g: N = (texture(signs, at) as N).depth(sheet).toVar(), c: N = g.rgb.pow(2.2).toVar();
      // A print on a wall has had its years of sun, and the soot of as many runs down it.
      if (!instanced) { c.assign(faded(c, paint.b)); c.mulAssign(mix(vec3(1), vec3(0.52, 0.48, 0.41), paint.b.mul(streak.mul(0.9).add(slow.mul(0.4))).clamp(0, 0.7))); }
      base.assign(c.mul(tint).mul(select(firm, float(1), float(0.9)))); rough.assign(0.35); metal.assign(0); ao.assign(1); glow.assign(c.mul(tint).mul(paint.a).mul(world.lamps).mul(mix(float(0.12), float(2.2), world.night)));
    });
    /** How much of road paint there is. */ const painted: N = float(0).toVar();
    if (!instanced) If(paintOn.and(min(tint.r, min(tint.g, tint.b)).greaterThan(0.19)), () => {
      // White lines are a thin coat with the stones of the road in it. Rubber and coloured lanes keep their own binder, below.
      const { coverage, reflectance, roughness } = whitePaint({ layers, st, gx, gy, paint, slow }, aggregate);
      base.assign(mix(base, tint.mul(reflectance), coverage)); rough.assign(mix(rough, roughness, coverage)); metal.assign(0); normal.assign(normalize((mix as N)(normal, nw, coverage.mul(0.43)))); ao.assign(mix(ao, 1, coverage.mul(0.47))); painted.assign(coverage);
    }).ElseIf(paintOn, () => {
      // Paint lies on the stones of the road and goes from their tops first, `cavity` says how much of it is gone; what is left holds
      // together in flakes, and is grey where wheels have gone over it. Rubber is such a paint, too.
      const grain = (l: number, m: number): N => (texture(layers.a, st.div(m)) as N).depth(int(l)).grad(gx.div(m), gy.div(m)), foot: N = clamp(length(gx).add(length(gy)).mul(7), 0, 1), dark: N = step(dot(tint, vec3(0.33)), 0.04), top: N = dot(grain(layer.asphalt, 3).rgb, vec3(0.33)).toVar();
      const flake: N = grain(layer.sheet, 0.83).a.mul(0.55).add(grain(layer.sheet, 2.3).a.mul(0.45)), fine: N = top.mul(0.6).add(dot(grain(layer.asphalt, 1.7).rgb, vec3(0.33)).mul(0.4)).sub(0.5).mul(1.5).add(0.5), n: N = smoothstep(0.32, 0.68, flake).mul(mix(float(0.32), float(0.15), dark)).add(smoothstep(0.25, 0.75, fine).mul(mix(float(0.68), float(0.85), dark))), split: N = smoothstep(0.37, 0.22, grain(layer.asphaltWorn, 2.3).g).mul(dark.oneMinus()).toVar(), beside: N = smoothstep(0.47, 0.36, (texture(layers.a, st.div(2.3)) as N).depth(int(layer.asphaltWorn)).grad(gx.div(2.3).add(vec2(0.012, 0)), gy.div(2.3).add(vec2(0, 0.012))).g).mul(dark.oneMinus()), /* The road cracks and the paint with it: it breaks along the crack and comes off beside it first. */ worn: N = clamp(paint.g.mul(0.5).add(beside.mul(paint.g.mul(0.9).add(0.1)).mul(0.2)), 0, 1).toVar(), gone: N = worn.mul(1.2).add(0.04), soft: N = mix(float(0.04), float(0.2), foot), left: N = smoothstep(gone.sub(soft), gone.add(soft), n).mul(mix(smoothstep(0, 0.4, n.sub(worn.mul(0.7))).mul(0.35).add(0.65), float(0.8), dark)).mul(split.mul(smoothstep(0.02, 0.2, paint.g)).mul(0.85).oneMinus()).toVar();
      const run: N = exp(paint.a.mul(2).sub(0.76).div(0.3).pow(2).negate()).mul(clamp(float(0.92).sub(paint.r).div(0.6), 0, 1)), soiled: N = smoothstep(0.34, 0.7, slow.mul(0.45).add(flake.mul(0.55))).mul(0.55).add(run.mul(0.6)).add(worn.mul(0.35)).add(fine.oneMinus().mul(0.18)).mul(dark.oneMinus()).clamp(0, 1), coat: N = tint.mul(slow.mul(0.2).add(0.8)).mul(mix(vec3(0.96), vec3(0.52, 0.51, 0.49), soiled));
      base.assign(mix(base, coat, left)); rough.assign(mix(rough, mix(float(0.6), float(0.5), dark), left)); metal.assign(0); normal.assign(normalize((mix as N)(normal, nw, left.mul(0.5)))); ao.assign(mix(ao, 1, left.mul(0.5))); painted.assign(left.mul(dark.oneMinus()));
    });
    if (walls) If(facing, () => { const { base: b1, rough: r1, metal: m1, ao: a1, glow: g1, much } = bare.mean; base.assign(mix(base, b1, much)); rough.assign(mix(rough, r1, much)); metal.assign(mix(metal, m1, much)); ao.assign(mix(ao, a1, much)); glow.assign(mix(glow, g1, much)); normal.assign(normalize((mix as N)(normal, nw, much))); });
    if (lamps) glow.addAssign(lampless(base, nw).mul(metal.mul(-0.6).add(1)));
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
    const soaked: N = world.wet.mul(select(plain, float(0), mix(damp.mul(0.33).add(0.25), float(1), up)));
    base.mulAssign(mix(float(1), mix(float(0.52), float(0.8), metal), soaked));
    rough.assign((mix as N)(rough, (mix as N)(rough.mul(0.5), float(0.03), pool), soaked)); normal.assign(normalize((mix as N)(normal, nw, soaked.mul(pool.mul(0.7).add(0.3)))));
    // Drops make rings in what stands.
    if (!instanced) If(world.rain.mul(up).greaterThan(0.02), () => {
      const near: N = clamp(float(1.4).sub(length(cameraPosition.sub(positionWorld)).div(18)), 0, 1), rings = (k: number): N => { const g: N = positionWorld.xz.mul(k === 0 ? 2.6 : 3.7).add(k * 3.3), c: N = floor(g), r: N = hash(vec3(c, k)), age: N = fract(world.time.mul(1.15).add(r)), turn: N = floor(world.time.mul(1.15).add(r)), at: N = vec2(hash(vec3(c, turn)), hash(vec3(c.yx, turn.add(5)))).mul(0.6).add(0.2), d: N = fract(g).sub(at), l: N = length(d), wave: N = sin(l.mul(46).sub(age.mul(24))).mul(smoothstep(0.09, 0, abs(l.sub(age.mul(0.42))))).mul(age.oneMinus()).mul(step(r, world.rain.mul(0.9).add(0.1))); return d.div(l.add(1e-3)).mul(wave); };
      const w: N = rings(0).add(rings(1)).mul(near).mul(soaked).mul(0.3); normal.assign(normalize(normal.add(vec3(w.x, 0, w.y))));
    });
    // Between the road and a vehicle's floor, a hand and a half apart, comes only the sky that is seen past its edges; and its side stands before half of what is beside it.
    if (!instanced) If((world.riding as N).greaterThan(0).and(up.greaterThan(0.5)), () => {
      const open: N = float(1).toVar(), contact: N = float(0).toVar();
      Loop({ start: int(0), end: world.riding as N, type: "int", condition: "<" }, ({ i }: { i: N }) => {
        const a: N = (world.rides as N).element(i.mul(2)), c: N = (world.rides as N).element(i.mul(2).add(1));
        const to: N = positionWorld.xz.sub(a.xy), along: N = dot(to, a.zw), side: N = abs(to.x.mul(a.w).sub(to.y.mul(a.z)));
        const q: N = vec2(abs(along), side).sub(c.xy.sub(0.12)), height: N = abs(positionWorld.y.sub(c.z));
        If(max(q.x, q.y).lessThan(1.6).and(height.lessThan(0.9)), () => {
          const d: N = length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(0.12), H: N = float(1.35);
          const seen: N = select(d.lessThan(0), float(0.03).div(d.mul(d).add(0.06)), float(0.5).add(d.div(sqrt(d.mul(d).add(H.mul(H)))).mul(0.5)));
          open.assign(min(open, mix(float(1), seen, (c.w as N).mul(smoothstep(1.6, 0.3, d)))));
          if (!can.rays) {
            // The sun map and sky term both miss the narrow contact at each
            // tyre. Evaluate four soft footprints in the vehicle's road plane.
            const w: N = (world.axles as N).element(i);
            const x: N = min(abs(along.sub(w.x)), abs(along.sub(w.y))).mul(3.9);
            const z: N = side.sub(w.z).div(w.w.mul(0.6).add(0.09));
            const tyre: N = step(0.01, w.w).div(x.mul(x).add(z.mul(z)).add(1));
            const floor: N = smoothstep(-0.43, 0.39, d).oneMinus().mul(0.38);
            const fade: N = smoothstep(0.24, 0.72, height).oneMinus().mul(smoothstep(0.5, 0.88, up));
            contact.assign(max(contact, floor.add(tyre.mul(0.53)).mul(fade)));
          }
        });
      });
      ao.mulAssign((open.mul(0.96).add(0.04) as N).pow(0.55));
      if (!can.rays) base.mulAssign(contact.oneMinus());
    });
    if (leaves) lightLeaves(base, normal, rough, cavity, ao, glow);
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
