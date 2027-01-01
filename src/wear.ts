// What the years do to painted metal out of doors: the sun pales it, not everywhere alike; water runs down it and leaves
// its way behind; it chips where things knock against it, low down and along edges, to the primer or to the rust under it;
// the street throws up dust. How much of it all a thing has is its own.
import type * as THREE from "three/webgpu";
import { abs, clamp, dot, exp, float, floor, fract, max, min, mix, select, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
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

/** Wall exposure in world space. The north face dries slowly. The seam above
 *  a panel feeds narrow runs, and street splash ends below a knee. These
 *  are wear priors, independent of where the camera or the current sun is. */
export function weathered({ layers, st, gx, gy, base, rough, high, south, cavity, lip, streak, damp }:
  Pick<Wear, "layers" | "st" | "gx" | "gy" | "base" | "rough" | "high" | "cavity"> &
  { south: N; lip: N; streak: N; damp: N }) {
  const at = (x: number, y: number, o: number): N => (texture(layers.a, st.div(vec2(x, y)).add(o)) as N)
    .depth(layer.sheet).grad(gx.div(vec2(x, y)), gy.div(vec2(x, y))).a.sub(0.664);
  // Use the same four filtered reads for reflectance and water retention.
  const patch: N = at(0.83, 1.1, 0.21).toVar(), bay: N = at(2.7, 3.3, 0.47).toVar();
  const wall: N = at(9.3, 11.7, 0.83).toVar(), run: N = at(0.61, 6.3, 0.11).toVar();
  const shade: N = south.mul(-0.5).add(0.5).toVar();
  const splash: N = smoothstep(0.62, 0.06, high.add(patch.mul(0.62)));
  const drain: N = smoothstep(-0.04, 0.21, run.negate().add(streak.mul(0.14))).toVar();
  const retained: N = cavity.mul(0.46).add(lip.mul(0.66)).add(splash.mul(0.68)).add(shade.mul(0.15));
  damp.assign(clamp(retained.mul(drain.mul(0.7).add(0.56)).mul(shade.mul(0.34).add(0.83)), 0, 1));
  const relief: N = patch.mul(0.48).add(bay.mul(0.47)).add(wall.mul(0.43)).add(run.mul(0.18)).toVar();
  base.mulAssign((vec3(0.92, 1, 1.16).mul(relief) as N).exp());
  base.mulAssign(mix(vec3(1), vec3(0.62, 0.58, 0.51), damp));
  rough.assign(clamp(rough.add(relief.mul(0.27)).add(damp.mul(0.13)), 0.1, 0.98));
}

/** 45 mm mosaic and 45 × 95 mm split tiles share a 50 mm pitch with
 *  grout. Six rows make a sheet, ten sheets a movement joint. At a distance
 *  the individual tiles disappear before the bedding and repairs do. */
export function mosaic({ st, gx, gy, base, rough, damp, streak, panel, hash, square }:
  Pick<Wear, "st" | "gx" | "gy" | "base" | "rough"> &
  { damp: N; streak: N; panel: N; hash: (p: N) => N; square: N }) {
  const grid: N = st.div(0.3), sheet: N = floor(grid).toVar();
  const size: N = vec2(abs(gx.x).add(abs(gy.x)), abs(gx.y).add(abs(gy.y))).max(1e-5).toVar();
  const foot: N = max(size.x, size.y).toVar(), fine: N = smoothstep(0.16, 0.042, foot).toVar();
  // Integrate the 5 mm porous mortar in the tile scan. At an oblique angle
  // a pixel can cover several joints across but only part of one vertically.
  const pitch: N = vec2(select(square, float(0.05), float(0.1)), 0.05).toVar();
  const phase: N = fract(st.div(pitch)).mul(pitch).add(0.0025).toVar();
  const integral = (v: N): N => {
    const n: N = floor(v.div(pitch)).toVar();
    return n.mul(0.005).add(v.sub(n.mul(pitch)).min(0.005));
  };
  const width: N = size.mul(0.5);
  const grout: N = clamp(integral(phase.add(width)).sub(integral(phase.sub(width))).div(size), 0, 1).toVar();
  const mortar: N = grout.x.add(grout.y).sub(grout.x.mul(grout.y)).toVar();
  // Sheet bedding and elastic seals are wider. Fade out before a pixel
  // can cover two joints. Keep the joint dark when a line is subpixel.
  const coverage = (period: number, w: number): N => {
    const f: N = fract(st.div(period));
    const d: N = min(f, f.oneMinus()).mul(period);
    const left: N = d.sub(width).max(-w / 2), right: N = d.add(width).min(w / 2);
    const v: N = right.sub(left).max(0).div(size);
    return max(v.x, v.y);
  };
  const bed: N = coverage(0.3, 0.008).mul(fine).toVar();
  const seal: N = coverage(3, 0.016).mul(smoothstep(0.5, 0.11, foot)).toVar();
  const batch: N = floor(grid.div(2));
  const lot: N = hash(vec3(batch, 4.19)).sub(0.5).toVar();
  const tint: N = hash(vec3(sheet, 1.23)).sub(0.5).toVar();
  const repair: N = smoothstep(0.39, 0.48, lot).mul(fine).toVar();
  const glaze: N = tint.mul(0.18).add(lot.mul(0.18)).mul(fine).toVar();
  const trail: N = smoothstep(0.32, 0, fract(st.y.div(3)).oneMinus()).mul(streak).mul(repair.oneMinus()).toVar();
  const stain: N = clamp(damp.mul(0.42).add(trail.mul(0.32)).add(0.5).sub(repair.mul(0.35)), 0, 1);
  const dirt: N = clamp(mortar.mul(stain).add(bed.mul(0.42)).add(seal.mul(0.62)).add(trail.mul(0.35)), 0, 0.93).toVar();
  base.mulAssign(glaze.add(1).mul(mix(vec3(1), vec3(0.29, 0.26, 0.22), dirt)));
  rough.assign(clamp(rough.add(glaze.mul(0.56)).add(dirt.mul(0.37)).sub(repair.mul(0.08)), 0.18, 0.97));
  damp.assign(clamp(damp.add(dirt.mul(0.7)), 0, 1));
  panel.y.addAssign(tint.mul(fine)); panel.z.addAssign(lot.mul(fine));
}
