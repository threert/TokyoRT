// Big screens whose pictures change, and lit boards on walls and roofs: what makes the busy places of Tokyo bright.
// Rays meet them as they are, so that they light the streets, and wet ground shows them again.
import * as THREE from "three/webgpu";
import { Fn, If, abs, attribute, dFdx, dFdy, floor, fract, mix, select, smoothstep, step, texture, uv, varying, vec2, vec3 } from "three/tsl";
import { CALM } from "../bake/layers.ts";
import { replaceDisplays, type Screen as Row } from "./elevations.ts";
import { world } from "./material.ts";

type N = any;
/** Metres of a square whose boards are one mesh. All of them are always there, so there should be few. */
const SQUARE = 8192, PICTURES = 36, PERIOD = 7, LOTS = 4096;


/** Colour (or light) of a board at a place on it. `at`: its number, its kind, width by height, zero off the face or 1 plus an optional picture index. */
function picture(signs: THREE.DataArrayTexture, at: N, st: N, dx: N, dy: N): N {
  // The number comes interpolated, a little different in each pixel, and what is drawn by lot must not see that.
  const lot: N = floor(at.x.mul(LOTS).add(0.5)).div(LOTS);
  // One face can run a paid spot and rotate through the city-wide
  // catalogue between showings. The first 36 slots also exist in old packs.
  const program: N = floor(at.w.add(0.5)).sub(2);
  const booked: N = program.greaterThanEqual(0);
  const one = (turn: N, k: N): N => {
    const pick: N = fract((turn as N).mul(0.7548).add(lot.mul(311.7)).sin().mul(43758.5453));
    const calm: N = at.y.greaterThan(0.5).or(at.z.greaterThan(1.35)).or(at.z.lessThan(0.75));
    const ordinary: N = select(calm, floor(pick.mul(PICTURES - CALM - 0.01)).add(CALM), floor(pick.mul(PICTURES - 0.01)));
    const slot: N = turn.mod(3);
    const rotation: N = program.add(turn.mul(5)).mod(PICTURES - CALM).add(CALM);
    const layer: N = select(booked, select(slot.lessThan(0.5), program, rotation), ordinary);
    const fit: N = vec2(at.z.min(1), at.z.max(1).reciprocal()).mul(k.mul(-0.07).add(1));
    const p: N = st.sub(0.5).mul(fit).add(0.5);
    return (texture(signs, p) as N).depth(layer.toInt()).grad(dx.mul(fit), dy.mul(fit)).rgb.pow(2.2);
  };
  const clock: N = select(booked, world.time.div(lot.mul(4).add(13)), world.time.div(PERIOD).add(lot.mul(53))), n: N = floor(clock), k: N = fract(clock), going: N = smoothstep(0.93, 1, k), changes: N = step(at.y, 0.5);
  const now: N = one(select(changes.greaterThan(0.5), n, 0), k.mul(changes)), next: N = one(n.add(1), k.sub(1).mul(changes)); return mix(now, next, step(st.x, going.mul(1.02).sub(0.01)).mul(changes));
}
export async function screens(base: string, signs: THREE.DataArrayTexture, observed = false): Promise<THREE.Group | undefined> {
  const r = await fetch(`${base}/screens.json`).catch(() => undefined); if (!r?.ok) return undefined; const source = await r.json() as Row[], rows = observed ? replaceDisplays(source) : source, group = new THREE.Group(), squares = new Map<string, Row[]>();
  for (const q of rows) { const k = `${Math.floor(q[0] / SQUARE)}_${Math.floor(q[2] / SQUARE)}`, l = squares.get(k); if (l) l.push(q); else squares.set(k, [q]); }
  const m = new THREE.MeshStandardNodeMaterial(), at: N = varying(attribute("board", "vec4"), "vBoard"), face: N = at.w.greaterThan(0.5);
  const shown: N = (Fn as N)(() => { const st: N = uv(), dx: N = dFdx(st), dy: N = dFdy(st), c: N = vec3(0.045, 0.047, 0.05).toVar(); If(face, () => { c.assign(picture(signs, at, st, dx, dy)); }); return c; })().toVar(), screen: N = step(at.y, 0.5);
  // A screen shines by day as well; boards have lamps before them by night, brighter at the top.
  const lit: N = mix((world.night as N).mul((uv() as N).y.mul(0.7).add(0.55)).mul(1.15).add(0.02), mix(0.5, 3, world.night), screen);
  m.colorNode = shown.mul(mix(1, 0.06, screen.mul(at.w.min(1)))); m.roughnessNode = mix(0.6, 0.35, at.w.min(1)); m.metalness = 0; m.emissiveNode = select(face, shown.mul(lit).mul(world.lamps), vec3(0));
  for (const list of squares.values()) {
    const p: number[] = [], n: number[] = [], t: number[] = [], b: number[] = [], idx: number[] = [], quad = (c: number[][], normal: number[], mark: number[], lo = 0, hi = 1) => { const o = p.length / 3; c.forEach((v, i) => { p.push(...v); n.push(...normal); t.push(...[[lo, 0], [hi, 0], [hi, 1], [lo, 1]][i]); b.push(...mark); }); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    for (const [x, y, z, nx, nz, w, h, kind, seed, bow = 0, grid = 0, program] of list) {
      const index = program && signs.userData.programs?.[program];
      const show = typeof index === "number" ? index + 2 : 1;
      // To the right of whoever looks at it.
      const rx = nz, rz = -nx, deep = kind === 0 ? 0.55 : 0.32, gap = kind === 2 ? 0 : 0.12, P = (u: number, v: number, d: number) => [x + rx * u + nx * d, y + v, z + rz * u + nz * d], lot = Math.round(seed * LOTS) / LOTS, mark = [lot, kind, w / h, show], dull = [lot, kind, 1, 0], e = grid ? 0.052 : kind === 0 ? 0.22 : 0.1;
      const box = (u0: number, u1: number, v0: number, v1: number, d0: number, d1: number, back = false) => { quad([P(u0, v0, d1), P(u1, v0, d1), P(u1, v1, d1), P(u0, v1, d1)], [nx, 0, nz], dull); quad([P(u1, v0, d1), P(u1, v0, d0), P(u1, v1, d0), P(u1, v1, d1)], [rx, 0, rz], dull); quad([P(u0, v0, d0), P(u0, v0, d1), P(u0, v1, d1), P(u0, v1, d0)], [-rx, 0, -rz], dull); quad([P(u0, v1, d1), P(u1, v1, d1), P(u1, v1, d0), P(u0, v1, d0)], [0, 1, 0], dull); quad([P(u0, v0, d0), P(u1, v0, d0), P(u1, v0, d1), P(u0, v0, d1)], [0, -1, 0], dull); if (back) quad([P(u1, v0, d0), P(u0, v0, d0), P(u0, v1, d0), P(u1, v1, d0)], [-nx, 0, -nz], dull); };
      const W = w / 2, H = h / 2, skin = gap + deep + 0.02;
      box(-W - e, W + e, -H - e, H + e, gap, gap + deep, kind === 2);
      // The image keeps continuous UVs over the modules. Facet normals and the
      // metal reveals are geometry so that oblique views and reflected rays agree.
      const divisions = grid || (bow ? Math.max(3, Math.round(w)) : 1);
      const out = (u: number) => skin + bow * (1 - (u / W) ** 2);
      for (let i = 0; i < divisions; i++) {
        const lo = i / divisions, hi = (i + 1) / divisions, a = w * (lo - 0.5), c = w * (hi - 0.5);
        const l = out(a), r = out(c), slope = (r - l) / (c - a), inv = 1 / Math.hypot(1, slope);
        const normal = [(nx - rx * slope) * inv, 0, (nz - rz * slope) * inv];
        quad([P(a, -H, l), P(c, -H, r), P(c, H, r), P(a, H, l)], normal, mark, lo, hi);
        if (bow) for (const side of [-1, 1]) {
          const y = side * H;
          const q = [P(a, y, l), P(c, y, r), P(c, y, skin - 0.03), P(a, y, skin - 0.03)];
          quad(side > 0 ? q : q.reverse(), [0, side, 0], dull);
        }
        if (grid && i) box(a - 0.014, a + 0.014, -H, H, l - 0.04, l + 0.032);
      }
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
