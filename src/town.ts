// Everything that is in the picture, put together: the city's stream, what moves in it, the light, and the eye's
// adaptation. The scenes (main.ts, still.ts) only move the camera.
import { mobileAtlas } from "./atlas.ts";
import { hypot } from "./hypot.ts";
import * as THREE from "three/webgpu";
import { mix, output, positionWorld, vec4 } from "three/tsl";
import { HybridRenderer } from "@threert/three/hybrid";
import { VirtualStore } from "@threert/three/virtual";
import { Clock } from "./clock.ts";
import { limits, SkyLight } from "./raster.ts";
import { compileAside } from "./compile.ts";
import { Flow } from "./flow.ts";
import { horizon } from "./horizon.ts";
import { Lamps } from "./lamps.ts";
import { airTo, can, cityMaterial, glassMaterial, loadGround, loadSurfaces, sharpen, tracedMaterial, world } from "./material.ts";
import { Movers } from "./movers.ts";
import { Net } from "./net.ts";
import { prefetchParking } from "./parking.ts";
import type { Step } from "./pace.ts";
import { shelf } from "./packed.ts";
import { Picture, type PictureOptions } from "./picture.ts";
import { rain } from "./rain.ts";
import { screens } from "./screens.ts";
import { HOME } from "./site.ts";
import { startCache, type BlockCache } from "./start-cache.ts";
import { cityBudget, streetWindow } from "./street-budget.ts";
import { Cascades, RAYS, type Shells } from "./shade.ts";
import { CityStream, RAY_TRIANGLES } from "./stream.ts";

export type TownOptions = {
  base?: string; /** It begins where most begin: what is needed there comes first and in one piece. */ start?: boolean; hour?: number; /** 0 dry, 1 after rain. */ wet?: number; /** Clouds, rain and haze, see `Weather`. */ cover?: number; rain?: number; mist?: number; fov?: number; exposure?: number;
  /** Metres inside which a cell is drawn from its parts. */ near?: number; /** And a block, a quarter, a district from what lies in it. */ open?: [number, number, number]; /** What an error counts for in those. */ coarse?: number; /** Metres inside which rays, or shadows, meet the walls of a cell as they are. */ rays?: number; /** Whether pictures that began at half their size become as large as they are. */ sharp?: boolean; /** Error of a mesh in the picture as it is drawn, in pixels. */ pixels?: number; memoryMiB?: number; /** How much is asked for ahead of its coming. Over a slow line what is needed now stands behind all of that. */ flightMiB?: number;
  /** Cars and people, or nobody. */ /** Pixels of the picture at most. */ dots?: number; move?: { cars?: number; people?: number; /** Metres round the eye in which people walk. */ reach?: number }; hybrid?: object; picture?: PictureOptions;
};
/** Pixels of the picture for one of the page. */
const ratio = (o: TownOptions) => Math.min(devicePixelRatio, o.dots ? Math.sqrt(o.dots / (innerWidth * innerHeight)) : Infinity);
/** The folder that the city was baked into, by one of its usual names, or where the site has it. */
export async function where(): Promise<string> { for (const b of ["/city", "/core", "/dev"]) if ((await fetch(`${b}/layers.json`).catch(() => undefined))?.ok) return b; return HOME; }
export class Town {
  cache?: BlockCache;
  readonly renderer: HybridRenderer; readonly store: VirtualStore; readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera;
  readonly clock: Clock; readonly lamps = new Lamps(20, 6); city!: CityStream; net!: Net; movers?: Movers; flow?: Flow; private drops!: THREE.Mesh; picture!: Picture; private readonly o: TownOptions; exposure: number; /** Pixels drawn for one on the screen, along an edge: detail is for those. */ private scale: number;
  /** The sun's shadow, where no rays are traced. */ readonly cascades?: Cascades; /** Materials that a browser is still compiling. */ private readonly compiling?: { pending: number };
  private readonly poolMiB: number;
  private readonly limited: boolean;
  private constructor(renderer: HybridRenderer, o: TownOptions, line: boolean) {
    this.renderer = renderer; this.o = o; this.line = line; this.exposure = o.exposure ?? 1; this.scale = renderer.getPixelRatio() * ((o.hybrid as { renderScale?: number } | undefined)?.renderScale ?? 1);
    const most = (renderer.backend as any).device.limits;
    const memory = line ? (globalThis as any).ThreeRT?.memory : undefined;
    const { poolMiB, occlusionCulling, limited } = cityBudget(o.memoryMiB ?? 1536, most, memory?.available?.(), memory?.availableGpu?.());
    this.limited = limited;
    this.poolMiB = poolMiB;
    this.store = new VirtualStore(renderer as any, { occlusionCulling, memoryMiB: this.poolMiB, pixelError: o.pixels ?? 1, inFlightMiB: o.flightMiB, budgetMs: 12, uploadMiB: 64 }); renderer.drawingPipeline = this.store.pipeline as any;
    this.camera = new THREE.PerspectiveCamera(o.fov ?? 60, innerWidth / innerHeight, 0.08, 170000); this.clock = new Clock(this.scene, o.hour ?? 14, { ...(o.cover !== undefined && { cover: o.cover }), ...(o.rain !== undefined && { rain: o.rain }), ...(o.mist !== undefined && { mist: o.mist }), wet: o.wet });
    can.compactVaryings = most.maxInterStageShaderVariables < 16;
    can.bc7 = renderer.hasFeature("texture-compression-bc"); can.small = !(globalThis as any).ThreeRT && this.line; can.rays = !!(renderer.backend as any).device.createRayScene;
    if (!(renderer.backend as any).device.createRayScene) { if (!(globalThis as any).ThreeRT) this.compiling = compileAside((renderer.backend as any).device); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; this.cascades = new Cascades(this.clock.sun); (this.clock.sun.shadow as any).shadowNode = this.cascades; this.lamps.group.traverse(l => { l.castShadow = false; }); }
    this.clock.sun.shadow.camera.layers.enable(RAYS); this.scene.add(this.clock.sun, this.lamps.group);
  }
  /** The city comes over a line, not from a drive. */ private readonly line: boolean;
  private async install(map: THREE.DataArrayTexture) {
    // These three arrays remain immutable for this renderer's lifetime.
    // Finish each upload before reading the next, retaining the dimensions
    // and every level on the GPU. Traced materials may also need CPU data.
    this.renderer.initTexture(map);
    const queue = (this.renderer.backend as any).device.queue as GPUQueue;
    queue.submit([]);
    await queue.onSubmittedWorkDone();
    if (map.image.data) map.image.data = new Uint8Array(0);
    for (const level of map.mipmaps ?? []) if ("data" in level) level.data = new Uint8Array(0);
    (globalThis as any).ThreeRT?.memory?.collect?.();
  }
  static async load(o: TownOptions = {}, progress?: (what: string, cache?: BlockCache) => Promise<void>): Promise<Town> {
    await progress?.("renderer");
    const renderer = new HybridRenderer({ antialias: false, powerPreference: "high-performance", requiredLimits: await limits(), canvas: document.querySelector("canvas") ?? undefined, hybrid: { proxyTolerance: 0.08, reserveTriangles: RAY_TRIANGLES * 1.35, /* and what stands in the scene by itself. Tables that grow stand beside the old ones for a moment, which this city leaves no room for on a card of 8 GB. */ globalIllumination: true, reflections: true, /* Lacquer and glass show the street in every pixel. */ reflectionRayScale: 1, /* The probes are far apart: what lies close together shades itself by short rays. */ ambientOcclusion: true, aoSamples: 4, aoRadius: 1.2, ...o.hybrid } } as any);
    if (!renderer.domElement.parentNode) document.body.appendChild(renderer.domElement); renderer.setPixelRatio(ratio(o)); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.NoToneMapping; await renderer.init();
    // A driver may fail, and all that was on the device is gone. The page is told, and decides what to do.
    if (!(globalThis as any).ThreeRT) void (renderer.backend as any).device.lost.then((i: GPUDeviceLostInfo) => { if (i.reason !== "destroyed") dispatchEvent(new CustomEvent("devicelost", { detail: i.message })); });
    await progress?.("index");
    const base = o.base ?? await where(), t = new Town(renderer, o, !(globalThis as any).ThreeRT || /^https?:/.test(base));
    const mobile = t.line && (globalThis as any).ThreeRT
      ? mobileAtlas(base, can.bc7, renderer.hasFeature("texture-compression-astc")) : undefined;
    const install = t.limited && !can.rays ? t.install.bind(t) : undefined;
    const parking = t.line && o.move ? prefetchParking(base) : undefined;
    t.cache = await startCache(base);
    const files = await shelf(base, t.line, o.start, t.cache);
    await progress?.("materials", t.cache);
    const [[layers, signs], net] = await Promise.all([loadSurfaces(base, t.cache, mobile, install), Net.load(base, fetch, t.cache), loadGround(base)]), piece = cityMaterial(layers, { instanced: true, signs }), traced = tracedMaterial(); t.net = net;
    await progress?.("city");
    // Nothing that things are grouped in ever moves. A parent that asks for its matrix each frame has those of all below it made anew.
    const add = (g?: THREE.Object3D) => { if (g) { t.scene.add(g); g.traverse(g => { if ((g as THREE.Group).isGroup) g.matrixAutoUpdate = false; }); } }, moving = async () => { t.movers = await Movers.load(t.store, files, net, layers, signs, traced, { ...o.move, poolMiB: t.poolMiB }); add(t.movers.group); }, flow = async () => { t.flow = await Flow.load(base); add(t.flow?.group); };
    const remotePlatform = t.line ? (globalThis as any).ThreeRT?.capabilities?.platform : undefined;
    t.city = await CityStream.load(renderer as any, t.store, files, { tile: cityMaterial(layers, { signs }), piece, leaf: cityMaterial(layers, { instanced: true, leaves: true }), canopy: cityMaterial(layers, { leaves: true }), passing: cityMaterial(layers, { signs, passing: true }), wilting: cityMaterial(layers, { leaves: true, passing: true }), glass: glassMaterial(), traced }, { ...streetWindow(t.poolMiB, o, remotePlatform), poolMiB: t.poolMiB, rays: o.rays, coarse: o.coarse, raster: !!t.cascades }); t.scene.add(t.city.group);
    t.city.reserve(parking?.());
    await progress?.("traffic");
    if (o.move) await moving();
    add(t.city.traced);
    await progress?.("lighting");
    t.after = async () => { t.city.shade(); if (o.move) { await t.calm(); await flow(); } if (o.sharp !== false) await sharpen(() => t.calm()); }; t.leave = files.leave; if (!t.line) { await t.after(); t.after = undefined; }
    const boards = await screens(base, signs); if (boards) t.scene.add(boards); const land = await horizon(base); if (land) t.scene.add(land); t.drops = rain(net); t.scene.add(t.drops);
    t.scene.traverse(g => { if (g === t.scene || (g as THREE.Group).isGroup) g.matrixAutoUpdate = false; });
    const air = airTo(positionWorld) as any; (t.scene as any).fogNode = vec4(mix(output.rgb, air.rgb, air.a), output.a);
    t.picture = new Picture(renderer as any, t.scene, t.camera, o.picture); return t;
  }
  private readonly spot = new THREE.Vector3();
  /** Where the viewer looks at the ground from high up; close to it, where they are. */
  private about(): THREE.Vector3 {
    const { camera, spot, net } = this, p = camera.position, up = p.y - net.height(p.x, p.z); camera.getWorldDirection(spot); const flat = hypot(spot.x, spot.z), far = up < 8 || spot.y > -0.05 ? 0 : Math.min(420, up * flat / -spot.y) * Math.min(1, (up - 8) / 12) / Math.max(1e-3, flat);
    return spot.set(p.x + spot.x * far, p.y, p.z + spot.z * far);
  }
  private readonly environment = new SkyLight();
  /** One frame, `dt` seconds after the last. `ms`: how long the stream may work on it. */
  frame(dt: number, ms = 2.5, submit = true) {
    const { camera, clock, city, movers, store } = this, laps = this.laps; let t0 = laps ? performance.now() : 0; const lap = (k: string) => { if (laps) { const n = performance.now(); laps[k] = (laps[k] ?? 0) + n - t0; t0 = n; } };
    /* First how much of the sky is hidden: the clock draws the picture of it. */ if (this.cascades) this.environment.update(clock, this.scene, camera.position.y - this.net.height(camera.position.x, camera.position.z)); clock.update(this.renderer as any, dt); this.drops.visible = clock.rain > 0.01; lap("clock"); movers?.update(camera, dt, city, clock.rain, this.about()); this.flow?.update(camera, (movers?.traffic.reach ?? 0) - 12); lap("movers"); this.lamps.update(camera, dt, city, movers?.traffic, (x, z) => this.net.height(x, z));
    // While the picture waits for the city, all the time there is. On the way, as much as nobody notices.
    world.eye.value = Math.max(0.5, camera.position.y - this.net.height(camera.position.x, camera.position.z));
    store.budgetMs = ms > 10 ? ms : 4; store.uploadMiB = ms > 10 ? 256 : 8;
    /* The street lights that are lights stand in the cells. */ { const u = world.unlit, to = city.detailed(camera.position.x, camera.position.z) ? 0 : 1; u.value += (to - (u.value as number)) * Math.min(1, dt * 1.5 + (this.settledOnce ? 0 : 1)); this.settledOnce = true; }
    const height = innerHeight * this.scale;
    lap("lamps"); city.update(camera.position, dt, ms, camera.projectionMatrix.elements[5] * height / 2);
    world.grain.value = (world.grain.value + 1) % 64; lap("stream"); store.update(camera, height, dt); lap("store"); // By night the city from the air is points of light on black, and a street is a lit room.
    const up = (camera.position.y - this.net.height(camera.position.x, camera.position.z)) / 45, street = 1 / (1 + up * up);
    this.cascades?.follow(camera, clock.to, (city.traced as Shells).changes);
    if (submit) this.picture.render(dt, clock.level, this.exposure * (1 - (0.6 - 0.42 * street) * clock.night), clock.night, clock.light); lap("render");
  }
  /** Set to an object: milliseconds of script by part of the frame are added up in it. */ laps?: Record<string, number>;
  /** Is there something of everything, though it may still get finer? */
  private settledOnce = false;
  get there() { return !this.compiling?.pending && this.city.stats.close === 0 && !this.city.bare; }
  /** Has all that come which the picture does without at first: shadows, the lights and cars far away, large pictures of what is close. To be called once it is `there`. */
  complete() { const f = this.after; this.after = undefined; void f?.().catch(e => console.warn(e)); }
  /** Resolves once nearly nothing of the city is on its way: one large file takes all of a line. Or after most of a minute. */
  private async calm() { if (!this.line) return; for (let k = 0, quiet = 0; k < 90 && quiet < 3; k++) { await new Promise(d => setTimeout(d, 500)); const { loading, queued } = this.store.stats; quiet = loading + queued < 10 ? quiet + 1 : 0; } }
  private after?: () => Promise<void>; /** To be called before a leap. */ leave = () => {};
  /** After a leap: has nearly everything come at least roughly? Until then a city is shards on a plain. */
  get rough() { const { meshes, resident } = this.store.stats; return this.there && (this.city.stats.near > 0 || resident > meshes * 0.94); }
  /** Is all that belongs near the camera there? */
  get settled() { const s = this.city.stats; return s.missing === 0 && s.waiting === 0 && s.unlit === 0 && (this.store.stats.behind < 8 || this.store.stats.worstPixels < this.store.pixelError * this.store.stats.pressure * 1.5); }
  /** How finely it is drawn where a browser draws it, see `Pace`. */
  set quality({ share, pixels }: Step) { this.picture.share = share; this.scale = this.renderer.getPixelRatio() * share; this.store.pixelError = pixels; }
  resize() { /* A window that is put away has no size. */ if (innerWidth < 32 || innerHeight < 32) return; this.renderer.setPixelRatio(ratio(this.o)); this.renderer.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  get report() { const s = this.store.stats, h: any = (this.renderer as any).hybridStats, p: any = this.store.pipeline; return { ...this.city.stats, triangles: p.info.triangles as number, clusters: p.info.clusters as number, behind: s.behind, pressure: s.pressure, memory: s.memory, gpu: h?.gpuMs as number | undefined, why: h?.rasterReason as string | undefined }; }
}
