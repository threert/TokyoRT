// What one sees through the windows of a car: the line of sight goes on behind the pane, in the car's own space, and meets seats, a wheel,
// whoever drives, or the windows on the other side with the street behind them.
import { abs, atan, Break, clamp, cross, dFdx, dFdy, dot, float, floor, fract, If, int, length, Loop, max, min, mix, normalize, positionGeometry, positionView, select, sign, sin, smoothstep, step, uniformArray, vec2, vec3, vec4 } from "three/tsl";
import * as THREE from "three/webgpu";

type N = any;
/** Of each kind of traffic.ts in metres, x to the front: where the windscreen meets the bonnet, the back window, the lower edge of the
 *  windows, the roof; half the width inside, the front seats' backs, metres from one row to the next, how much light the windows behind the
 *  front seats let through. */
const ROOMS: number[][] = [
  [1.32, -1.95, 1.02, 1.6, 0.76, 0.02, 0.98, 0.12], [1.12, -1.75, 0.96, 1.42, 0.74, -0.08, 0.95, 0.3], [1.12, -1.75, 0.96, 1.42, 0.74, -0.08, 0.95, 0.34], [1.08, -1.69, 0.91, 1.32, 0.71, -0.1, 0.9, 0.4], [1.22, -1.69, 1.0, 1.47, 0.72, -0.05, 0.92, 0.14],
  [1.27, -2.1, 1.25, 1.8, 0.8, 0.35, 1.05, 0.12], [1.6, -1.65, 1.15, 1.72, 0.68, 0.6, 0.9, 0.16], [1.06, -1.8, 1.0, 1.4, 0.7, -0.08, 0.88, 0.14], [1.15, -1.95, 1.0, 1.43, 0.73, -0.05, 0.92, 0.12],
  [3.0, 1.42, 1.28, 2.02, 0.7, 1.75, 9, 0.7], [5.6, -5.65, 1.1, 2.4, 1.15, 4.0, 0.85, 0.24], [1.27, -2.1, 1.25, 1.8, 0.8, 0.35, 1.05, 0.14],
];
/** For cars that stand in the city, whose kind the shader is not told: none of them is far from this. */
export const ANY = [1.2, -1.85, 1.04, 1.66, 0.7, 0.05, 0.98, 0.14];
const one: N = uniformArray(ROOMS.map(r => new THREE.Vector4(r[0], r[1], r[2], r[3]))), two: N = uniformArray(ROOMS.map(r => new THREE.Vector4(r[4], r[5], r[6], r[7])));

/** The frame of a thing in the eye's space, from how both change across the screen. To be asked for outside of any branch. */
export function ownFrame(): (d: N) => N {
  const p: N = positionGeometry, v: N = positionView, ax: N = dFdx(p), ay: N = dFdy(p), bx: N = dFdx(v), by: N = dFdy(v), n: N = normalize(cross(ax, ay)).toVar(), m: N = normalize(cross(bx, by)).toVar(), e: N = normalize(ax).toVar(), f: N = normalize(bx).toVar(), g: N = cross(n, e), h: N = cross(m, f);
  return d => (e.mul(dot(d, f)) as N).add(g.mul(dot(d, h))).add(n.mul(dot(d, m)));
}
const slab = (p: N, b: N, r: number): N => { const q: N = abs(p).sub(b).add(r); return length(max(q, 0)).add(min(max(q.x, max(q.y, q.z)), 0)).sub(r); };
const egg = (p: N, r: N): N => { const k: N = length(p.div(r)); return k.sub(1).mul(min(r.x, min(r.y, r.z))); };
const limb = (p: N, a: N, b: N, r: number): N => { const u: N = p.sub(a), v: N = b.sub(a); return length(u.sub(v.mul(clamp(dot(u, v).div(dot(v, v)), 0, 1)))).sub(r); };
const soft = (a: N, b: N, k: number): N => { const h: N = clamp(b.sub(a).mul(0.5 / k).add(0.5), 0, 1); return mix(b, a, h).sub(h.mul(h.oneMinus()).mul(k)); };

/** What lies round a car, in directions of the world and out of focus: road, fronts of houses of different tones with gaps, sky. */
function street(way: N, sky: N, sun: N): N {
  const a: N = atan(way.z, way.x).mul(9), i: N = floor(a), u: N = smoothstep(0.35, 0.65, fract(a)), r = (n: N): N => fract(sin(n.mul(12.9898)).mul(43758.5453)), tone: N = mix(r(i), r(i.add(1)), u), top: N = mix(r(i.add(7.3)), r(i.add(8.3)), u).mul(0.5).add(0.12), level: N = sin(way.y.mul(46)).mul(0.5).add(0.5);
  const wall: N = mix(vec3(0.1, 0.12, 0.1), vec3(0.5, 0.47, 0.43), tone.mul(tone)).mul(level.mul(0.35).add(0.65)).mul(sky.mul(0.42).add(sun.mul(tone.mul(0.16)))), road: N = sky.mul(0.07).add(sun.mul(0.03));
  return mix(mix(road, wall, smoothstep(-0.07, 0.0, way.y)), sky, smoothstep(top, top.add(0.07), way.y)).div(Math.PI);
}
/** Light that comes out of the car towards the eye. `kind`: of ROOMS, or none; `to`: the line of sight in the car's space, `way`: in the
 *  world's; `sky`, `sun`: their light on level ground. */
export function cabin({ kind, to, way, seed, sky, sun, night }: { kind?: N; to: N; way: N; seed: N; sky: N; sun: N; night: N }): N {
  const pick = (t: any, v: number[]): N => (kind ? t.element(int(kind)) : vec4(v[0], v[1], v[2], v[3])).toVar(), A: N = pick(one, ANY), B: N = pick(two, ANY.slice(4));
  const P: N = positionGeometry.toVar(), D: N = (select(abs(to).lessThan(1e-4), vec3(1e-4), to) as N).toVar(), I: N = vec3(1).div(D).toVar(), belt: N = A.z, roof: N = A.w, half: N = B.x;
  // The room itself, from inside.
  const far: N = max(vec3(A.y, 0.42, half.negate()).sub(P).mul(I), vec3(A.x, roof.sub(0.03), half).sub(P).mul(I)).toVar(), out: N = max(min(far.x, min(far.y, far.z)), 0.02).toVar(), H: N = P.add(D.mul(out)).toVar();
  const light: N = step(0.86, fract(seed.mul(17.3))), two_: N = step(fract(seed.mul(31.7)), 0.34), up: N = min(roof.sub(0.36), belt.add(0.24)).toVar(), sit: N = half.mul(0.5).toVar(), eye: N = min(roof.sub(0.19), belt.add(0.4)).toVar(), hub: N = vec3(A.x.sub(0.72), belt.sub(0.03), sit).toVar();
  // Distances to: seats and their headrests, what is black (board, wheel), skin, hair, cloth. One side is the other's mirror, but for who sits there.
  const things = (p: N): N[] => {
    const q: N = vec3(p.x, p.y, abs(p.z).sub(sit)), lean: N = p.y.sub(0.6).mul(0.26), row = (x: N, w: N, z: N): N => { const u: N = vec3(p.x.sub(x).add(lean), p.y, z); return min(slab(u.sub(vec3(0, up.sub(0.3), 0)), vec3(0.06, 0.32, w), 0.055), slab(vec3(u.x, u.y, q.z).sub(vec3(0.0, up.add(0.115), 0)), vec3(0.045, 0.085, 0.125), 0.04)); };
    const seats: N = min(row(B.y.add(0.1), min(half.mul(0.37), 0.26), q.z), row(B.y.add(0.1).sub(max(B.z, 0)), half.mul(0.92), p.z));
    const w: N = p.sub(hub), axis: N = vec3(-0.9, 0.436, 0), along: N = dot(w, axis), rim: N = length(vec2(length(w.sub(axis.mul(along))).sub(0.18), along)).sub(0.014), board: N = min(slab(p.sub(vec3(A.x.add(0.02), belt.sub(0.36), 0)), vec3(0.56, 0.3, half), 0.09), slab(w.sub(vec3(0.24, 0.01, 0)), vec3(0.12, 0.07, 0.19), 0.05));
    const m: N = vec3(p.x.sub(B.y.add(0.17)), p.y.sub(eye), select(two_.greaterThan(0.5), q.z, p.z.sub(sit))), head: N = soft(egg(m, vec3(0.092, 0.105, 0.077)), egg(m.sub(vec3(0.032, -0.055, 0)), vec3(0.066, 0.07, 0.056)), 0.03), neck: N = limb(m, vec3(-0.03, -0.08, 0), vec3(-0.045, -0.2, 0), 0.05), hair: N = max(egg(m.sub(vec3(-0.012, 0.014, 0)), vec3(0.106, 0.112, 0.09)), m.x.sub(0.035).sub(m.y.mul(0.85)).mul(0.76));
    const body: N = soft(egg(m.sub(vec3(-0.03, -0.42, 0)), vec3(0.13, 0.24, 0.19)), limb(vec3(m.x, m.y, abs(m.z)), vec3(-0.04, -0.23, 0.05), vec3(-0.03, -0.27, 0.17), 0.06), 0.06), arm: N = limb(vec3(p.x.sub(B.y.add(0.17)), m.y, abs(p.z.sub(sit))), vec3(0.0, -0.33, 0.2), vec3(hub.x.sub(B.y.add(0.17)).sub(0.03), hub.y.sub(eye).add(0.05), 0.15), 0.042);
    return [seats, min(rim, board), min(head, neck), hair, min(body, arm)];
  };
  const t: N = float(0.02).toVar();
  Loop(18, () => { const d: N = things(P.add(D.mul(t))).reduce((a, b) => min(a, b)).toVar(); If(d.lessThan(0.004), () => { Break(); }); t.addAssign(d.mul(0.95)); If(t.greaterThan(out), () => { Break(); }); });
  const S: N = P.add(D.mul(min(t, out))).toVar(), near: N[] = things(S).map(v => v.toVar()), least: N = near.reduce((a, b) => min(a, b)).toVar(), hit: N = t.lessThan(out); // (who runs out of steps grazes something: what is behind that is dark as well)
  const over: N = things(S.add(vec3(0, 0.07, 0))).reduce((a, b) => min(a, b)), beside: N = things(S.sub(vec3(0, 0, sign(D.z).mul(0.06)))).reduce((a, b) => min(a, b)), ahead: N = things(S.sub(vec3(sign(D.x).mul(0.06), 0, 0))).reduce((a, b) => min(a, b)); // how open it is above, to the side of the eye, and to the front or back
  const cloth: N = mix(vec3(0.03, 0.035, 0.05), vec3(0.3, 0.3, 0.29), step(0.7, fract(seed.mul(7.9)))), tone: N = mix(vec3(0.03, 0.03, 0.032), vec3(0.26, 0.235, 0.2), light).toVar();
  for (const [i, c] of [[1, vec3(0.022, 0.022, 0.024)], [2, vec3(0.42, 0.27, 0.2)], [4, cloth], [3, vec3(0.014, 0.012, 0.011)]] as [number, N][]) tone.assign(select(near[i].lessThanEqual(least.add(0.001)), c, tone));
  // Out of a window on the other side, through its glass, or against the lining.
  const glassy: N = smoothstep(0.0, 0.05, H.y.sub(belt)).mul(smoothstep(0.05, 0.1, roof.sub(H.y))).mul(select(far.z.lessThan(min(far.x, far.y)), smoothstep(0.03, 0.06, abs(H.x.sub(B.y.sub(0.02)))).mul(smoothstep(0, 0.05, A.x.sub(0.1).sub(H.x).sub(H.y.sub(belt).mul(1.35)))).mul(smoothstep(0.1, 0.16, H.x.sub(A.y).sub(H.y.sub(belt).mul(0.9)))), select(far.x.lessThan(min(far.y, far.z)), smoothstep(0.05, 0.1, half.sub(abs(H.z)).sub(H.y.sub(belt).mul(0.18))), float(0)))).toVar();
  /* Whatever is behind the front seats is smoked, the tailgate as well. */ const beyond: N = street(way, sky, sun).mul(select(H.x.lessThan(B.y.add(0.1)), B.w, float(0.7))), clear: N = select(P.x.lessThan(B.y.add(0.1)), B.w, float(0.7)).toVar();
  const lining: N = select(far.y.lessThan(min(far.x, far.z)), select(D.y.greaterThan(0), vec3(0.26, 0.255, 0.24), vec3(0.02)), mix(vec3(0.03), vec3(0.09, 0.085, 0.08), light));
  // Light falls in through the panes, from the sky and off the street, of no colour to speak of; low down it is dark. At night the instruments light a face a little.
  const falls: N = mix(sky, vec3(dot(sky, vec3(0.3, 0.6, 0.1))).mul(vec3(1.04, 1, 0.93)), 0.7).mul(0.13).add(sun.mul(0.014)).div(Math.PI), high = (y: N): N => smoothstep(0.5, belt.add(0.2), y).mul(0.9).add(0.1), open: N = clamp(over.sub(least).div(0.07).mul(0.5).add(0.35).add(clamp(beside.sub(least).div(0.06), 0, 1).mul(0.35)).add(clamp(ahead.sub(least).div(0.06), 0, 1).mul(0.3)), 0.08, 1.2);
  const glare: N = vec3(0.6, 0.75, 1).mul(night).mul(0.006), solid: N = tone.mul(falls.mul(high(S.y)).mul(open).add(glare)), back: N = mix(lining.mul(falls.mul(high(H.y)).mul(0.8).add(glare)), beyond, glassy);
  return select(hit, solid, back).mul(clear).mul(vec3(0.95, 1, 0.97));
}

/** The skin of a car: lacquer over a colour, with flakes of metal in most; dust along the sills and behind the wheels. `sheen`: 0 to 1, how
 *  much it was driven since it was washed. */
export function lacquer({ colour, at, facing, seed, noise }: { colour: N; at: N; facing: N; seed: N; noise: N }): { base: N; rough: N } {
  const most: N = max(colour.x, max(colour.y, colour.z)), least: N = min(colour.x, min(colour.y, colour.z)), plain: N = max(step(0.72, least), step(most, 0.02)), driven: N = fract(seed.mul(5.7)), low: N = smoothstep(0.75, 0.2, at.y).mul(driven.mul(0.7).add(0.2)).mul(noise.mul(1.1).add(0.35)), film: N = smoothstep(0.35, 0.8, noise).mul(driven).mul(0.07);
  // Flakes lie flat in it: it is bright where one looks straight at it and falls off to the side. Pigment that is deep has less of the light than its picture.
  const flake: N = mix(facing.mul(facing).mul(0.75).add(0.5), float(1), plain), deep: N = mix(float(0.62), float(0.78), smoothstep(0.02, 0.5, least));
  /* It lies on the lacquer: what is mirrored stays sharp, but low down. */ const dust: N = clamp(low.add(film), 0, 0.8).toVar(); return { base: mix(colour.mul(mix(colour.div(most.max(0.01)), vec3(1), 0.45)).mul(flake).mul(deep), vec3(0.2, 0.18, 0.15), dust.mul(0.55)), rough: mix(float(0.012), float(0.16), smoothstep(0.45, 0.15, at.y).mul(driven)) };
}
