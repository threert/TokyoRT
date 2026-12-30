// What the years do to painted metal out of doors: the sun pales it, not everywhere alike; water runs down it and leaves
// its way behind; it chips where things knock against it, low down and along edges, to the primer or to the rust under it;
// the street throws up dust. How much of it all a thing has is its own.
import type * as THREE from "three/webgpu";
import { abs, clamp, cos, dot, exp, float, floor, fract, int, length, max, min, mix, normalize, select, sin, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import { layer } from "../bake/layers.ts";
import { fixture,stoolLow,stoolPitch } from "./fixtures.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

// The low-poly feet share a pressed profile. Across the shallow run
// the kit interpolates the vertical normal of the post into the rim.
// Keep that bend at the joint, with the roll visible at the outer edge.
export function pressedFoot(p:N,n:N,nw:N,table:boolean) {
  const post=table?.030:.025,run=table?.190:.175,rise=table?.025:.023,lip=table?.015:.012;
  const radius:N=length(p.xz).max(.0001), radial:N=p.xz.div(radius);
  const slope:N=smoothstep(post-.001,post+.014,radius).mul(smoothstep(lip-.0055,lip+.0004,p.y));
  const fraction:N=clamp(radius.sub(post).div(run),0,1);
  // Mean slope of a + b r³ is a + b/4.
  const bend:N=fraction.pow(3).mul(4*(rise/run-.034)).add(.034);
  const side:N=mix(float(1),bend,slope);
  const axis:N=normalize(vec3(radial.x.mul(side),slope,radial.y.mul(side)));
  // Rotate the local normal into the street. These instances only yaw.
  const f:N=n.xz.div(length(n.xz).max(.0001)),g:N=nw.xz.div(length(nw.xz).max(.0001));
  const c:N=dot(f,g),s:N=f.x.mul(g.y).sub(f.y.mul(g.x));
  const normal=normalize(vec3(c.mul(axis.x).sub(s.mul(axis.z)),axis.y,c.mul(axis.z).add(s.mul(axis.x))));
  return {normal,axis};
}

// A ceramic saucer has a rolled 5 mm lip and a shallow, concave well.
// The kit shares a normal between these slopes and the underside. Keep
// the inner glaze separate and integrate how much of the opening it sees.
export function saucerLight(p:N,n:N,nw:N,l:N,eye:N,base:N,ao:N,rough:N,normal:N){
  const q:N=vec2(p.x.sub(.08),p.z.sub(select(p.z.lessThan(0),float(-.18),float(.18))));
  const r:N=length(q).max(.0001),axis:N=q.div(r);
  const well:N=smoothstep(.025,.079,r),roll:N=smoothstep(.078,.085,r);
  const tilt:N=well.mul(roll.oneMinus()).mul(.83);
  const t:N=normalize(vec3(axis.x.negate().mul(tilt),float(1),axis.y.negate().mul(tilt)));
  const up:N=select(dot(n.xz,axis).lessThan(0),float(1),float(-1));
  const scaled:N=up.mul(length(t.xz)).div(length(nw.xz).max(.0001));
  normal.assign(normalize(vec3(nw.x.mul(scaled),t.y,nw.z.mul(scaled))));
  // Distant rays miss both the lip and the foot of this 17 cm dish.
  const access:N=clamp(t.y.mul(.47).add(.46).add(roll.mul(.07)),.63,1);
  ao.mulAssign(access);
  base.mulAssign(access);
  rough.assign(mix(float(.32),float(.227),well));
  const half:N=normalize(l.add(eye)),hl:N=max(dot(t,half),0).pow(83);
  return base.mul(dot(l,t).max(0)).add(hl.mul(.162));
}

/** Highlight of the actual fixed pendant on the turned steel. Work in
 * the seat's frame. Project the ray to the underside of the cushion,
 * which screens the post and part of the base from the luminous disk. */
export function steelHighlight(level:N,p:N,n:N,eye:N,rough:N) {
  const u:N=level.mod(2).mul(1.2).sub(.6),v:N=floor(level.div(2)).mod(2).mul(.8).sub(.4);
  const y:N=floor(level.div(4)).mul(stoolPitch).add(stoolLow);
  const delta:N=vec3(u,y,v).sub(p).toVar(),r2:N=max(dot(delta,delta),.28);
  const t:N=clamp(float(.65).sub(p.y).div(delta.y.max(.01)),0,1);
  const radius:N=t.mul(.145).add(.004),stop:N=length(p.xz.add(delta.xz.mul(t)));
  const visible:N=smoothstep(float(.17).sub(radius),radius.add(.17),stop);
  const L:N=normalize(delta),half:N=normalize(L.add(eye));
  const H:N=clamp(dot(n,half),0,1),V:N=clamp(dot(n,eye),0,1),U:N=clamp(dot(n,L),0,1);
  // A brushed foot with the angular width of the bulb included in
  // the distribution of microfacet normals.
  const a:N=clamp(rough,.24,.54).pow(2).add(float(.026).div(r2.sqrt())),k:N=a.mul(.5);
  const D:N=H.mul(H).mul(a.mul(a).sub(1)).add(1);
  const masking:N=V.mul(k.oneMinus()).add(k).mul(U.mul(k.oneMinus()).add(k));
  const F:N=clamp(dot(eye,half),0,1).oneMinus().pow(5).mul(.42).add(.58);
  const lobe:N=F.mul(a.mul(a)).div(D.mul(D).mul(4).mul(masking));
  return U.mul(L.y.max(0).pow(2)).mul(visible).mul(lobe.min(1.65)).div(r2);
}
export type Wear = { layers: { a: THREE.DataArrayTexture; b: THREE.DataArrayTexture }; /** Metres on the surface, and how they change from pixel to pixel. */ st: N; gx: N; gy: N; /** Metres over the ground. */ high: N; /** The way it faces, 1 straight up. */ up: N; /** 0 to 1, of the thing itself. */ age: N; /** How sharp its edges are here, how deep in a corner it lies. */ edge: N; cavity: N; base: N; rough: N };
// Honed concrete or varnished floorboards. Integrate each narrow joint over
// the projected pixel. Hide aggregate and lippage as they become too
// small, especially at a grazing angle through the glass.
export function shopFloor({layers,st,gx,gy,base,rough}:Pick<Wear,"layers"|"st"|"gx"|"gy"|"base"|"rough">,
  angle:N,normal:N,hash:(v:N)=>N,wood:N,tint:N) {
  const theta:N=angle.mul(Math.PI/256);
  const T:N=vec2(cos(theta),sin(theta)), B:N=vec2(T.y.negate(),T.x);
  const local=(d:N):N=>vec2(dot(d,T),dot(d,B));
  const uv:N=local(st).toVar(),dx:N=local(gx),dy:N=local(gy);
  const foot:N=abs(dx).add(abs(dy)).max(.0001).toVar();
  const pitch:N=select(wood,vec2(1.41,.135),vec2(.72));
  const joint:N=select(wood,float(.00175),float(.0033));
  const line:N=floor(uv.y.div(pitch.y));
  const stagger:N=hash(vec3(line,5.16,.52));
  const grid:N=uv.div(pitch).add(vec2(select(wood,stagger,float(0)),0)).toVar(),id:N=floor(grid);
  const phase:N=fract(grid).mul(pitch).add(joint.mul(.5)).toVar();
  const cover=(p:N)=>{
    const k:N=floor(p.div(pitch));
    return k.mul(joint).add(p.sub(k.mul(pitch)).min(joint));
  };
  const w:N=foot.mul(.5);
  const grout:N=clamp(cover(phase.add(w)).sub(cover(phase.sub(w))).div(foot),0,1).toVar();
  const seam:N=grout.x.add(grout.y).sub(grout.x.mul(grout.y));
  const close:N=smoothstep(.19,.035,max(foot.x,foot.y));
  const batch:N=hash(vec3(id,10.7)).sub(.5).mul(close).toVar();
  const surface:N=select(wood,int(layer.wood),int(layer.granite)),scale:N=select(wood,vec2(1.56,.62),vec2(.49));
  // Offset each plank in its scan. Never differentiate that offset
  // across a boundary, or the seam itself selects a blurred mip.
  const point:N=uv.div(scale).add(select(wood,vec2(batch.mul(4),batch),vec2(0)));
  const chip:N=(texture(layers.a,point) as N).depth(surface).grad(dx.div(scale),dy.div(scale)).rgb;
  const grit:N=dot(chip,vec3(.24,.67,.09)).sub(.5).mul(close).toVar();
  const polish:N=(texture(layers.b,point) as N).depth(surface).grad(dx.div(scale),dy.div(scale)).rg.sub(.5);
  const tilt:N=T.mul(polish.x).add(B.mul(polish.y)).mul(.16).mul(close);
  normal.assign(normalize(vec3(tilt.x,1,tilt.y.negate())));
  const board:N=tint.mul(chip.mul(chip).mul(3.02).add(.13));
  const stone:N=base.mul(grit.mul(.84).add(.96));
  base.assign(select(wood,board,stone).mul(batch.mul(select(wood,float(.24),float(.145))).add(1)).mul(seam.mul(-.55).add(1)));
  rough.assign(clamp(batch.mul(.081).add(select(wood,float(.32),float(.249))).add(grit.mul(.21)).add(seam.mul(.44)),.19,.84));
}

// A 1.16 m by 26 cm ceiling panel. Project each spine towards its
// nearest shelf lip. The source spans a range of angles there, so
// the occlusion changes smoothly as a book recedes under the board.
// Same .33 m pitch and .022 m boards as the in.books models.
export function readingLight(code:N,p:N,n:N,base:N,glow:N,lamps:N,night:N){
  const x:N=code.mod(7).sub(3).mul(.22),z:N=floor(code.div(7)).mod(4).mul(.28).add(.36);
  const y:N=select(code.lessThan(28),float(2.43),float(2.73));
  const dx:N=x.sub(p.x),dy:N=y.sub(p.y).max(0),dz:N=z.sub(p.z);
  const next:N=floor(p.y.sub(.1).div(.33)).add(1).mul(.33).add(.078);
  const gap:N=next.sub(p.y).max(.012),lip:N=float(.23).sub(p.z).max(0);
  const reach:N=lip.mul(dy).div(gap);
  const shadow:N=smoothstep(dz.sub(.13),dz.add(.13),reach).mul(smoothstep(.08,.11,p.y)).mul(smoothstep(2.12,2.07,p.y));
  const free:N=shadow.oneMinus().toVar();
  const illuminance:N=float(0).toVar();
  for(const u of [-.39,0,.39]){
    const v:N=vec3(dx.add(u),dy,dz), r2:N=dot(v,v).max(.24);
    illuminance.addAssign(dot(v,n).max(0).mul(dy).div(r2.mul(r2)).mul(.33));
  }
  const side:N=smoothstep(.6,.48,abs(p.x)).mul(.21).add(.79);
  const opening:N=gap.div(length(vec2(lip,gap))).mul(.74).add(.26);
  const indirect:N=side.mul(opening).mul(free.mul(.26).add(.64));
  const value:N=illuminance.mul(free).min(1.48).mul(.43).add(opening.mul(.048));
  glow.addAssign(base.mul(vec3(1,.963,.908)).mul(lamps).mul(mix(float(.44),float(.18),night)).mul(value).mul(side));
  base.mulAssign(indirect);
}
// Positions on the unscaled roller. Dirt on the ends is carried into the
// guides, while rain hitting the paving spatters the bottom few slats.
export function shutterWear({layers, gx, gy, base, rough, age}: Pick<Wear, "layers"|"gx"|"gy"|"base"|"rough"|"age">, p: N) {
  const offset: N = vec2(age.mul(8.53),age.mul(17.1));
  const noise = (x: number, y: number): N => (texture(layers.a,p.xy.div(vec2(x,y)).add(offset)) as N)
    .depth(layer.concreteWorn).grad(gx.div(vec2(x,y)),gy.div(vec2(x,y))).a.toVar();
  const fleck: N = noise(0.48,0.48), runs: N = noise(0.63,4.5);
  const old: N = fract(age.mul(41.13)).mul(0.69).add(0.31).toVar();
  const side: N = abs(p.x).toVar(), slat: N = floor(p.y.sub(0.1).div(0.075)).toVar();
  const variation: N = fract(slat.mul(slat.add(1.719)).mul(0.1737).add(age.mul(11.73))).sub(0.5);
  const guide: N = smoothstep(1.12,1.235,side).mul(smoothstep(1.274,1.239,side)).toVar();
  const foot: N = smoothstep(0.49,0.078,p.y.add(runs.sub(0.52).mul(0.39))).toVar();
  const splashes: N = foot.mul(smoothstep(0.62,0.23,fleck)).mul(0.89);
  const grease: N = guide.mul(smoothstep(0.69,0.33,runs)).mul(0.93);
  const stain: N = splashes.add(grease).add(smoothstep(0.32,0.19,runs).mul(0.39))
    .mul(old).mul(smoothstep(2.6,2.53,p.y)).min(1).toVar();
  const rubbed: N = smoothstep(0.14,0.022,length(vec2(side.mul(0.59),p.y.sub(0.5125))))
    .mul(smoothstep(0.34,0.65,fleck)).toVar();
  base.mulAssign(mix(vec3(1),vec3(0.49,0.405,0.32),stain));
  base.mulAssign(variation.mul(0.087).mul(old).add(1));
  rough.assign(clamp(rough.add(stain.mul(0.235)).sub(rubbed.mul(0.24)),0.12,1));
}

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
/** Approximate local occlusion between shelf boards that the coarser
 *  ray mesh can merge away. Measure in kit coordinates, including when
 *  a shop turns, scales or mirrors a cabinet. Leave the lamps alone. */
export function shelfShade(kind: N, p: N, ao: N, rough: N) {
  const fridge: N = kind.equal(fixture.fridge), island: N = kind.equal(fixture.gondola);
  const height: N = select(fridge, float(0.29), select(kind.equal(fixture.liquor), float(0.396), float(0.33)));
  const level: N = clamp(floor(p.y.sub(0.37).div(0.29)), 0, 4).toVar();
  const end: N = select(fridge, level.mul(-0.05).add(0.60),
    select(kind.equal(fixture.books), float(0.23), float(0.41)));
  const low: N = select(fridge, float(0.37), float(0.1));
  const space: N = p.y.sub(low).div(height);
  // Heights of the five shelves on both sides of an aisle.
  const row: N = select(island, step(0.42, p.y).add(step(0.70, p.y)).add(step(0.96, p.y)).add(step(1.22, p.y)), level);
  const deck: N = select(island, select(row.lessThan(1), float(0.12),
    row.mul(0.26).add(select(row.lessThan(2), float(0.16), float(0.18)))), low.add(floor(space).mul(height)));
  const top: N = select(island, select(row.lessThan(1), float(0.42), row.add(1).mul(0.26).add(0.18)), deck.add(height));
  const depth: N = select(island, select(row.lessThan(1), float(0.42), row.mul(-0.02).add(0.34)), end);
  const back: N = select(island, abs(p.z), p.z);
  const recess: N = depth.sub(back).max(0).toVar();
  // Less sky above the back panel than above the price rail. Opening
  // angle of the shelf above, scaled by the gap between the boards.
  const gap: N = top.sub(deck).max(0.05);
  const below: N = p.y.sub(deck).max(0);
  const edge: N = smoothstep(0.05, 0, below).mul(smoothstep(-0.01, 0.05, recess));
  const angle: N = recess.div(length(vec2(recess, gap.sub(below).max(0.035))));
  const between: N = smoothstep(low.sub(0.03), low, p.y).mul(smoothstep(select(fridge, float(1.87),
    select(island, float(1.5), float(2.1))), select(fridge, float(1.83), select(island, float(1.22), float(1.75))), p.y));
  const shade: N = angle.mul(select(fridge, float(0.56), float(0.78))).add(edge.mul(0.17)).mul(between);
  ao.mulAssign(clamp(shade.oneMinus(), 0.14, 1));
  rough.assign(clamp(rough.add(edge.mul(0.12)), 0.04, 0.98));
}
