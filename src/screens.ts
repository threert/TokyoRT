// Big screens whose pictures change, and lit boards on walls and roofs: what makes the busy places of Tokyo bright.
// Rays meet them as they are, so that they light the streets, and wet ground shows them again.
import * as THREE from "three/webgpu";
import { Fn, If, abs, attribute, dFdx, dFdy, floor, fract, mix, select, smoothstep, step, texture, uv, varying, vec2, vec3 } from "three/tsl";
import { CALM } from "../bake/layers.ts";
import { world } from "./material.ts";

type N = any;
/** Metres of a square whose boards are one mesh. All of them are always there, so there should be few. */
const SQUARE = 8192, PICTURES = 36, PERIOD = 7, LOTS = 4096;
type Row = [x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, kind: number, seed: number];

/** Colour (or light) of a board at a place on it. `at`: its number, its kind, width by height, 1 on its face. */
function picture(signs: THREE.DataArrayTexture, at: N, st: N, dx: N, dy: N): N {
  // The number comes interpolated, a little different in each pixel, and what is drawn by lot must not see that.
  const lot: N = floor(at.x.mul(LOTS).add(0.5)).div(LOTS);
  const one = (turn: N, k: N): N => { const pick: N = fract((turn as N).mul(0.7548).add(lot.mul(311.7)).sin().mul(43758.5453)), calm: N = at.y.greaterThan(0.5).or(at.z.greaterThan(1.35)).or(at.z.lessThan(0.75)), layer: N = select(calm, floor(pick.mul(PICTURES - CALM - 0.01)).add(CALM), floor(pick.mul(PICTURES - 0.01))), wide: N = at.z.max(1), tall: N = at.z.min(1), zoom: N = k.mul(-0.07).add(1), fit: N = vec2(tall, wide.reciprocal()).mul(zoom), p: N = st.sub(0.5).mul(fit).add(0.5); return (texture(signs, p) as N).depth(layer.toInt()).grad(dx.mul(fit), dy.mul(fit)).rgb.pow(2.2); };
  const clock: N = world.time.div(PERIOD).add(lot.mul(53)), n: N = floor(clock), k: N = fract(clock), going: N = smoothstep(0.93, 1, k), changes: N = step(at.y, 0.5);
  const now: N = one(select(changes.greaterThan(0.5), n, 0), k.mul(changes)), next: N = one(n.add(1), k.sub(1).mul(changes)); return mix(now, next, step(st.x, going.mul(1.02).sub(0.01)).mul(changes));
}
export async function screens(base: string, signs: THREE.DataArrayTexture): Promise<THREE.Group | undefined> {
  const r = await fetch(`${base}/screens.json`).catch(() => undefined); if (!r?.ok) return undefined;
  return screenGroup(await r.json() as Row[], signs);
}
export function screenGroup(rows: Row[], signs: THREE.DataArrayTexture) {
  const group = new THREE.Group(), squares = new Map<string, Row[]>();
  for (const q of rows) { const k = `${Math.floor(q[0] / SQUARE)}_${Math.floor(q[2] / SQUARE)}`, l = squares.get(k); if (l) l.push(q); else squares.set(k, [q]); }
  const m = new THREE.MeshStandardNodeMaterial(), at: N = varying(attribute("board", "vec4"), "vBoard"), face: N = at.w.greaterThan(0.5);
  const shown: N = (Fn as N)(() => { const st: N = uv(), dx: N = dFdx(st), dy: N = dFdy(st), c: N = vec3(0.045, 0.047, 0.05).toVar(); If(face, () => { c.assign(picture(signs, at, st, dx, dy)); }); return c; })().toVar(), screen: N = step(at.y, 0.5);
  // A screen shines by day as well; boards have lamps before them by night, brighter at the top.
  const lit: N = mix((world.night as N).mul((uv() as N).y.mul(0.7).add(0.55)).mul(1.15).add(0.02), mix(0.5, 3, world.night), screen);
  m.colorNode = shown.mul(mix(1, 0.06, screen.mul(at.w))); m.roughnessNode = mix(0.6, 0.35, at.w); m.metalness = 0; m.emissiveNode = select(face, shown.mul(lit).mul(world.lamps), vec3(0));
  for (const list of squares.values()) {
    const p: number[] = [], n: number[] = [], t: number[] = [], b: number[] = [], idx: number[] = [], quad = (c: number[][], normal: number[], mark: number[]) => { const o = p.length / 3; c.forEach((v, i) => { p.push(...v); n.push(...normal); t.push(...[[0, 0], [1, 0], [1, 1], [0, 1]][i]); b.push(...mark); }); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    for (const [x, y, z, nx, nz, w, h, kind, seed] of list) {
      // To the right of whoever looks at it.
      const rx = nz, rz = -nx, deep = kind === 0 ? 0.55 : 0.32, gap = kind === 2 ? 0 : 0.12, P = (u: number, v: number, d: number) => [x + rx * u + nx * d, y + v, z + rz * u + nz * d], lot = Math.round(seed * LOTS) / LOTS, mark = [lot, kind, w / h, 1], dull = [lot, kind, 1, 0], e = kind === 0 ? 0.22 : 0.1;
      const box = (u0: number, u1: number, v0: number, v1: number, d0: number, d1: number, back = false) => { quad([P(u0, v0, d1), P(u1, v0, d1), P(u1, v1, d1), P(u0, v1, d1)], [nx, 0, nz], dull); quad([P(u1, v0, d1), P(u1, v0, d0), P(u1, v1, d0), P(u1, v1, d1)], [rx, 0, rz], dull); quad([P(u0, v0, d0), P(u0, v0, d1), P(u0, v1, d1), P(u0, v1, d0)], [-rx, 0, -rz], dull); quad([P(u0, v1, d1), P(u1, v1, d1), P(u1, v1, d0), P(u0, v1, d0)], [0, 1, 0], dull); quad([P(u0, v0, d0), P(u1, v0, d0), P(u1, v0, d1), P(u0, v0, d1)], [0, -1, 0], dull); if (back) quad([P(u1, v0, d0), P(u0, v0, d0), P(u0, v1, d0), P(u1, v1, d0)], [-nx, 0, -nz], dull); };
      const W = w / 2, H = h / 2; box(-W - e, W + e, -H - e, H + e, gap, gap + deep, kind === 2); quad([P(-W, -H, gap + deep + 0.02), P(W, -H, gap + deep + 0.02), P(W, H, gap + deep + 0.02), P(-W, H, gap + deep + 0.02)], [nx, 0, nz], mark);
      // On a roof it stands on posts, with braces behind.
      if (kind === 2) for (let u = -W + 0.5; u <= W - 0.4; u += (w - 1) / Math.max(1, Math.round(w / 3))) { box(u - 0.08, u + 0.08, -H - 1.8, -H, 0.05, 0.21, true); const a = P(u - 0.06, H * 0.5, 0), c = P(u + 0.06, H * 0.5, 0), d = P(u + 0.06, -H - 1.7, -2.2), f = P(u - 0.06, -H - 1.7, -2.2); quad([a, c, d, f], [-nx * 0.8, 0.6, -nz * 0.8], dull); quad([f, d, c, a], [nx * 0.8, -0.6, nz * 0.8], dull); }
      // Lamps on arms over a board.
      if (kind !== 0) for (let u = -W + w * 0.12; u < W; u += Math.max(1.6, w * 0.25)) { box(u - 0.03, u + 0.03, H + e, H + e + 0.06, gap, gap + deep + 0.8, true); box(u - 0.16, u + 0.16, H + e - 0.05, H + e + 0.07, gap + deep + 0.7, gap + deep + 0.95, true); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(t, 2)); g.setAttribute("board", new THREE.Float32BufferAttribute(b, 4)); g.setIndex(idx); g.computeBoundingSphere(); const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = true; mesh.userData.threeRTMeshlets = false; group.add(mesh);
    // Drawn once wherever it is: ten megabytes for the first board that comes into view would be a long frame on the way.
    mesh.frustumCulled = false; mesh.onAfterRender = () => { mesh.frustumCulled = true; };
  }
  void abs; group.name = "screens"; return group;
}
