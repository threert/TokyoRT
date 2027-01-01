// The surface of a road, as wide as the world: grey where it is old, dark where it was laid anew, cracked only where it is
// old, polished and black with rubber where wheels go, dark with oil between them. What a place is, is baked by the half
// metre (bake/city/lanes.ts): `paint.r` how much is driven there, `paint.a` how far the middle of the lane is.
import type * as THREE from "three/webgpu";
import { If, abs, clamp, cos, dot, exp, float, floor, fract, length, max, mix, min, sin, smoothstep, step, texture, vec2, vec3, vec4 } from "three/tsl";
import { layer } from "../bake/layers.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;
/** How much light a road gives back, from one laid this year to one of ten: the mean of the two scans is 0.061 and 0.105, clean and worn. */ const NEW = 0.05, OLD = 0.11;
const hash = (p: N): N => fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))).mul(43758.5453));
export type Road = { layers: { a: THREE.DataArrayTexture; b: THREE.DataArrayTexture }; /** Metres on the ground, and how they change from pixel to pixel. */ st: N; gx: N; gy: N; tint: N; paint: N; /** `paint.a` from pixel to pixel: taken outside of any branch. */ step: N; /** Noise over some metres and over tens of them. */ slow: N; vast: N };
/** `relief`: the slope in xy, 0.5 for none, and in w what light reaches the bottom.
 * The paint carries the same stones, fine contrast, wheel track and crack depth as the exposed road. */
export function asphalt({ layers, st, gx, gy, tint, paint, step: turn, slow, vast }: Road): { base: N; rough: N; relief: N; aggregate: N } {
  const at = (t: THREE.DataArrayTexture, l: number, S: number, off: N = vec2(0)): N => (texture(t, st.div(S).add(off)) as N).depth(l).grad(gx.div(S).mul(l === layer.asphalt ? 0.45 : 1), gy.div(S).mul(l === layer.asphalt ? 0.45 : 1));
  const px: N = max(abs(gx.x).add(abs(gx.y)), abs(gy.x).add(abs(gy.y))).max(1e-5).toVar();
  // The scan is three metres wide. Every few metres it is taken from another place, one melting into the next where the stones allow it.
  const l: N = vast.mul(0.7).add(slow.mul(0.3)).mul(9).toVar(), f: N = fract(l).toVar(), i0: N = floor(l.add(0.5)), i1: N = floor(l), o0: N = sin(vec2(3.1, 7.3).mul(i0)).toVar(), o1: N = sin(vec2(3.1, 7.3).mul(i1)).toVar();
  const c0: N = at(layers.a, layer.asphalt, 3, o0).toVar(), c1: N = at(layers.a, layer.asphalt, 3, o1).toVar(), w: N = smoothstep(0.4, 0.6, min(f, f.oneMinus()).mul(2).sub(dot(c0.rgb.sub(c1.rgb), vec3(0.4)))).toVar();
  const scan: N = mix(c0, c1, w).toVar(), relief: N = mix(at(layers.b, layer.asphalt, 3, o0), at(layers.b, layer.asphalt, 3, o1), w).toVar();
  const grey: N = dot(tint, vec3(0.3, 0.59, 0.11)), age: N = clamp(grey.sub(0.032).div(0.085), 0, 1).toVar(), tar: N = step(paint.r, 0.2).toVar(), use: N = clamp(float(0.92).sub(paint.r).div(0.6), 0, 1).mul(tar.oneMinus()).toVar(), off: N = paint.a.mul(2.008).toVar();
  const stone: N = dot(scan.rgb, vec3(0.3, 0.59, 0.11)).toVar(), tone: N = stone.mul(stone).mul(4).toVar();
  // Weather: over tens of metres it pales, and has blots where water stood.
  const patchy: N = smoothstep(0.42, 0.74, slow), broad: N = smoothstep(0.42, 0.74, vast), old: N = clamp(age.mul(0.7).add(patchy.mul(0.1).add(broad.mul(0.35)).mul(age.mul(0.7).add(0.3))), 0, 1).toVar();
  // Stones as wide as a finger, pale in dark tar; a second size of them, turned, so that they are not all one scan's.
  // That scan has cracks of its own, that would run through everything: only what is finer than they are is taken.
  const spin = (v: N): N => vec2(v.x.mul(0.36).sub(v.y.mul(0.93)), v.x.mul(0.93).add(v.y.mul(0.36))).div(2.9), fine = (blur: number): N => dot((texture(layers.a, spin(st)) as N).depth(layer.asphaltWorn).grad(spin(gx).mul(blur).add(blur > 1 ? vec2(0.007, 0) : vec2(0)), spin(gy).mul(blur).add(blur > 1 ? vec2(0, 0.007) : vec2(0))).rgb, vec3(0.3, 0.59, 0.11));
  const small: N = fine(1).div(fine(2).max(0.08)).clamp(0.2, 2.6).toVar(), pebbles: N = scan.rgb.mul(scan.rgb).mul(4).mul(small.mul(small)).mul(/* Here and there one of them is a pale one, or broken so that it shines, and it is seen from far. */ smoothstep(0.55, 0.75, stone).mul(smoothstep(0.8, 1.4, small)).mul(2.4).add(0.9)).toVar();
  const base: N = tint.div(grey.max(0.01)).mul(mix(vec3(0.8), pebbles, mix(float(0.95), float(1.2), old)).clamp(0.08, 4)).mul(mix(vec3(1, 0.987, 0.97), vec3(1, 0.984, 0.945), old).mul(mix(float(NEW), float(OLD), old))).toVar();
  const blot: N = smoothstep(0.4, 0.2, at(layers.a, layer.concreteWorn, 5.3).a).toVar(); base.mulAssign(blot.mul(-0.17).add(1));
  // New asphalt is smooth with tar round every stone; it goes with the years, and leaves hollows between them.
  const rough: N = mix(float(0.8), float(0.94), old).sub(blot.mul(0.07)).add(stone.sub(0.5).mul(-0.16)).toVar();
  // Cracks, where it is old: they run for a while and heal.
  const cracked: N = smoothstep(0.62, 0.86, at(layers.a, layer.sheet, 13.7, vec2(0.31, 0.77)).a).mul(smoothstep(0.35, 0.75, age)).mul(tar.oneMinus()).toVar();
  const fracture: N = float(0).toVar();
  If(cracked.greaterThan(0.01), () => { const lines: N = mix(at(layers.a, layer.asphaltWorn, 3, o0), at(layers.a, layer.asphaltWorn, 3, o1), w), deep: N = smoothstep(0.33, 0.17, lines.g).mul(cracked).toVar(); fracture.assign(deep); base.mulAssign(deep.mul(-0.62).add(1)); relief.w.mulAssign(deep.mul(-0.4).add(1)); });
  // Wheels: two tracks in each lane, in streaks that run along it, as nobody drives quite where the last one did.
  const streaks = (S: number, k: number): N => { const c: N = vec2(off.div(S).add(k), st.x.add(st.y.mul(0.83)).div(31).add(k)); return (texture(layers.a, c) as N).depth(layer.sheet).grad(vec2(turn.x.mul(2.008).div(S), gx.x.add(gx.y.mul(0.83)).div(31)), vec2(turn.y.mul(2.008).div(S), gy.x.add(gy.y.mul(0.83)).div(31))).a; };
  const streak: N = streaks(3.1, 0.13).toVar(), track: N = exp(off.sub(0.76).div(0.27).pow(2).negate()).mul(use).mul(streak.mul(1.2).add(0.45)).clamp(0, 1).toVar(), oil: N = smoothstep(0.62, 0.12, off).mul(use).mul(patchy.mul(0.5).add(0.5)).toVar();
  // Tops of stones are rubbed: on old asphalt rubber lies on them and darkens it, on new asphalt the tar has gone from them and they show.
  // Of a road that is neither there is little: between the two the tracks would not be seen at all.
  base.mulAssign(mix(vec3(1), mix(vec3(1.5, 1.49, 1.45), vec3(0.56, 0.56, 0.57), smoothstep(0.44, 0.58, old)), track.mul(streak.mul(0.7).add(0.55).clamp(0, 1))));
  base.mulAssign(mix(vec3(1), vec3(0.4, 0.396, 0.4), oil)); base.mulAssign(smoothstep(1.1, 1.75, off).mul(use).mul(0.3).add(1));
  // Dust and rubber lie in long streaks, a hand to a metre wide.
  const lane: N = streaks(0.83, 0.57).sub(0.664).mul(0.8).add(streaks(4.7, 0.29).sub(0.664).mul(0.9)).mul(use.mul(0.75).add(0.25)).toVar(); base.mulAssign(vec3(1.05, 1, 0.92).mul(lane).mul(0.62).exp());
  const rubbed: N = smoothstep(0.75, 1.5, tone.mul(small)).toVar();
  rough.assign(mix(rough, mix(float(0.84), float(0.5), rubbed), track.mul(streak.mul(0.8).add(0.45)).clamp(0, 1))); rough.assign(mix(rough, mix(float(0.8), float(0.6), rubbed), oil.mul(0.6)));
  relief.xy.assign(mix(relief.xy, vec2(0.5), track.mul(0.2)));
  // Drops of oil, most of them where engines are: as small as a coin, now and then as a plate.
  const drops = (S: number, r0: number, r1: number, salt: number): N => { const c: N = st.div(S).toVar(), k: N = floor(c).toVar(), one: N = hash(vec3(k, salt)), two: N = hash(vec3(k, salt + 2.3)), r: N = hash(vec3(k, salt + 4.1)).pow(3).mul(r1 - r0).add(r0).toVar(), d: N = length(fract(c).sub(vec2(one, two).mul(0.6).add(0.2)) as N).mul(S).mul(stone.sub(0.5).mul(1.1).add(1)); return clamp(r.sub(d).div(px.max(r.mul(0.3))).add(0.5), 0, 1).mul(clamp(r.mul(2).div(px), 0, 1)).mul(step(hash(vec3(k, salt + 7.7)), oil.mul(0.9).add(0.05))); };
  const drop: N = max(drops(0.37, 0.008, 0.05, 3.1), drops(1.9, 0.04, 0.24, 23.9).mul(0.7)).toVar(); base.mulAssign(drop.mul(-0.62).add(1)); rough.assign(mix(rough, 0.5, drop.mul(0.8)));
  // What cracks and seams are poured full of.
  base.assign(mix(base, vec3(0.0125, 0.0125, 0.0135).mul(tone.mul(0.3).add(0.8)), tar)); /* Tyres have dulled it: a mirror would be a white line to whoever looks along the road. */ rough.assign(mix(rough, float(0.78).sub(rubbed.mul(0.12)), tar)); relief.assign(mix(relief, vec4(0.5, 0.5, relief.z, 1), tar.mul(0.45)));
  return { base, rough, relief, aggregate: vec4(stone, small, track, fracture) };
}

/** White thermoplastic. The large stains in an asphalt sample do not
 * travel through the pigment. Its cracks and high stones do. All texture
 * reads have explicit gradients because the call site varies per pixel. */
export function whitePaint({ layers, st, gx, gy, paint, slow }: Pick<Road, "layers" | "st" | "gx" | "gy" | "paint" | "slow">, aggregate: N) {
  // Break the tile period in world space. Carry the derivative of the
  // displacement through the texture lookup, including at grazing angles.
  const coarse = (v: N) => vec2(dot(v, vec2(0.34, -0.39)), dot(v, vec2(0.55, 0.26)));
  const fine = (v: N) => vec2(dot(v, vec2(0.47, 1.67)), dot(v, vec2(1.37, -0.38)));
  const phase: N = fine(st).toVar(), freq: N = coarse(st).toVar();
  const uvw: N = st.add(sin(phase).mul(0.132)).add(sin(freq).mul(0.38)).toVar();
  const jac = (g: N): N => g.add(cos(phase).mul(0.132).mul(fine(g)))
    .add(cos(freq).mul(0.38).mul(coarse(g))).toVar();
  const du: N = jac(gx), dv: N = jac(gy);
  const at = (s: number): N => (texture(layers.a, uvw.div(s)) as N).depth(layer.sheet).grad(du.div(s), dv.div(s)).a;
  const footprint: N = clamp(length(gx).add(length(gy)).mul(6.7), 0, 1).toVar();
  const running: N = aggregate.z;
  // Measured heights are centred on 0.67 in the sheet and 0.5 on the
  // stones. The finer layer is divided by its neighbourhood in asphalt().
  const small: N = at(0.81).sub(0.67).toVar();
  const grain: N = aggregate.y.sub(1).clamp(-0.32, 0.32).toVar();
  const patch: N = at(6.73).sub(0.67).mul(2.15).clamp(-0.5, 0.5).toVar();
  const worn: N = paint.g.mul(0.67).add(running.mul(0.15)).add(patch.mul(0.17)).clamp(0, 1).toVar();
  const chip: N = aggregate.x.sub(0.5).clamp(-0.08, 0.085);
  const gravel: N = grain.mul(0.98).add(chip.mul(0.20)).toVar();
  const tooth: N = gravel.mul(1.7).add(small.mul(0.545)).toVar();
  const soft: N = footprint.mul(0.09).add(0.058);
  const shell: N = smoothstep(soft.negate(), soft, tooth.mul(0.55).add(worn.mul(-0.28).add(0.274))).toVar();
  const coverage: N = shell.mul(worn.mul(-0.105).add(1)).mul(aggregate.w.mul(-0.92).add(1)).toVar();
  const stain: N = smoothstep(-0.124, 0.15, tooth.add(patch.mul(0.064)));
  const reflectance: N = mix(float(0.553), float(0.971), stain).add(tooth.mul(1.88))
    .sub(worn.mul(0.16)).sub(running.mul(0.086)).add(slow.mul(0.06)).clamp(0.386, 1.09).toVar();
  const roughness: N = clamp(gravel.mul(0.2).add(worn.mul(0.11)).sub(running.mul(0.095)).add(0.58), 0.44, 0.86);
  return { coverage, reflectance, roughness };
}
