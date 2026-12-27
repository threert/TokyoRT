// Everything that is in the picture, put together: the city's stream, what moves in it, the light, and the eye's
// adaptation. The scenes (main.ts, still.ts) only move the camera.
import * as THREE from "three/webgpu";
import { mix, output, positionWorld, vec4 } from "three/tsl";
import { HybridRenderer } from "@threert/three/hybrid";
import { VirtualStore } from "@threert/three/virtual";
import { Clock } from "./clock.ts";
import { Flow } from "./flow.ts";
import { horizon } from "./horizon.ts";
import { Lamps } from "./lamps.ts";
import { airTo, cityMaterial, glassMaterial, loadGround, loadLayers, loadSigns, tracedMaterial, world } from "./material.ts";
import { Movers } from "./movers.ts";
import { Net } from "./net.ts";
import { Picture, type PictureOptions } from "./picture.ts";
import { rain } from "./rain.ts";
import { screens } from "./screens.ts";
import { CityStream, RAYS, RAY_TRIANGLES } from "./stream.ts";

export type TownOptions = {
  base?: string; hour?: number; /** 0 dry, 1 after rain. */ wet?: number; /** Clouds, rain and haze, see `Weather`. */ cover?: number; rain?: number; mist?: number; fov?: number; exposure?: number;
  /** Metres inside which a cell is drawn from its parts. */ near?: number; /** Error of a mesh in the picture as it is drawn, in pixels. */ pixels?: number; memoryMiB?: number;
  /** Cars and people, or nobody. */ move?: { cars?: number; people?: number; /** Metres round the eye in which people walk. */ reach?: number }; hybrid?: object; picture?: PictureOptions;
};
/** The folder that the city was baked into, by one of its usual names. */
async function where(): Promise<string> { for (const b of ["/city", "/core", "/dev"]) if ((await fetch(`${b}/layers.json`).catch(() => undefined))?.ok) return b; throw new Error("no baked city beside the program"); }
export class Town {
  readonly renderer: HybridRenderer; readonly store: VirtualStore; readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera;
  readonly clock: Clock; readonly lamps = new Lamps(20, 6); city!: CityStream; net!: Net; movers?: Movers; flow?: Flow; private drops!: THREE.Mesh; picture!: Picture; private readonly o: TownOptions; exposure: number; /** Pixels drawn for one on the screen, along an edge: detail is for those. */ private readonly scale: number;
  private constructor(renderer: HybridRenderer, o: TownOptions) {
    this.renderer = renderer; this.o = o; this.exposure = o.exposure ?? 1; this.scale = renderer.getPixelRatio() * ((o.hybrid as { renderScale?: number } | undefined)?.renderScale ?? 1); this.store = new VirtualStore(renderer as any, { memoryMiB: o.memoryMiB ?? 1536, pixelError: o.pixels ?? 1, budgetMs: 12, uploadMiB: 64 }); renderer.drawingPipeline = this.store.pipeline as any;
    this.camera = new THREE.PerspectiveCamera(o.fov ?? 60, innerWidth / innerHeight, 0.08, 170000); this.clock = new Clock(this.scene, o.hour ?? 14, { ...(o.cover !== undefined && { cover: o.cover }), ...(o.rain !== undefined && { rain: o.rain }), ...(o.mist !== undefined && { mist: o.mist }), wet: o.wet });
    this.clock.sun.shadow.camera.layers.enable(RAYS); this.scene.add(this.clock.sun, this.lamps.group);
  }
  static async load(o: TownOptions = {}, progress: (what: string) => void = () => {}): Promise<Town> {
    const renderer = new HybridRenderer({ antialias: false, canvas: document.querySelector("canvas") ?? undefined, hybrid: { proxyTolerance: 0.08, reserveTriangles: RAY_TRIANGLES, globalIllumination: true, reflections: true, /* Lacquer and glass show the street in every pixel. */ reflectionRayScale: 1, /* The probes are far apart: what lies close together shades itself by short rays. */ ambientOcclusion: true, aoSamples: 4, aoRadius: 1.2, ...o.hybrid } } as any);
    if (!renderer.domElement.parentNode) document.body.appendChild(renderer.domElement); renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.NoToneMapping; progress("renderer"); await renderer.init();
    const t = new Town(renderer, o), base = o.base ?? await where(); progress("materials");
    const [layers, signs, net] = await Promise.all([loadLayers(base), loadSigns(base), Net.load(base), loadGround(base)]), piece = cityMaterial(layers, { instanced: true, signs }), traced = tracedMaterial(); t.net = net; progress("city");
    t.city = await CityStream.load(t.store, base, { tile: cityMaterial(layers, { signs }), piece, leaf: cityMaterial(layers, { instanced: true, leaves: true }), canopy: cityMaterial(layers, { leaves: true }), glass: glassMaterial(), traced }, { near: o.near }); t.scene.add(t.city.group);
    if (o.move) { progress("people"); t.movers = await Movers.load(t.store, base, net, layers, signs, traced, o.move); t.scene.add(t.movers.group); } t.scene.add(t.city.traced);
    if (o.move) { t.flow = await Flow.load(base); if (t.flow) t.scene.add(t.flow.group); }
    const boards = await screens(base, signs); if (boards) t.scene.add(boards); const land = await horizon(base); if (land) t.scene.add(land); t.drops = rain(net); t.scene.add(t.drops);
    // Nothing that things are grouped in ever moves. A parent that asks for its matrix each frame has those of all below it made anew.
    t.scene.traverse(g => { if (g === t.scene || (g as THREE.Group).isGroup) g.matrixAutoUpdate = false; });
    const air = airTo(positionWorld) as any; (t.scene as any).fogNode = vec4(mix(output.rgb, air.rgb, air.a), output.a);
    t.picture = new Picture(renderer as any, t.scene, t.camera, o.picture); return t;
  }
  private readonly spot = new THREE.Vector3();
  /** Where the viewer looks at the ground from high up; close to it, where they are. */
  private about(): THREE.Vector3 {
    const { camera, spot, net } = this, p = camera.position, up = p.y - net.height(p.x, p.z); camera.getWorldDirection(spot); const flat = Math.hypot(spot.x, spot.z), far = up < 8 || spot.y > -0.05 ? 0 : Math.min(420, up * flat / -spot.y) * Math.min(1, (up - 8) / 12) / Math.max(1e-3, flat);
    return spot.set(p.x + spot.x * far, p.y, p.z + spot.z * far);
  }
  /** One frame, `dt` seconds after the last. `ms`: how long the stream may work on it. */
  frame(dt: number, ms = 2.5) {
    const { camera, clock, city, movers, store } = this, laps = this.laps; let t0 = laps ? performance.now() : 0; const lap = (k: string) => { if (laps) { const n = performance.now(); laps[k] = (laps[k] ?? 0) + n - t0; t0 = n; } };
    clock.update(this.renderer as any, dt); this.drops.visible = clock.rain > 0.01; lap("clock"); movers?.update(camera.position, dt, city, clock.rain, this.about()); this.flow?.update(camera, (movers?.traffic.reach ?? 0) - 12); lap("movers"); this.lamps.update(camera, dt, city, movers?.traffic, (x, z) => this.net.height(x, z));
    // While the picture waits for the city, all the time there is. On the way, as much as nobody notices.
    world.eye.value = Math.max(0.5, camera.position.y - this.net.height(camera.position.x, camera.position.z));
    store.budgetMs = ms > 10 ? ms : 4; store.uploadMiB = ms > 10 ? 256 : 8;
    lap("lamps"); city.update(camera.position, ms); lap("stream"); store.update(camera, innerHeight * this.scale, dt); lap("store"); // By night the city from the air is points of light on black, and a street is a lit room.
    const up = (camera.position.y - this.net.height(camera.position.x, camera.position.z)) / 45, street = 1 / (1 + up * up);
    this.picture.render(dt, clock.level, this.exposure * (1 - (0.6 - 0.32 * street) * clock.night), clock.night, clock.light); lap("render");
  }
  /** Set to an object: milliseconds of script by part of the frame are added up in it. */ laps?: Record<string, number>;
  /** Is all that belongs near the camera there? */
  get settled() { const s = this.city.stats; return s.missing === 0 && s.waiting === 0 && s.unlit === 0 && (this.store.stats.behind < 8 || this.store.stats.worstPixels < this.store.pixelError * this.store.stats.pressure * 1.5); }
  resize() { this.renderer.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  get report() { const s = this.store.stats, h: any = (this.renderer as any).hybridStats, p: any = this.store.pipeline; return { ...this.city.stats, triangles: p.info.triangles as number, clusters: p.info.clusters as number, behind: s.behind, pressure: s.pressure, memory: s.memory, gpu: h?.gpuMs as number | undefined, why: h?.rasterReason as string | undefined }; }
}
