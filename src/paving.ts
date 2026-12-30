// What years of feet do to paving. A stone is a little lighter or darker than the next, never much: what one sees is what happened on
// top of it. Drinks were spilt and dried with an edge, water carried the dirt out of the joints, corners broke off, a stone cracked
// where a lorry stood on it, and the wind lays down leaves and ends of cigarettes where it turns.
import { If, abs, clamp, cos, dot, float, floor, fract, int, length, min, mix, select, sin, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import { layer } from "../bake/layers.ts";
type N = any;

// Herringbone in ten-centimetre squares. In each diagonal period, 0,1
// are the two halves of a horizontal brick and 3,2 of an upright one.
// Both halves share a scan, a colour and a normal-map basis. Keep the
// footprints of texture samples independent of the jumps between bricks.
export function herringbone(st: N, bearing: N, cell: N, inner: N, q: N, axis: N, hash: (p: N)=>N) {
  const theta: N = float(Math.PI/4).sub(bearing.sub(1).mul(Math.PI/253));
  const u: N = vec2(cos(theta),sin(theta)).toVar(), v: N = vec2(u.y.negate(),u.x);
  const g: N = vec2(dot(u,st),dot(v,st)).mul(10).toVar();
  const at: N = floor(g).toVar(), f: N = fract(g).toVar();
  const k: N = fract(at.x.sub(at.y).mul(0.25)).mul(4).toVar();
  const upright: N = k.greaterThanEqual(2), second: N = select(upright,float(3).sub(k),k);
  axis.assign(select(upright,v,u));
  cell.assign(at.sub(select(upright,vec2(0,second),vec2(second,0))));
  inner.assign(vec2(second.add(select(upright,f.y,f.x)).mul(0.5),select(upright,f.x.oneMinus(),f.y)));
  // The source scan is nine bricks wide, with alternate courses offset.
  const tile: N = fract(cell.div(1024)).mul(1024).toVar();
  const row: N = floor(hash(vec3(tile,5.7)).mul(18)).toVar();
  const col: N = floor(hash(vec3(tile,2.9)).mul(9)).sub(row.mod(2).mul(0.5));
  q.assign(vec2(col,row).add(inner).div(vec2(9,18)));
}

export type Trodden = { interlock:N; layers: { a: any; b: any }; hash: (v: N) => N; /** Metres on the ground, and how they change from pixel to pixel. */ st: N; gx: N; gy: N; /** Metres to a pixel. */ px: N; /** Which stone this is, where in it (0 to 1), and how large it is. */ cell: N; inner: N; dims: N; /** The grain of the scan. */ grain: N; base: N; rough: N };
const cloud = (layers: { a: any }, st: N, gx: N, gy: N, S: number, at: number): N => (texture(layers.a, vec2(st.x.mul(0.8).sub(st.y.mul(0.6)), st.x.mul(0.6).add(st.y.mul(0.8))).div(S).add(at)) as N).depth(int(layer.sheet)).grad(vec2(gx.x.mul(0.8).sub(gx.y.mul(0.6)), gx.x.mul(0.6).add(gx.y.mul(0.8))).div(S), vec2(gy.x.mul(0.8).sub(gy.y.mul(0.6)), gy.x.mul(0.6).add(gy.y.mul(0.8))).div(S)).a;

export function trodden({ interlock, layers, hash, st, gx, gy, px, cell, inner, dims, grain, base, rough }: Trodden) {
  const near: N = smoothstep(0.04, 0.012, px).toVar(), seen: N = smoothstep(0.7, 0.15, px.div(min(dims.x, dims.y)).mul(4)).toVar(), wide: N = cloud(layers, st, gx, gy, 3.7, 0.13).toVar(), small: N = cloud(layers, st, gx, gy, 0.53, 0.71).toVar();
  // The stones.
  const one: N = hash(vec3(cell, 1.3)), hue: N = hash(vec3(cell, 3.7)).sub(0.5).mul(0.035).mul(seen);
  base.mulAssign(vec3(hue.add(1), 1, hue.negate().add(1)).mul(one.sub(0.5).mul(0.2).add(step(0.975, hash(vec3(cell, 6.1))).mul(0.14)).sub(step(0.97, hash(vec3(cell, 9.4))).mul(0.12)).mul(seen).add(1)));
  // Dirt comes out of the joints, more of it where water stands.
  const at: N = inner.sub(0.5).toVar(), away: N = (float(0.5) as N).sub(abs(at)).mul(dims).toVar(), gap: N = min(away.x, away.y).toVar();
  // Sand-filled joints in interlocking brick are tighter than the
  // joints between paving slabs. Do not darken the scanned edges twice.
  const sand: N = small.sub(0.5);
  const J: N = select(interlock,sand.mul(0.00153).add(0.0017),sand.mul(0.004).add(0.0045)).toVar();
  const jointed: N = clamp(J.sub(gap).div(px).add(0.5), 0, 1).mul(min(J.mul(2).div(px), 1)).mul(smoothstep(0.9, 0.3, px.div(min(dims.x, dims.y)).mul(4))).toVar(); base.mulAssign(jointed.mul(select(interlock,vec3(0.3),vec3(0.62, 0.64, 0.67))).oneMinus()); rough.assign(mix(rough, float(0.95), jointed));
  base.mulAssign(smoothstep(0.05, 0, gap.add(small.sub(0.5).mul(0.05))).mul(smoothstep(0.35, 0.7, wide)).mul(near).mul(0.17).oneMinus());
  // Corners that broke off, and a stone in thirty cracked across.
  If(near.greaterThan(0.01), () => {
    const side: N = step(0, at), corner: N = cell.add(side), luck: N = hash(vec3(corner, 71.3)).toVar(), mine: N = hash(vec3(cell.add(side.mul(0.31)), 73.9)), r: N = smoothstep(0.86, 1, luck).mul(step(0.45, mine)).mul(0.055).toVar(), d: N = length(away.mul(vec2(1, mine.mul(0.8).add(0.7)))).sub(r.mul(small.sub(0.5).mul(1.5).add(grain.sub(0.5).mul(0.7)).add(1))).toVar(), off: N = clamp(d.negate().div(px).add(0.5), 0, 1).mul(step(0.004, r)).mul(near).toVar();
    base.mulAssign(off.mul(0.42).oneMinus()); rough.assign(mix(rough, float(0.95), off));
    const turn: N = hash(vec3(cell, 79.1)).mul(6.283), way: N = vec2(cos(turn), sin(turn)), line: N = abs(dot(at.mul(dims), way).add(small.sub(0.5).mul(0.07)).add(grain.sub(0.5).mul(0.012))).sub(0.0011), split: N = clamp(line.negate().div(px).add(0.5), 0, 1).mul(min(float(0.0022).div(px), 1)).mul(step(0.965, hash(vec3(cell, 83.3)))).mul(near);
    base.mulAssign(split.mul(0.75).oneMinus());
  });
  // Spilt and dried: flat, with an outline that follows the stone's pores, darkest along it.
  const spilt = (edge: number, a: N): N => { const w: N = a.sub(edge).toVar(); return smoothstep(0, 0.018, w).mul(0.7).add(smoothstep(0, 0.012, w).mul(smoothstep(0.045, 0.012, w)).mul(0.55)); };
  const pool: N = spilt(0.685, wide.mul(0.72).add(small.mul(0.28)).add(grain.sub(0.5).mul(0.05))).toVar(); base.mulAssign(mix(vec3(1), vec3(0.8, 0.785, 0.76), pool)); rough.assign(rough.sub(pool.mul(0.06)));
  // Where most people walk it is rubbed smooth and pale, beside that it greys.
  const way: N = cloud(layers, st, gx, gy, 19, 0.41).toVar(); base.mulAssign(smoothstep(0.3, 0.7, way).mul(0.08).add(0.95)); rough.assign(rough.sub(smoothstep(0.45, 0.75, way).mul(0.07)));
  // Drops that fell one after the other.
  If(near.greaterThan(0.01), () => {
    const g: N = st.div(0.115).toVar(), k: N = floor(g).toVar(), c: N = vec2(hash(vec3(k, 91.1)), hash(vec3(k, 93.7))).mul(0.6).add(0.2), r: N = hash(vec3(k, 97.3)).pow(3).mul(0.011).add(0.0025), d: N = length(fract(g).sub(c)).mul(0.115), many: N = smoothstep(0.62, 0.78, cloud(layers, st, gx, gy, 2.3, 0.87));
    base.mulAssign(clamp(r.sub(d).div(px.max(0.0012)).add(0.5), 0, 1).mul(clamp(r.mul(2).div(px), 0, 1)).mul(step(hash(vec3(k, 101.9)), many.mul(0.7).add(0.012))).mul(near).mul(0.36).oneMinus());
  });
}

/** No ground is one tone. Water runs over it and dries in rings, dust stays where nobody goes, tyres and soles carry dirt from one
 *  place to the next: from a hand to some metres wide it departs from its mean by a quarter. That is what 46 photographs of Tokyo's
 *  streets have in their lowest third. `much` is less where stones already differ. */
export function mottled({ layers, st, gx, gy, base, rough, much }: { layers: { a: any }; st: N; gx: N; gy: N; base: N; rough: N; much: N }) {
  const mean = 0.664, at = (S: number, o: number): N => cloud(layers, st, gx, gy, S, o).sub(mean), fine: N = at(0.37, 0.19), hand: N = at(0.97, 0.57), step1: N = at(2.9, 0.33).toVar(), broad: N = at(8.9, 0.77);
  // What has dried has an edge: a cloud cut at its level, a little darker inside, darkest along the brim.
  const w: N = step1.mul(0.8).add(hand.mul(0.45)).toVar(), ring: N = smoothstep(-0.105, -0.12, w).mul(0.055).add(smoothstep(-0.095, -0.115, w).mul(smoothstep(-0.15, -0.118, w)).mul(0.06));
  const m: N = fine.mul(0.55).add(hand.mul(0.75)).add(step1.mul(0.95)).add(broad.mul(0.8)).sub(ring).mul(much).mul(1.55).toVar();
  base.mulAssign((vec3(1.1, 1, 0.86).mul(m) as N).exp()); rough.assign(clamp(rough.add(m.mul(0.3)), 0.2, 0.98));
}

/** Leaves and the ends of cigarettes, lying where the wind left them. `share`: how much of it stays on this ground. */
export function litter({ layers, hash, st, gx, gy, px, base, rough, share, sun }: { layers: { a: any }; hash: (v: N) => N; st: N; gx: N; gy: N; px: N; base: N; rough: N; share: N; /** Where the sun stands, seen from above, in the ground's own axes: a leaf throws a shadow as wide as it is curled. */ sun: N }) {
  const near: N = smoothstep(0.045, 0.018, px).toVar(); If(near.greaterThan(0.01), () => {
    const S = 0.33, g: N = st.div(S).toVar(), k: N = floor(g).toVar(), many: N = smoothstep(0.56, 0.82, cloud(layers, st, gx, gy, 9.7, 0.23)).mul(0.42).add(0.03).mul(share), here: N = step(hash(vec3(k, 103.1)), many);
    const c: N = vec2(hash(vec3(k, 107.7)), hash(vec3(k, 109.3))).mul(0.62).add(0.19), turn: N = hash(vec3(k, 113.9)).mul(6.283), cs: N = cos(turn), sn: N = sin(turn), to: N = fract(g).sub(c).mul(S).toVar(), kind: N = hash(vec3(k, 127.3)).toVar();
    const shape = (v: N): N => { const p: N = vec2(v.x.mul(cs).add(v.y.mul(sn)), v.y.mul(cs).sub(v.x.mul(sn))), L: N = kind.mul(0.018).add(0.019), bend: N = p.y.add(p.x.mul(p.x).mul(7)), t: N = p.x.div(L), leaf: N = L.mul(0.46).mul(t.mul(t).oneMinus().max(-1)).mul(t.mul(-0.32).add(1).max(0.4)).sub(abs(bend)), butt: N = min((float(0.013) as N).sub(abs(p.x)), (float(0.0036) as N).sub(abs(p.y))); return vec3(select(kind.greaterThan(0.2), leaf, butt), p.x, bend); };
    const s: N = shape(to).toVar(), cover: N = clamp(s.x.div(px).add(0.5), 0, 1).mul(here).mul(near).toVar(), under: N = smoothstep(-0.005, 0.004, shape(to.add(sun.mul(0.005))).x).mul(here).mul(near);
    const dry: N = hash(vec3(k, 131.7)).toVar(), leafed: N = mix(mix(vec3(0.115, 0.06, 0.026), vec3(0.3, 0.2, 0.06), smoothstep(0.25, 0.75, dry)), vec3(0.1, 0.13, 0.035), step(0.84, dry)).mul(smoothstep(0.0012, 0, abs(s.z)).mul(0.3).add(0.85)), ended: N = mix(vec3(0.62, 0.6, 0.55), vec3(0.4, 0.23, 0.09), step(0.004, s.y));
    base.mulAssign(under.mul(0.45).oneMinus()); base.assign(mix(base, select(kind.greaterThan(0.2), leafed, ended), cover)); rough.assign(mix(rough, float(0.7), cover));
  });
}
