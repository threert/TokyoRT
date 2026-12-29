// The city from given places, for pictures.  VIEW = { eye: [x, up, z], look: [x, up, z], fov, hour or sun: [azimuth, height], wet, ... }
import * as THREE from "three/webgpu";
import { RAYS } from "./shade.ts";
import { Town } from "./town.ts";
import { world } from "./material.ts";
import { walkPicture } from "./walk-picture.ts";

const V = { eye: [120, 40, -400], look: [120, 36, -350], fov: 60, hour: 14, sun: undefined as undefined | [number, number], wet: 0, exposure: 1, pixels: 1, hybrid: {}, base: "/city", ...(globalThis as any).VIEW };
if(V.walkLighting)V.picture={...walkPicture,...V.picture};
if(V.displayPower)world.display.value.fromArray(V.displayPower);
if(V.luster!==undefined)world.luster.value=V.luster;
if(V.showcasePower)world.showcase.value.fromArray(V.showcasePower);
if(V.diningPower)world.dining.value.fromArray(V.diningPower);
if(V.thresholdPower)world.threshold.value.fromArray(V.thresholdPower);
const town = await Town.load(V), { camera, clock, renderer } = town; (globalThis as any).TOWN = town;
if (V.sun) clock.fixed = (new THREE.Vector3(Math.cos(V.sun[0]) * Math.cos(V.sun[1]), Math.sin(V.sun[1]), Math.sin(V.sun[0]) * Math.cos(V.sun[1])));
camera.position.set(...(V.eye as [number, number, number])); camera.lookAt(...(V.look as [number, number, number])); town.scene.updateMatrixWorld(); camera.updateMatrixWorld();
if (V.pace) clock.pace = V.pace;
if (V.show === "rays") camera.layers.set(RAYS), clock.sun.layers.enable(RAYS);
const about = () => console.log(`sun ${clock.sun.intensity.toFixed(2)} up ${clock.to.y.toFixed(2)} night ${clock.night.toFixed(2)} sky ${clock.ambient.toFixed(3)} level ${clock.level.toFixed(3)}`);
// A line-up before the camera, to look at: "people" in all that they do, or "cars" of all kinds.
if (V.parade && town.movers) {
  const { crowd, traffic, net } = town.movers, a = Math.atan2(V.look[2] - V.eye[2], V.look[0] - V.eye[0]), c = Math.cos(a), s = Math.sin(a), at = (d: number, e: number) => [V.eye[0] + c * d - s * e, V.eye[2] + s * d + c * e]; crowd.update = () => {}; traffic.update = () => {}; crowd.people.forEach(p => p.live = false); traffic.cars.forEach(q => q.live = false);
  if (V.parade === "people") for (let w = 0; w < 7; w++) for (let k = 0; k < 5; k++) { const p = crowd.people[w * 5 + k], [x, z] = at((V.far ?? 4.5) + k * 1.5, (w - 3) * 0.95 + (k % 2) * 0.4); Object.assign(p, { who: w % town.movers.crowd.kinds, x, z, y: net.height(x, z) + (net.kind(x, z) === 1 ? 0.15 : 0), heading: a + Math.PI + (V.turn ?? 0.5), live: true, size: 1, step: 0.1 + w * 0.13, still: k === 0 || k === 1 || k === 4, phone: k === 0, cover: k > 2 ? 1 : 0, hardy: w + k * 9, tint: [-1, 0xb7a88f, 0x7d8896, 0x7a3f38, 0x24324a][(w + k) % 5], canopy: [0xdfe7ea, 0x15171c, 0x7c1f28][w % 3] }); }
  else traffic.cars.slice(0, 10).forEach((q, i) => { const [fx, fz] = at((V.far ?? 7) + (i >> 1) * 7, i % 2 ? 2.4 : -2.4), h = a + Math.PI + (V.turn ?? 0.6); Object.assign(q, { kind: i, tint: V.tint ?? [0xa30b14, 0xeceff2, 0x0d1016, 0x15202e, 0xe9e9e6, 0x2b2d31, 0x8fb0bd, 0xf0f0ec, 0xf2f2ee, 0x2f8f5b][i], live: true, born: i + 1, fx, fz, bx: fx - Math.cos(h) * 2.6, bz: fz - Math.sin(h) * 2.6, fy: NaN, by: NaN, bend: V.bend ?? 0.08, a: V.brake ? -2 : 1, v: 5, turns: V.signal ?? 0 }); });
}
/** One picture after the other: { file, eye: [x, metres over the ground, z], look: the same, fov, hour or sun }. Each is taken when all
 *  that belongs there has come and the light has settled for `rest` frames, or after `most`. */
type Shot = { /** Actual surface elevation in metres, including paving. */ footing?:number; /** Multiplier on the camera meter. 0.5 is one stop darker. */ exposure?: number; /** The camera's own idea of white: how much too warm, how much too green. */ own?: [number, number]; file: string; eye: number[]; look: number[]; fov?: number; hour?: number; sun?: [number, number]; wet?: number; cover?: number; mist?: number; /** Cars that stand there and no others: metres ahead, metres to the right, degrees that they are turned away from the view, kind, colour. */ cars?: [number, number, number, number, number][] };
const drive = town.movers?.traffic.update;
const shots: Shot[] = V.shots ?? [], rest: number = V.rest ?? 48, most: number = V.most ?? 300; let firstDetail = 0, rayMisses = 0, turn = 0, since = 0, calm = 0, wait = rest, light = "", ago = 0, began = performance.now();
const place = (s: Shot) => { town.exposure = s.exposure ?? V.exposure; go([s.eye[0], s.eye[1], s.eye[2], s.look[0], s.look[1], s.look[2], s.fov ?? 55, s.hour ?? V.hour],s.footing); clock.fixed = s.sun && new THREE.Vector3(Math.cos(s.sun[0]) * Math.cos(s.sun[1]), Math.sin(s.sun[1]), Math.sin(s.sun[0]) * Math.cos(s.sun[1])); if (s.wet !== undefined) clock.wet = s.wet; { const [w, g] = s.own ?? [0, 0]; town.picture.own.value.set(1 + w, 1 + g, 1 - w); } if (s.cover !== undefined) { clock.turn({ name: "", cover: s.cover, rain: 0, mist: s.mist ?? clock.mist }); clock.cover = s.cover; clock.mist = clock.goal.mist; clock.sky.jump(); } if (town.movers) park(s); /* The probes of the whole neighbourhood learn of a sun that has jumped a few at a time. */ const now = `${s.sun ?? s.hour ?? V.hour} ${s.cover} ${s.mist}`; wait = light && now !== light ? rest * 4 : rest; light = now; since = calm = 0; began = performance.now(); };
function park({ eye: [x, , z], look: [a, , b], cars }: Shot) {
  if (V.parade) return;
  const { traffic, crowd, net } = town.movers!;
  if (!cars) {
    traffic.update = drive!;
    // Warm the two simulations against the same lights, just as in play.
    // Advancing only cars teleports pedestrians across a change of phase.
    const eye = camera.position;
    crowd.eye[0] = x; crowd.eye[1] = z; crowd.eye[2] = eye.y;
    const at = (i: number): [number, number] => [crowd.people[i].x, crowd.people[i].z];
    const seconds = (Array.isArray(V.run) ? V.run[turn] : V.run) ?? 60;
    const cue = V.walkAt?.[turn];
    // The camera can be in the middle of the road for a survey view.
    // Let traffic run before the camera arrives, then wait for the signal.
    if (cue != null) crowd.eye[2] = 1e6;
    const advance = () => {
      drive!.call(traffic, x, z, 0.1, crowd.near, at, cue == null ? eye.y : 1e6);
      crowd.update(x, z, 0.1, traffic);
      net.time += 0.1;
    };
    for (let k = 0; k < seconds * 10; k++) advance();
    if (cue != null) {
      const j = net.junctions[net.junctionAt(x, z)], clock = j?.crossing;
      if (!clock || !(cue >= 0 && cue < clock.cycle - clock.enter)) throw new Error("Invalid walk cue");
      const goal = clock.enter + cue;
      for (let k = 0; k <= clock.cycle * 20; k++) {
        const phase = (net.time + j.shift) % clock.cycle;
        if (phase >= goal && phase < goal + 0.101) break;
        if (k === clock.cycle * 20) throw new Error("Never reached walk phase");
        advance();
      }
    }
    if (V.freeze === true) traffic.update = () => {};
    return;
  }
  traffic.update = () => {}; const h = Math.atan2(b - z, a - x), c = Math.cos(h), s = Math.sin(h);
  traffic.cars.forEach((q, i) => { q.live = i < cars.length; if (!q.live) return; const [d, r, turn, kind, tint] = cars[i], w = h + turn * Math.PI / 180, X = x + c * d - s * r, Z = z + s * d + c * r; Object.assign(q, { kind, tint, born: turnOf(), fx: X + Math.cos(w) * 1.4, fz: Z + Math.sin(w) * 1.4, bx: X - Math.cos(w) * 1.4, bz: Z - Math.sin(w) * 1.4, fy: NaN, by: NaN, bend: 0, a: 0, v: 5, turns: 0, gone: 1.7 * i }); });
}
let births = 1e6; const turnOf = () => ++births;
type Clip = { /** One surface elevation per captured frame. */ footing?:number[]; /** Independent look targets on a moving walk, one per frame. */ looks?:number[][]; linear?: boolean; fps: number; frames: number; prefix: string; eye: number[]; look: number[] };
const clip: Clip | undefined = V.clip;
if (clip?.looks && (clip.looks.length !== clip.frames ||
    clip.looks.some(p => p.length !== 3 || !p.every(Number.isFinite)))) throw new Error("The walk needs one valid target for every frame");
let priming = 0;
function prime(path: Clip) {
  // An opening shot can turn a whole block into four streamed cells.
  // Visit the far end first so the capture includes the whole move,
  // without advancing anyone on the road as the disk catches up.
  if (town.movers) town.movers.paused = true;
  if (priming === 0) {
    const s = shots[0];
    go([...path.eye, ...(path.looks?.[path.frames-1] ?? path.look), s.fov ?? 55, s.hour ?? 14],path.footing?.[path.frames-1]);
  }
  town.frame(1 / 60, 20);
  priming++;
  if ((priming >= 35 && town.settled && !(town.city.streetsClient && town.city.stats.settling)) || priming >= most) {
    console.log("clip primed", priming, town.city.stats.home, town.city.stats.missing);
    priming = -1;
  }
}
let clipRaster=0;
const clipPaths = new Map<string, number>();
const film = { frames: 0, missing: 0, untraced: 0, blocked: 0, errors: 0, waiting: 0, offSite: 0,
  uncached: 0, settling: 0, unlit: 0 };
function record(path: Clip) {
  // Each file comes from a separate, fixed-time game frame. Camera movement
  // never re-seeds or clears the crowd and never jumps the signal clock.
  const sys = (globalThis as any).__native.sys, from = shots[0];
  const u = film.frames / (path.frames - 1), t = path.linear ? u : u * 0.25 + 0.75 * u * u * (3 - 2 * u);
  const blend = (a: number[], b: number[]) => a.map((v, i) => v + t * (b[i] - v));
  go([...blend(from.eye, path.eye), ...(path.looks?.[film.frames] ?? blend(from.look, path.look)), from.fov ?? 55, from.hour ?? 14],path.footing?.[film.frames]);
  town.frame(1 / path.fps, 20);
  const s = town.city.stats;
  if (V.lightingAudit) {
    const h=renderer.hybridStats;
    if (!h?.active) clipRaster++;
    const mode = h?.active ? [h.renderWidth,h.renderHeight,h.upscaler,h.reflectionMode,h.diffuseBounces].join("/") : "raster";
    clipPaths.set(mode, (clipPaths.get(mode) ?? 0)+1);
  }
  if (s.missing || s.untraced || s.blocked || !s.home)
    console.log("clip load", film.frames, s.missing, s.untraced, s.blocked, s.home);
  film.missing += +!!s.missing;
  film.untraced += +!!s.untraced;
  film.blocked += +!!s.blocked;
  film.waiting += +!!s.waiting;
  film.uncached += +!!s.uncached;
  film.settling += +!!s.settling;
  film.unlit += +!!s.unlit;
  film.offSite += +!s.home;
  film.errors = Math.max(film.errors, town.city.streetsClient?.errors ?? 0);
  sys.shot(path.prefix + String(film.frames).padStart(4, "0") + ".png");
  if (++film.frames === path.frames) {
    console.log("clip state", JSON.stringify({ fps: path.fps, ...film, ...(V.lightingAudit?{rasterFrames:clipRaster, renderPaths:Object.fromEntries(clipPaths)}:{}) }));
    sys.exit(film.errors || film.missing || film.untraced || film.blocked || film.offSite ||
      film.waiting || film.uncached || film.settling || film.unlit ? 1 : 0);
  }
}
function album() {
  const sys = (globalThis as any).__native.sys;
  if (clip && priming >= 0) return prime(clip);
  if (turn >= shots.length) {
    if (clip) record(clip);
    return;
  }
  if (since === 0) {
    place(shots[turn]);
    // For fixed-pose comparisons the disk warm-up must not advance traffic.
    if ((clip || V.lockActors) && town.movers) town.movers.paused = true;
  }
  const t = performance.now(); if (V.trace && since > 0) console.log(`  ${since} +${(t - ago).toFixed(0)} ms waiting ${town.report.waiting} missing ${town.report.missing} behind ${town.report.behind} unlit ${town.city.stats.unlit}`); ago = t;
  // Nobody walks or drives right before the lens.
  if (town.movers && !V.parade) { const { x, z } = camera.position; for (const p of town.movers.crowd.people) if (p.live && Math.hypot(p.x - x, p.z - z) < (V.clear ?? 6)) p.live = false; if (!shots[turn].cars) for (const c of town.movers.traffic.cars) if (c.live && Math.hypot(c.fx - x, c.fz - z) < (V.carClear ?? 7)) c.live = false; }
  if (V.freeze > 0 && V.freeze !== true && calm >= wait - V.freeze) town.movers!.traffic.update = () => {};
  // Screen programmes should start at the same time on slow and fast disks.
  if (clip || V.lockActors || V.programTime !== undefined) world.time.value = V.programTime ?? 0;
  /* What moves is taken as at sixty frames a second. */ town.frame(calm < wait - 20 ? 1 / 30 : 1 / 60, 20); since++;
  const feed = town.city.streetsClient;
  if (feed) {
    const s = town.city.stats;
    if (s.home && !firstDetail) firstDetail = since;
    if (s.untraced) rayMisses++;
    if (V.before && since === V.before && !s.home) sys.shot(shots[turn].file.replace(/\.png$/, "-before.png"));
    if (V.audit && since % 100 === 0) console.log("street frame", since, s.home, s.near, s.untraced, s.blocked, feed.pending, feed.errors);
  }
  const complete = !feed || (!(V.allStreets && feed.pending) && !(V.audit && town.city.stats.settling));
  calm = town.settled && complete && (town.report.pressure < 1.03 || since > 220) ? calm + 1 : 0;
  if (calm < wait && since < most) return;
  if (feed) {
    console.log("street state", JSON.stringify({ firstDetail, rayMisses, pending: feed.pending, errors: feed.errors, ...town.city.stats, settled: calm >= wait }));
    firstDetail = rayMisses = 0;
  }
  if (V.lightingAudit) {
    const stats = renderer.hybridStats;
    if (stats) {
      const { active, rasterReason, pipelineSource, screenProbes, bounce, diffuseBounces, tracedSky,
        raySampling, radianceCache, reflectionMode, lights, triangles, renderWidth, renderHeight, upscaler } = stats;
      console.log("lighting state", JSON.stringify({active,rasterReason,pipelineSource,screenProbes,bounce,diffuseBounces,tracedSky,
        raySampling,radianceCache,reflectionMode,lights,triangles,renderWidth,renderHeight,upscaler,
        sun:clock.sun.intensity,ambient:clock.ambient,level:clock.level,night:clock.night}));
    }
  }
  if (V.audit && town.movers) {
    const { crowd, net, traffic } = town.movers;
    const signal = net.junctionAt(camera.position.x, camera.position.z);
    console.log("actors", net.time.toFixed(2), signal < 0 ? -1 : net.walks(signal, 0), crowd.people.filter(p => p.live).length, crowd.people.filter(p => p.live && p.trip?.started).length, traffic.cars.filter(c => c.live).length);
  }
  const r = town.report; sys.shot(shots[turn].file); console.log(`shot ${shots[turn].file.split("/").at(-1)} ${since} frames, ${((performance.now() - began) / 1000).toFixed(1)} s, near ${r.near} far ${r.far} missing ${r.missing} waiting ${r.waiting} behind ${r.behind} pressure ${r.pressure.toFixed(2)}`); since = 0;
  if (++turn === shots.length) {
    if (clip && town.movers) town.movers.paused = false;
    if (!clip) sys.exit(0);
  }
}
let f = 0, t0 = performance.now();
/** Who has the memory: by kind of mesh how many there are, what they would like without anything short, what they are given, and what they have, in MB. */
function census() {
  const kinds = new Map<string, number[]>(), store = town.store as any, cost = (q: { vertices: number; clusters: number }) => [q.vertices * 26 / 2 ** 20, q.clusters * 1536 / 2 ** 20];
  for (const s of store.states.values()) {
    const { steps, name } = s.geometry.record, kind = /^(near|far|leaves|block|quarter|district)$/.test(name) ? name : name.split(".").slice(0, /^(leaf|body|wheel)/.test(name) ? 1 : 2).join("."), k = kinds.get(kind) ?? [0, 0, 0, 0, 0, 0, 0]; kinds.set(kind, k); k[0]++;
    let ideal = 1; while (ideal < steps.length && store.seen(s, steps[ideal - 1].error, 1) > store.pixelError / store.pixels) ideal++;
    [ideal, s.meshes.size ? s.wanted : 1, s.geometry.resident?.steps ?? 0].forEach((n, i) => { if (n) { const [v, c] = cost(steps[n - 1]); k[1 + i * 2] += v; k[2 + i * 2] += c; } });
  }
  const rows = [...kinds].sort((a, b) => b[1][1] + b[1][2] - a[1][1] - a[1][2]), sum = rows.reduce((t, [, k]) => t.map((v, i) => v + k[i]), [0, 0, 0, 0, 0, 0, 0]), line = (n: string, k: number[]) => `${n.padEnd(18)} ${k.map((v, i) => v.toFixed(i ? 1 : 0).padStart(8)).join("")}`;
  console.log(`kind                 count   ideal: vertices, clusters   wanted          has\n${[...rows.slice(0, 34).map(([n, k]) => line(n, k)), line("all", sum)].join("\n")}\npool ${(store.pool.vertices.size * 26 / 2 ** 20).toFixed(0)} + ${(store.pool.clusters.size * 1536 / 2 ** 20).toFixed(0)} MB, pressure ${store.pressure.toFixed(2)}, pixels ${store.pixels.toFixed(0)}, error ${store.pixelError}`);
  const shells = new Map<string, number[]>(), count = (kind: string, m?: THREE.Object3D) => m?.traverse(o => { const g = (o as THREE.Mesh).geometry; if (g?.index) { const k = shells.get(kind) ?? [0, 0, 0, 0]; shells.set(kind, k); k[0]++; k[1] += g.index.count / 3 / 1e6; k[2] += g.attributes.position.count / 1e6; if (m.visible) k[3] += g.index.count / 3 / 1e6; } }), city = town.city as any;
  const walk = (s: any) => { count(["", "block", "quarter", "district"][s.level], s.rays); s.children.forEach(walk); for (const c of s.cells) { count("cell, near", c.rays); count("cell, far", c.shade); } }; city.districts.forEach(walk); if (town.movers) town.movers.group.traverse((o: any) => { const p = o.geometry?.index; if (p && o.userData.threeRTTraced !== false) count("moving", o); });
  console.log(`rays: shells, M triangles, M vertices, M triangles in use\n${[...shells].map(([n, k]) => `${n.padEnd(14)} ${k.map((v, i) => v.toFixed(i ? 2 : 0).padStart(8)).join("")}`).join("\n")}\n${JSON.stringify(Object.fromEntries(Object.entries((town.renderer as any).hybridStats ?? {}).filter(([k]) => /triangles|instances|Bytes/.test(k))))}`);
}
/** One place after the other, `stay` frames each: [x, metres over the ground, z, the same of what it looks at, lens, hour]. */
const stops: number[][] = V.stops ?? [], stay: number = V.stay ?? 150, go = ([x, up, z, a, b, c, fov = 60, hour = 14]: number[], footing?:number) => {
  const base=town.net.height(x,z);
  // The traffic height field follows the road. A survey made from the
  // sidewalk uses the top of the paving and preserves the lens angle.
  const ground=footing??base;
  camera.position.set(x, ground + up, z);
  camera.lookAt(a, town.net.height(a,c) + b + (ground-base), c);
  camera.fov=fov; clock.hour=hour;
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
};
renderer.setAnimationLoop(shots.length ? album : () => {
  if (stops.length && f % stay === 0 && f / stay < stops.length) { go(stops[f / stay]); console.log(`stop ${f / stay} at frame ${f}`); }
  town.frame(1 / 30, 20); if (V.census && f === V.census) census();
  if (f === 2) about(); if (++f % 60 === 0 || f < 4) { const r = town.report; console.log(`f${f} ${((performance.now() - t0) / (f < 4 ? 1 : f === 60 ? 57 : 60)).toFixed(1)} ms near ${r.near} far ${r.far} rays ${r.rays} parts ${r.parts} waiting ${r.waiting} missing ${r.missing} tris ${(r.triangles / 1e6).toFixed(2)}M behind ${r.behind} pressure ${r.pressure.toFixed(2)} mem ${(r.memory * 100).toFixed(0)}% ${r.why ?? ""}`); t0 = performance.now(); }
});
