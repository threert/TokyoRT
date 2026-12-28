// From the scene's light to the screen: the scene at the size that `hybrid.renderScale` says, put together over time to
// that of the window; then a camera: its meter, the glare of its lens, its white, its film and the crispness it gives a picture.
import * as THREE from "three/webgpu";
import { float, log2, luminance, max, mix, mrt, output, pass, screenSize, smoothstep, uniform, uv, vec2, vec3, vec4, velocity, uvec2, screenCoordinate, hash } from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { createExposureMeter, createMotionResolve, createWhiteBalance } from "@threert/three/hybrid";

/** Fitted to what 65 photographs of Tokyo streets measure - how bright their darkest, middle and brightest parts are, how
 *  strong their colours, how much there is to see at each size - by the same numbers of 24 views of ours that were chosen by chance. */
export const CAMERA = {
  /** What the meter makes of the middle of a picture, and how far it goes there from the exposure for open ground: 0 not at all, 1 all the way. */ key: 0.282, adapt: 0.72,
  /** How much its parts are evened out against each other. */ local: 0.34, /** And how much more what lies far below the rest, from so many stops on: a camera of today shows the underside of a bridge from the street, not a black hole. */ lift: 0.5, from: 1.2,
  /** The film: contrast round middle grey, the light that is white on it, how late it bends towards that, and what is black. */ contrast: 1.75, white: 1.95, shoulder: 0.885, black: 0.021,
  /** Share of the film that sees the colours one by one: they go deeper in the dark and pale in the light. */ each: 0.58, saturation: 1.04, /** How much deeper it shows weak colours: a wall that is nearly grey is cream or blue on a photograph, and what is red is no redder. */ faint: 1.5, warm: -0.068, tint: 0.036,
  /** Sunlight is yellow and shade is blue, but a camera's picture of them is nearly grey: how much of a weak cast it takes away, and up to which (in stops between blue and red). */ even: 0.08, cast: 0.45, /** The same for what is bluish: shade. */ shade: 0.38,
  /** And in the dark, where a street's shade lies and its sky does not: photographs show asphalt in the shade as grey as in the sun (0.05 stops between red and blue in the middle of 46), and the film deepens what cast is left. The green goes up with it, or grey comes out purple. */ deep: 0.85, reach: 1.25,
  /** And how much of the cast that all of the picture has: a street that lies in the shade comes out grey as well. */ balance: 0.55,
  /** How far fine detail is brought out against what is round it. */ crisp: 1.3, /** Light that the lens scatters. */ glow: 0.03, /** Noise of the sensor, in steps of L*: where nothing is to be seen a photograph has 0.4 to 0.7. */ grain: 0.55, /** Noise in its colours, in steps of a* and b*, in blots of three pixels: flat grey has 0.6 to 0.8 of it on a photograph. */ blots: 0.75,
};
export type PictureOptions = Partial<typeof CAMERA> & { /** The light itself, for fitting the camera. */ raw?: boolean };
export class Picture {
  /** No two cameras agree on what is white: how much more red, green and blue this one sees. */ readonly own = uniform(new THREE.Vector3(1, 1, 1));
  private readonly pipeline: THREE.RenderPipeline; private readonly view: ReturnType<typeof pass>; private readonly meter: ReturnType<typeof createExposureMeter>; private readonly balance: ReturnType<typeof createWhiteBalance>; private readonly resolve: ReturnType<typeof createMotionResolve>; private readonly level = uniform(1); private readonly bias = uniform(1); private readonly frame = uniform(0, "uint"); /** 1 by day, 0 at night. */ private readonly day = uniform(1); /** The colour of the light, as far as the camera takes it for white. */ private readonly white = uniform(new THREE.Vector3(1, 1, 1));
  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, options: PictureOptions = {}) {
    const { key, adapt, local, contrast: a, white: hi, shoulder, black, each, saturation, faint, warm, tint, crisp, glow, grain, blots, even: greyed, cast, shade, deep, reach, balance, lift, from } = { ...CAMERA, ...options };
    const view = this.view = pass(scene, camera); view.setMRT(mrt({ output, velocity }));
    this.resolve = createMotionResolve(view.getTextureNode(), view.getTextureNode("depth"), view.getTextureNode("velocity"), camera);
    const light = this.resolve.getTextureNode(); this.meter = createExposureMeter(light, { middleGrey: 0.2, minimum: 0.12, maximum: 128, brighten: 0.5, dim: 0.22 }); this.balance = createWhiteBalance(light, { strength: balance, limit: 0.7, settle: 0.8, reference: this.white.z.div(this.white.x) as any });
    // Equal steps for 16 stops, from 2^-10 to 2^6 times the grey of open ground.
    if (options.raw) { this.pipeline = new THREE.RenderPipeline(renderer, vec4(log2(light.rgb.mul(this.level).div(this.white).max(1e-5)).add(10).div(16).clamp(0, 1), 1)); this.pipeline.outputColorTransform = false; return; }
    // `level` is the exposure of open ground at this hour. At night what is dark stays so.
    const by = (day: number, night: number) => mix(float(night), float(day), this.day), /* At night it does not go as far: what is dark stays so. */ whole: any = this.meter.gain.min(by(128, 24)), evened: any = this.meter.localGain({ strength: Math.max(local, 1e-3), shadows: 3, highlights: 1.4 }).div(this.meter.gain), parts = evened.mul((log2 as any)(evened).div(Math.max(local, 1e-3)).sub(from).clamp(0, 5).mul(this.day.mul(lift)).exp2());
    const gain = whole.mul(parts).mul(this.level.div(whole).pow(by(1 - adapt, 0.62))).mul(this.bias).mul(key / 0.2), seen = light.rgb.mul(gain), shines = (glow ? seen.add(bloom(vec4(seen.min(24), 1), glow, 0.55, 1.1).rgb) : seen).div(this.white).mul(mix(vec3(1), this.balance.gain, this.day)).mul(this.own).mul(vec3(1 + warm, 1 - tint, 1 - warm));
    // Through (black, 0), middle grey and (white, 1), with a toe and a shoulder: the curve of T. Lottes, "Advanced Techniques and Optimization of HDR Color Pipelines", GDC 2016.
    const mid = 0.18, A = hi ** (a * shoulder), M = mid ** (a * shoulder), b = (hi ** a * mid - mid ** a) / ((A - M) * mid), c = (A * mid ** a - hi ** a * M * mid) / ((A - M) * mid), stretch = mid / (mid - black);
    // No `Fn` round this: the renderer looks for the scene's pass in what the picture is made of, and does not look into functions.
    const px = vec2(1).div(screenSize), at = (x: number, y: number) => log2(luminance((light as any).sample(uv().add(px.mul(vec2(x, y)))).rgb).max(1e-5)), edge: any = log2(luminance(light.rgb).max(1e-5)).mul(4).sub(at(1, 0)).sub(at(-1, 0)).sub(at(0, 1)).sub(at(0, -1)).mul(crisp / 4), /* As far as a camera takes it: the grain of a wall comes out, and a leaf against the sky gets no more than a thin rim. */ sharp = edge.div(edge.div(0.42).pow2().add(1).sqrt()).exp2();
    /* No colour is so pure that the other layers of the film see nothing of it: what shines strongly goes pale, not garish. */
    const dark: any = smoothstep(0.34, 0.09, luminance(shines)), leans: any = (log2 as any)(shines.z.max(1e-5).div(shines.x.max(1e-5))), /* More of the blue than of the yellow, and nothing of what is blue itself: a street in the shade is grey on a photograph, its sky is not. */ back: any = leans.clamp(-cast, 0).mul(greyed / 2).add(mix(leans.clamp(0, cast * 1.3).mul(shade / 2).mul(smoothstep(1.7, 0.7, leans)), leans.clamp(0, reach).mul(deep / 2).mul(smoothstep(2.3, 1.3, leans)), dark)).mul(this.day), pure = shines.mul(vec3(back.exp2(), back.mul(dark).mul(0.24).exp2(), back.negate().exp2())).mul(sharp), lit: any = max(mix(pure, vec3(luminance(pure)), 0.08).sub(black), 1e-6).mul(stretch), grey: any = luminance(lit), x: any = vec4(lit, grey).pow(a), y: any = x.div(x.pow(shoulder).mul(b).add(c)).min(1), full: any = lit.mul(y.w.div(grey)), peak: any = max(full.x, full.y, full.z, 1), /* What is brighter than the film can show in its own colour goes pale. */ even = mix(vec3(1), full.div(peak), float(1).div(peak)), toned = mix(even, y.xyz, each);
    const top: any = max(toned.x, max(toned.y, toned.z)).max(1e-4), pale: any = smoothstep(0.42, 0.08, top.sub(toned.x.min(toned.y).min(toned.z)).div(top)), film: any = max(mix(vec3(luminance(toned)), toned, (mix as any)(float(saturation), float(saturation * faint), pale)), 0), Y: any = luminance(film), spot = uvec2(screenCoordinate.xy), seed = spot.y.mul(8192).add(spot.x).add(this.frame.mul(15731743)), one = (i: number) => hash(seed.add(i * 536870923 >>> 0)), noise = one(0).add(one(1)).add(one(2)).sub(1.5).mul(2);
    // A sensor sees one colour at a time and guesses the others from what is round it, so its noise in them is wider than its noise in the light. Red goes up as green goes down: the light stays.
    const wide: any = screenCoordinate.xy.div(3), corner: any = uvec2(wide.floor()), into: any = wide.fract(), ease: any = into.mul(into).mul(into.mul(-2).add(3)), blot = (k: number) => { const v = (i: number, j: number) => hash(corner.y.add(j).mul(8192).add(corner.x.add(i)).add(this.frame.mul(9973341)).add(k * 715827883 >>> 0)); return (mix as any)((mix as any)(v(0, 0), v(1, 0), ease.x), (mix as any)(v(0, 1), v(1, 1), ease.x), ease.y).sub(0.5).mul(5.3 * blots); };
    const root: any = Y.max(1e-4).pow(-1 / 3), reds: any = blot(1).mul(0.0188).mul(root), blues: any = blot(2).mul(0.015).mul(root), grainy: any = film.mul(vec3(1, 1, 1).add(vec3(reds, reds.mul(-0.3), blues).mul(Y.mul(-0.6).add(1))));
    this.pipeline = new THREE.RenderPipeline(renderer, vec4((max as any)(grainy.add(noise.mul(by(1, 1.7)).mul(grain * 3 / 116).mul(Y.pow(2 / 3)).mul(Y.mul(-0.55).add(1))), 0), 1));
  }
  /** Draws the scene with a share of the window's pixels along each edge, where nothing else does that. What is put together over time still has all of them. */
  set share(s: number) { this.view.setResolutionScale(s); }
  /** After a cut: nothing of the last picture is worth keeping. */
  reset() { this.meter.reset(); this.balance.reset(); this.resolve.reset(); }
  /** `light`: what falls on open ground. */
  render(dt: number, level: number, bias: number, night = 0, light?: THREE.Color) {
    if (light) { const grey = Math.max(1e-6, 0.2126 * light.r + 0.7152 * light.g + 0.0722 * light.b), /* A camera takes the colour of a day's light for white, and half of what the evening adds to it. */ to = (v: number) => { const e = Math.log(Math.max(1e-3, v / grey)), all = Math.max(-0.18, Math.min(0.18, e)); return Math.exp((all + (e - all) * 0.45) * (1 - night)); }; this.white.value.set(to(light.r), to(light.g), to(light.b)); }
    this.frame.value = (this.frame.value + 1) % 65536; this.level.value = level; this.day.value = 1 - night; this.bias.value = bias; this.meter.advance(dt); this.balance.advance(dt); this.pipeline.render();
  }
}
