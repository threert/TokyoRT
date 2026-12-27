// What the years do to painted metal out of doors: the sun pales it, not everywhere alike; water runs down it and leaves
// its way behind; it chips where things knock against it, low down and along edges, to the primer or to the rust under it;
// the street throws up dust. How much of it all a thing has is its own.
import type * as THREE from "three/webgpu";
import { abs, clamp, dot, exp, fract, max, mix, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import { layer } from "../bake/layers.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;
export type Wear = { layers: { a: THREE.DataArrayTexture; b: THREE.DataArrayTexture }; /** Metres on the surface, and how they change from pixel to pixel. */ st: N; gx: N; gy: N; /** Metres over the ground. */ high: N; /** The way it faces, 1 straight up. */ up: N; /** 0 to 1, of the thing itself. */ age: N; /** How sharp its edges are here, how deep in a corner it lies. */ edge: N; cavity: N; base: N; rough: N };
export function worn({ layers, st, gx, gy, high, up, age, edge, cavity, base, rough }: Wear): { base: N; rough: N; bare: N } {
  const own: N = vec2(age.mul(17.3), age.mul(9.1)), at = (x: number, y: number): N => (texture(layers.a, st.div(vec2(x, y)).add(own)) as N).depth(layer.concreteWorn).grad(gx.div(vec2(x, y)), gy.div(vec2(x, y))).a;
  const years: N = fract(age.mul(7.3)).mul(0.65).add(0.35).toVar(), upright: N = smoothstep(0.7, 0.3, abs(up)).toVar(), cloud: N = at(2.7, 2.7).toVar(), spots: N = at(0.62, 0.62).toVar(), run: N = at(0.55, 7.5).toVar();
  const low: N = exp(high.max(0).div(-0.4)).toVar(), grey: N = dot(base, vec3(0.3, 0.59, 0.11)).toVar();
  // Colours pale more than white and black do.
  const pale: N = smoothstep(0.35, 0.75, cloud).mul(0.5).add(0.5).mul(years).mul(0.3).toVar(), out: N = mix(base, mix(vec3(grey), base, 0.72).mul(1.12).add(0.016), pale).toVar();
  const wet: N = smoothstep(0.5, 0.22, run).mul(upright).mul(years.mul(0.34).add(0.07)).mul(smoothstep(0.2, 0.7, cloud).mul(0.8).add(0.35)).toVar();
  out.mulAssign(mix(vec3(1), vec3(0.5, 0.455, 0.39), wet));
  const film: N = max(smoothstep(0.55, 0.0, high.add(cloud.sub(0.5).mul(0.55))).mul(upright).mul(0.42), smoothstep(0.55, 0.95, up).mul(0.34)).mul(years.mul(0.6).add(0.4)).toVar();
  out.assign(mix(out, vec3(0.17, 0.155, 0.132), film));
  // Paint comes off in flakes: a few large ones close together, hardly any elsewhere.
  const often: N = smoothstep(0.52, 0.8, cloud).mul(0.45).add(low.mul(0.3)).add(edge.mul(0.4)).add(cavity.mul(0.3)).mul(years).toVar(), limit: N = often.mul(0.27).add(0.012).toVar();
  const bare: N = smoothstep(limit.add(0.025), limit, spots).toVar(), round: N = smoothstep(limit.add(0.085), limit.add(0.02), spots).mul(bare.oneMinus()).toVar(), rusty: N = step(0.42, fract(age.mul(23.7)));
  out.assign(mix(out, out.mul(mix(vec3(0.86), vec3(0.74, 0.55, 0.4), rusty)), round.mul(0.6)));
  out.assign(mix(out, mix(vec3(0.2, 0.195, 0.185), vec3(0.078, 0.036, 0.02), rusty.mul(smoothstep(limit, limit.mul(0.5), spots).mul(0.5).add(0.5))), bare));
  return { base: out, rough: clamp(rough.add(cloud.sub(0.45).mul(0.42)).add(wet.mul(0.5)).add(film.mul(0.8)).add(bare.mul(0.4)), 0.22, 0.96), bare };
}

/** Walls: no two square metres of one have had the same sun and rain. From an arm's length to a storey they depart from their mean by a tenth, darker and
 *  browner where water keeps running, paler where it washes them. */
export function weathered({ layers, st, gx, gy, base, rough }: { layers: Wear["layers"]; st: N; gx: N; gy: N; base: N; rough: N }) {
  const mean = 0.664, at = (x: number, y: number, o: number): N => (texture(layers.a, st.div(vec2(x, y)).add(o)) as N).depth(layer.sheet).grad(gx.div(vec2(x, y)), gy.div(vec2(x, y))).a.sub(mean);
  const m: N = at(0.83, 1.1, 0.21).mul(0.35).add(at(2.7, 3.3, 0.47).mul(0.6)).add(at(9.3, 11.7, 0.83).mul(0.75)).add(at(0.61, 6.3, 0.11).mul(0.18)).mul(0.6).toVar();
  base.mulAssign((vec3(0.92, 1, 1.16).mul(m) as N).exp()); rough.assign(clamp(rough.add(m.mul(0.25)), 0.1, 0.98));
}
