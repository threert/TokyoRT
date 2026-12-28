// Walls that have no windows of their own: a block of the city is volumes, and each wall says in numbers how it is divided
// (bake/wall-code.ts). Here the openings are cut into it, with their depth; the panes are handed to the shader of glass, that
// puts the same rooms and blinds behind them as behind the panes of the cells. By night whole floors and whole homes have their
// lamps on, not one window here and one there. What is too small to be seen turns into its mean.
import { If, abs, bool, clamp, dFdx, dFdy, dot, exp, float, floor, fract, int, max, min, mix, positionWorld, select, sign, smoothstep, step, vec2, vec3, vec4 } from "three/tsl";
import { GLASS, HABITS, SHOPGLASS, type Habit } from "../bake/layers.ts";
import { BAY, FIRST, STOREY, UV_MIDDLE, UV_STEP } from "../bake/wall-code.ts";

type N = any;
/** Four numbers from what a vertex carries, for its wall. */
export const packed = (uv: N, paint: N): N => { const p: N = paint.mul(255).add(0.5).floor(); return vec4(uv.div(UV_STEP).add(UV_MIDDLE + 0.5).floor(), p.x.add(p.y.mul(256)), p.z.add(p.w.mul(256))); };
const part = (v: N, from: number, size: number): N => floor(v.div(from)).mod(size);
/** Which of the layers a wall is made of. */
export const stuff = (codes: N): N => int(part(codes.w.add(0.5), 16, 16));

/** What the shader of glass wants to know of a pane. */
export type Pane = { /** Metres from its middle, and over its sill. */ at: N; seed: N; habit: N; common: N; single: N; /** Which glass. */ make: N; /** 0 or 1 if it is known whether the lamps behind it are on, else less than 0. */ lit: N; warmth: N };
export type Bare = { codes: N; hash: (p: N) => N; nw: N; Tw: N; view: N; tint: N; slow: N; night: N; lamps: N; toSun: N; base: N; rough: N; metal: N; ao: N; glow: N; normal: N; id: N; pane: Pane; /** The ground's height. */ ground: N; far: N; /** What it looks like where a window is too small to look into, and how much of that there is here. */ mean: Mean };
export type Mean = { base: N; rough: N; metal: N; ao: N; glow: N; much: N };

/** Before the panes are drawn; `mean` is mixed in after. */
export function facade({ codes, hash, nw, Tw, view, tint, slow, night, lamps, toSun, base, rough, metal, ao, glow, normal, id, pane, ground, far, mean }: Bare): void {
  const c: N = codes.add(0.5).floor().toVar(), W0: N = part(c.x, 16, 4096).mul(BAY[1]).add(BAY[0]), alongZ: N = part(c.x, 1, 2).greaterThan(0.5), windows: N = part(c.x, 2, 4).toVar(), shop: N = part(c.x, 8, 2).greaterThan(0.5);
  const H: N = part(c.y, 16, 4096).mul(STOREY[1]).add(STOREY[0]).toVar(), order: N = part(c.y, 1, 4).toVar(), balcony: N = part(c.y, 8, 2).greaterThan(0.5), use: N = part(c.y, 4, 2).mul(4).add(part(c.w, 16384, 4)).toVar(), first: N = part(c.z, 256, 256).add(part(c.w, 1, 16).mul(256)).mul(FIRST[1]).add(FIRST[0]).toVar(), storeys: N = part(c.w, 256, 64).toVar(), phase: N = part(c.z, 1, 256).div(256);
  const is = (k: number): N => abs(use.sub(k)).lessThan(0.5), house: N = is(0), flats: N = is(1), office: N = is(2), hotel: N = is(3), zakkyo: N = is(4), hall: N = is(5), curtain: N = is(6);
  const wallOrder: N = order.lessThan(0.5), grid: N = abs(order.sub(1)).lessThan(0.5), bands: N = abs(order.sub(2)).lessThan(0.5), sheet: N = order.greaterThan(2.5);
  // Along the axis of the world that it was measured on. A coarse triangle may face another way than its wall did.
  const nx: N = abs(nw.x), nz: N = abs(nw.z), z: N = select(abs(nx.sub(nz)).greaterThan(0.3), nx.greaterThan(nz), alongZ), along: N = select(z, positionWorld.z, positionWorld.x), t: N = select(z, nx, nz).max(0.5).toVar(), way: N = select(z, sign(nw.x).negate(), sign(nw.z)).toVar(), W: N = W0.div(t).toVar();
  const u: N = along.div(W0).add(phase).toVar(), v: N = positionWorld.y.sub(first).div(H).toVar(), iu: N = floor(u).toVar(), iv: N = floor(v).max(-1).toVar(), low: N = v.lessThan(0).toVar(), up: N = positionWorld.y.sub(ground).toVar();
  const x0: N = fract(u).sub(0.5).mul(W).mul(way).toVar(), SHOP = 4;
  /** Over the floor. That of the street is where the floor above says it is: the ground comes from a picture, and is too rough for the edge of a window. */
  const y0: N = select(low.and(shop), positionWorld.y.sub(first).add(SHOP), select(low, v.add(1).mul(H), fract(v).mul(H))).toVar();
  /** Metres to a pixel, along and up. */
  const fx: N = abs(dFdx(along)).add(abs(dFdy(along))).div(t).max(1e-4).toVar(), fy: N = abs(dFdx(positionWorld.y)).add(abs(dFdy(positionWorld.y))).max(1e-4).toVar(), px: N = max(fx, fy).toVar();
  /** Which building. */
  const seed: N = fract(dot(tint, vec3(17.31, 31.7, 57.9)).add(first.mul(3.17)).add(storeys.mul(0.137))).toVar(), one = (a: N, b: N, k: number): N => hash(vec3(a.mod(251), b.add(seed.mul(61)), k)), own = (k: number): N => fract(seed.mul(k)).toVar();
  const r1 = own(7.13), r2 = own(13.7), r3 = own(29.3), r4 = own(41.9);
  // ---- where the openings are
  /** Homes have the way to their doors on one side of the house, and balconies on the other. */
  const walk: N = flats.and(balcony).and(fract(seed.mul(5.3).add(select(z, 0.5, 0)).add(way.mul(0.25)).add(0.25)).greaterThan(0.62)).toVar(), glassy: N = sheet.or(bands), open: N = balcony.and(walk.not()).and(low.not()), store: N = low.and(shop).toVar();
  const half: N = select(store, W.mul(0.5).sub(0.07), select(glassy.and(low.not().or(sheet)), W.mul(0.5), select(open, min(W.mul(0.5).sub(0.22), 1.5), select(grid, W.mul(0.5).sub(r1.mul(0.16).add(0.2)), select(house, min(W.mul(0.5).sub(0.35), r1.mul(0.35).add(0.55)), min(W.mul(0.5).sub(0.28), r1.mul(0.4).add(0.62))))))).max(0.2).toVar();
  const sill: N = select(store, ground.sub(first).add(SHOP + 0.16), select(open, float(0.08), select(sheet, r2.mul(0.35).add(0.35), select(bands, r2.mul(0.2).add(0.82), select(grid, r2.mul(0.3).add(0.6), select(house, float(0.9), r2.mul(0.25).add(0.82))))))).toVar();
  const head: N = select(store, float(SHOP - 1.02), select(open, float(2.12), select(sheet, H.sub(0.3), select(glassy, H.sub(0.52), select(grid, H.sub(0.48), min(H.sub(0.42), sill.add(r3.mul(0.35).add(1.3)))))))).max(sill.add(0.3)).toVar();
  const deep: N = select(store, float(0.22), select(sheet, float(0.05), select(open, float(0.08), select(grid, r4.mul(0.2).add(0.2), select(house, float(0.07), r4.mul(0.1).add(0.11)))))).toVar();
  const w1: N = one(iu, iv, 1.7).toVar(), w2: N = one(iu, iv, 5.3).toVar(), some: N = one(iu, iv, 9.1).toVar();
  /** Floors of machines have blades before them and no panes. */
  const plant: N = curtain.and(storeys.greaterThan(9)).and(abs(iv.sub(storeys.sub(1))).lessThan(0.5)).and(r3.greaterThan(0.35));
  const there: N = windows.greaterThan(0.5).and(iv.lessThan(storeys.sub(0.5))).and(plant.not()).and(select(low, up.greaterThan(-0.2).and(store.or(some.lessThan(0.62))), select(windows.lessThan(1.5), one(iu, float(5), 9.1).lessThan(0.46).and(some.lessThan(0.97)), select(house, some.lessThan(0.86), select(hall, some.lessThan(0.4), select(glassy.or(open), bool(true), some.lessThan(0.965))))))).toVar();
  // ---- who has the lamps on
  const busy: N = select(office.or(curtain).or(is(7)), r2.mul(0.45).add(0.3), select(zakkyo, float(0.74), float(1))).toVar(), wide: N = floor(one(float(0), iv, 3.9).mul(9)).add(select(zakkyo, float(12), float(4))), unit: N = floor(iu.add(floor(r1.mul(17))).div(wide)).toVar(), firm: N = one(unit, iv, 21.7).toVar(), kin: N = one(floor(iu.add(0.01).div(2)), iv, 33.1).toVar();
  const works: N = step(one(float(1), iv, 2.9), busy).mul(step(firm, 0.68)).mul(step(0.05, w1)), home: N = step(kin, select(house, float(0.62), select(hotel, float(0.6), float(0.52)))).mul(step(w1, select(hotel, float(0.8), float(0.66)))), late: N = select(store, step(0.14, one(floor(iu.div(3)), iv, 8.3)), select(house.or(flats).or(hotel), home, select(hall, step(0.9, w1), max(works, step(0.975, w2))))).toVar();
  const lit: N = select(night.greaterThan(0.5), late, late.mul(step(w2, select(store, float(1), float(0.4))))).toVar(), level: N = select(store, float(1.5), select(house.or(flats).or(hotel), kin.mul(13).fract().mul(0.55).add(0.35), firm.mul(19).fract().mul(0.5).add(0.62))).mul(w2.mul(0.24).add(0.88)).toVar();
  const cool: N = select(house.or(flats).or(hotel), step(0.84, fract(kin.mul(7.7))), select(store.or(zakkyo), step(0.45, fract(firm.mul(5.9))), step(0.18, fract(firm.mul(5.9))))), warmth: N = mix(mix(vec3(1, 0.68, 0.38), vec3(1, 0.82, 0.58), w2), mix(vec3(1, 0.93, 0.79), vec3(0.9, 0.97, 1), fract(firm.mul(11.3))), cool).toVar();
  // ---- the wall itself
  const frames: N = select(r4.lessThan(0.34), vec3(0.42, 0.44, 0.45), select(r4.lessThan(0.6), vec3(0.045, 0.043, 0.04), select(r4.lessThan(0.82), vec3(0.15, 0.115, 0.08), vec3(0.62, 0.62, 0.59)))).toVar();
  const line = (d: N, w: number | N, foot: N): N => clamp((float(w) as N).sub(d).div(foot).add(0.5), 0, 1).mul(min((float(w) as N).mul(2).div(foot), 1)), solid: N = low.not().or(up.greaterThan(0)), near: N = smoothstep(0.36, 0.17, px).toVar();
  const sashes: N = max(floor(half.mul(2).div(select(store, float(1.9), select(glassy.or(grid), float(1.35), float(0.88)))).add(0.5)), 1).toVar();
  // Rain comes down in pipes, between two bays and a hand before the wall: round, so lit along its middle, with its shadow beside it.
  const joint: N = floor(u.add(0.5)).toVar(), pipe: N = wallOrder.and(open.not()).and(iv.lessThan(storeys)).and(one(joint, float(9), 27.1).lessThan(select(windows.greaterThan(1.5), float(0.07), float(0.2)))).toVar(), px0: N = fract(u.add(0.5)).sub(0.5).mul(W).mul(way).toVar(), body: N = line(abs(px0), 0.055, fx).toVar(), cast: N = line(abs(px0.add(way.mul(0.1))), 0.05, fx).mul(0.35);
  If(pipe, () => { base.assign(mix(base.mul(cast.oneMinus()), mix(tint, vec3(0.42), 0.35).mul(clamp(px0.div(0.055).abs(), 0, 1).pow(2).mul(-0.45).add(1.05)), body)); rough.assign(mix(rough, float(0.45), body)); });
  // Where one floor was poured on the other; what runs off a sill leaves its marks below.
  const seam: N = line(min(fract(v), fract(v).oneMinus()).mul(H), 0.012, fy).mul(select(low.or(house), float(0), float(0.4))), marks: N = select(there.and(abs(x0).lessThan(half.add(0.06))).and(y0.lessThan(sill)), exp(sill.sub(y0).mul(-1.6)).mul(slow.mul(0.3).add(0.05)), float(0));
  base.mulAssign(seam.oneMinus().mul(marks.oneMinus()).mul(smoothstep(-0.1, 0.55, up).mul(0.24).add(0.76)));
  // Under a balcony it is dim, and the slab over it has the shade.
  ao.mulAssign(select(open.or(walk), smoothstep(H.sub(0.1), H.mul(0.35), y0).mul(0.5).add(0.5), float(1)));
  // Plates between the panes of a front of glass.
  If(sheet.and(low.not()).and(windows.greaterThan(0.5)), () => { base.assign(mix(mix(vec3(0.16, 0.185, 0.2), tint, 0.45), tint, step(0.55, r1))); rough.assign(mix(float(0.16), float(0.42), step(0.55, r1))); metal.assign(0.5); normal.assign(nw); });
  If(plant, () => { const k: N = fract(positionWorld.y.div(0.16)), seen: N = smoothstep(0.12, 0.04, fy); base.assign(tint.mul(0.55).mul(mix(float(0.6), smoothstep(0, 0.8, k).mul(0.9).add(0.15), seen))); rough.assign(0.6); });
  // Boards over the shops, one to every few bays, and shutters where one is closed.
  const trade: N = floor(iu.add(floor(r2.mul(3))).div(floor(r3.mul(2)).add(2))).toVar(), t1: N = one(trade, float(3), 14.9).toVar(), t2: N = one(trade, float(3), 19.3).toVar(), over: N = first.sub(positionWorld.y).toVar(), board: N = store.and(over.lessThan(0.94)).and(over.greaterThan(0.2)).toVar();
  const colour: N = select(t1.lessThan(0.3), vec3(0.74, 0.73, 0.69), select(t1.lessThan(0.42), vec3(0.42, 0.045, 0.035), select(t1.lessThan(0.52), vec3(0.03, 0.09, 0.25), select(t1.lessThan(0.62), vec3(0.035, 0.18, 0.09), select(t1.lessThan(0.72), vec3(0.62, 0.36, 0.05), select(t1.lessThan(0.88), vec3(0.03, 0.03, 0.034), vec3(0.2, 0.12, 0.07))))))).toVar(), shut: N = store.and(t2.lessThan(mix(float(0.1), float(0.3), night))).toVar();
  If(board, () => {
    // Letters from across the street: strokes in squares, a word of them in the middle of its board.
    const span: N = floor(r3.mul(2)).add(2).mul(W), a: N = along.div(t).mul(way), mid: N = trade.add(0.5).mul(floor(r3.mul(2)).add(2)).sub(floor(r2.mul(3))).sub(phase).mul(W0).div(t).mul(way), s: N = a.sub(mid).toVar(), em = 0.44, n: N = floor(t2.mul(4)).add(3), inWord: N = step(abs(s), n.mul(em / 2)).mul(step(abs(over.sub(0.57)), 0.2)), cell: N = floor(s.div(em).add(n.mul(0.5))), g: N = vec2(fract(s.div(em).add(n.mul(0.5))), over.sub(0.37).div(0.4)).toVar(), stroke = (k: number): N => { const h1: N = one(cell.add(trade.mul(7)), float(k), 51.7), at: N = h1.mul(0.7).add(0.15), flat: N = step(0.5, fract(h1.mul(17))); return mix(line(abs(g.x.sub(at)).mul(em), 0.022, px), line(abs(g.y.sub(at)).mul(em), 0.022, px), flat).mul(step(0.1, g.x)).mul(step(g.x, 0.9)); };
    const word: N = max(max(stroke(1), stroke(2)), max(stroke(3), stroke(4))).mul(inWord), ink: N = select(dot(colour, vec3(0.33)).greaterThan(0.3), vec3(0.04, 0.04, 0.05), vec3(0.8, 0.79, 0.74)), edge: N = line(span.mul(0.5).sub(abs(s)), 0.05, fx);
    base.assign(mix(mix(colour, ink, word), frames, edge)); rough.assign(0.45); metal.assign(0); normal.assign(nw); ao.assign(1);
    glow.assign(mix(colour, ink, word).mul(edge.oneMinus()).mul(step(0.3, t2)).mul(lamps).mul(mix(float(0.02), float(1.1), night)));
  });
  If(shut.and(board.not()).and(y0.lessThan(head)), () => { const k: N = fract(up.div(0.09)), seen: N = smoothstep(0.05, 0.02, fy); base.assign(mix(vec3(0.42, 0.43, 0.42), vec3(0.3, 0.36, 0.38), t1).mul(mix(float(0.85), smoothstep(0, 0.7, k).mul(0.4).add(0.6), seen))); rough.assign(0.55); });
  // ---- openings, near enough to see into
  const share: N = float(0).toVar(), cut: N = there.and(shut.not()).and(abs(x0).lessThan(half)).and(y0.greaterThan(sill)).and(y0.lessThan(head)).toVar();
  If(cut.and(near.greaterThan(0)), () => {
    const iz: N = max(dot(view, nw), 0.12), to: N = vec2(dot(view, Tw), view.y).negate().div(iz).mul(deep).clamp(-0.7, 0.7), p: N = vec2(x0, y0).add(to).toVar();
    // From band to band the glass goes on into the next bay.
    If(glassy.or(store), () => { p.x.subAssign(W.mul(floor(p.x.div(W).add(0.5)))); });
    const within: N = abs(p.x).lessThan(half).and(p.y.greaterThan(sill)).and(p.y.lessThan(head));
    If(within, () => {
      const s: N = p.x.add(half).div(half.mul(2)).mul(sashes).toVar(), wide2: N = half.mul(2).div(sashes), rail: N = min(fract(s), fract(s).oneMinus()).mul(wide2), rim: N = min(min(half.sub(abs(p.x)), rail), min(p.y.sub(sill), head.sub(p.y))), bar: N = line(rim, select(store, float(0.03), select(sheet, float(0.035), float(0.042))), px).toVar();
      // Light on the rim of a deep opening, and the shadow that its head throws on it.
      If(bar.greaterThan(0.5), () => { base.assign(frames); rough.assign(0.42); metal.assign(0.3); normal.assign(nw); ao.assign(0.75); }).Else(() => {
        const who: N = select(house.or(flats), kin, firm).toVar(), pick = (...l: Habit[]): N => l.map((h, i) => [h, i] as const).reduce((r: N, [h, i]) => select(who.mul(23.7).fract().mul(l.length).greaterThanEqual(i), float(HABITS.indexOf(h)), r), float(HABITS.indexOf(l[0])));
        id.assign(select(store, int(SHOPGLASS), int(GLASS))); pane.at.assign(vec2(p.x, select(store, p.y.sub(sill).sub(0.79), p.y.sub(0.85)))); pane.seed.assign(w1); pane.common.assign(select(house.or(flats), kin, firm)); pane.single.assign(w2); pane.make.assign(select(sheet, seed.mul(0.6).add(0.4), seed));
        pane.habit.assign(select(house.or(flats).or(hotel), pick("drapes", "lace", "lace", "drapes", "bare", "roller"), pick("slats", "rollers", "bare", "roller", "tilted", "upright", "bare", "stacked", "film"))); pane.lit.assign(lit.mul(level)); pane.warmth.assign(warmth);
      });
    }).Else(() => {
      // The sides of the hole: the light comes in from the front, from above least.
      const top: N = p.y.greaterThan(head), bottom: N = p.y.lessThan(sill); normal.assign(select(top, vec3(0, -1, 0), select(bottom, vec3(0, 1, 0), Tw.mul(sign(p.x).negate())))); ao.assign(select(top, float(0.35), select(bottom, float(0.8), float(0.6)))); base.assign(select(bottom, frames.max(0.2), base)); rough.assign(0.8);
    });
  });
  // The sill that stands out a little, and lintels of light along the walks of flats.
  If(there.and(glassy.not()).and(open.not()).and(store.not()).and(low.not()).and(abs(x0).lessThan(half.add(0.05))), () => { const s: N = line(abs(y0.sub(sill.sub(0.03))), 0.03, fy); base.assign(mix(base, frames.max(0.24), s.mul(near))); });
  const bulb: N = walk.and(low.not()).and(iv.lessThan(storeys)).and(iu.mod(2).lessThan(0.5)).toVar(), dot2: N = clamp((float(0.16) as N).sub(abs(x0)).div(fx).add(0.5), 0, 1).mul(clamp((float(0.05) as N).sub(abs(y0.sub(2.35))).div(fy).add(0.5), 0, 1)).mul(min(fx.reciprocal().mul(0.32), 1)).mul(min(fy.reciprocal().mul(0.1), 1)), around: N = exp((vec2(x0, y0.sub(2.3)) as N).length().mul(-1.5));
  glow.addAssign(select(bulb, vec3(1, 0.86, 0.62).mul(dot2.mul(5)).add(base.mul(vec3(1, 0.84, 0.6)).mul(around.mul(0.5))).mul(lamps).mul(night), vec3(0)));

  // Where a window is less than a few pixels: its share of the wall, with the mean of what is behind it.
  const kx: N = fx.div(W), ky: N = fy.div(H), hx: N = half.div(W), my: N = sill.add(head).mul(0.5).div(H), hy: N = head.sub(sill).mul(0.5).div(H), ux: N = abs(fract(u).sub(0.5)), uy: N = abs(select(low, y0.div(H), fract(v)).sub(my)), inX: N = mix(smoothstep(hx.sub(kx.mul(0.5)), hx.add(kx.mul(0.5)), ux).oneMinus(), hx.mul(2), smoothstep(0.3, 0.8, kx)), inY: N = mix(smoothstep(hy.sub(ky.mul(0.5)), hy.add(ky.mul(0.5)), uy).oneMinus(), hy.mul(2), smoothstep(0.3, 0.8, ky));
  share.assign(select(there.and(shut.not()).and(up.greaterThan(0)), select(glassy.or(store), mix(inX, 1, 0.8), inX).mul(inY), float(0)));
  const mirror: N = select(sheet, float(1), select(bands, float(0.7), float(0.4))), pale: N = select(house.or(flats).or(hotel), smoothstep(0.45, 0.6, fract(kin.mul(23.7))).mul(0.2), step(0.6, fract(firm.mul(23.7))).mul(0.16)), glass: N = mix(vec3(0.05, 0.057, 0.062), mix(vec3(0.17, 0.21, 0.24), tint, 0.25), mirror).add(pale).mul(w1.mul(0.22).add(0.89));
  const k: N = near.oneMinus().toVar(), wall: N = select(cut.and(near.greaterThan(0)), tint, base);
  mean.much.assign(k); mean.base.assign(mix(wall, glass, share)); mean.rough.assign(mix(rough.max(0.7), float(0.18), share)); mean.metal.assign(share.mul(mirror).mul(0.65)); mean.ao.assign(mix(select(cut, float(1), ao), 1, share));
  // Rooms are brightest at their ceilings. Between the eye and a window far away there is less that outshines it.
  const high: N = clamp(y0.sub(sill).div(head.sub(sill)), 0, 1), fade: N = mix(float(1), high.mul(high).mul(1.1).add(0.5), smoothstep(0.3, 0.08, ky)), rooms: N = warmth.mul(lit).mul(level).mul(share).mul(fade).mul(mix(float(0.02), select(store, float(0.32), float(0.15)), night)).mul(lamps).mul(smoothstep(300, 2600, far).mul(1.5).add(1)).mul(smoothstep(1500, 6000, far).mul(-0.86).add(1));
  mean.glow.assign(glow.mul(select(cut, float(0), float(1))).add(rooms));
}
