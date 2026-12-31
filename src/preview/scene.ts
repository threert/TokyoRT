import * as THREE from "three/webgpu";
import { mix, output, positionWorld, vec4 } from "three/tsl";
import { confine, preparePreview, type Preparation, type PreviewPolicy, type Reach, type Reporter } from "@threert/three/preview";
import { preparePreviewSurface } from "@threert/three/preview/render";
import { VirtualStore } from "@threert/three/virtual";
import { Clock, WEATHER } from "../clock.ts";
import { Lamps } from "../lamps.ts";
import { airTo, can, tracedMaterial, world } from "../material.ts";
import { Movers } from "../movers.ts";
import { Pace } from "../pace.ts";
import { Picture } from "../picture.ts";
import { rain } from "../rain.ts";
import { limits, SkyLight } from "../raster.ts";
import { Cascades, RAYS } from "../shade.ts";
import { district } from "./district.ts";
import { fleet, texture } from "./assets.ts";
import { streetVisible } from "./quality.ts";
import { fieldOfView, TRAFFIC } from "./data.ts";
import type { Scene, Command, Size, Movement, Telemetry, MapInfo } from "./data.ts";

export type Visit = {
  scene: Scene; base: string; maps: MapInfo[]; size: Size; policy: PreviewPolicy;
};
export type Input = { type: "face"; yaw: number; pitch: number } | { type: "resize"; size: Size } | { type: "move"; move: Movement } | { type: "command"; what: Command };
export type Feedback = { type: "edge"; reach: Reach } | { type: "stats"; data: Telemetry };
/** Used by the publisher to photograph a prepared view, with the same scene, renderer and traffic. */
export type Still = { yaw: number; pitch: number; fov: number; panorama?: boolean };
const rad = Math.PI / 180;
const idle = () => ({ forward: 0, right: 0, dx: 0, dy: 0, run: false });

export async function visit(
  canvas: HTMLCanvasElement | OffscreenCanvas, v: Visit, report: Reporter, notify: (out: Feedback) => void,
  fail: (e: unknown) => void, signal: AbortSignal, still?: Still
) {
  const { scene: stop, maps, base, policy } = v;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.08, 3200);
  let renderer: THREE.WebGPURenderer, device: GPUDevice, store: VirtualStore;
  let height = 1, failure: Error | undefined;
  let original: unknown, disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (store) {
      // WebGPU's renderer disposes its current pipeline. Give it the
      // original one back so each resource has exactly one owner.
      (renderer as any).drawingPipeline = original;
      store.dispose();
    }
    if (renderer) void Promise.resolve(renderer.dispose()).catch(e => console.warn("Closing preview", e));
  };
  const resize = ({ width, height: h, ratio }: Size) => {
    if (width < 2 || h < 2) return;
    const scale = Math.min(ratio, Math.sqrt(2100000 / (width * h)));
    renderer.setPixelRatio(scale);
    renderer.setSize(width, h, false);
    camera.aspect = width / h;
    camera.fov = fieldOfView(camera.aspect);
    camera.updateProjectionMatrix();
    height = h * scale;
  };
  const lost = (message: string) => {
    if (failure || signal.aborted) return;
    failure = new Error(message);
    fail(failure);
  };
  const check = async () => {
    const requiredLimits = await limits();
    if (!requiredLimits || !navigator.gpu) throw new Error("WebGPU unavailable");
    if (stop.bufferMiB * 2 ** 20 * 0.74 > Math.min(requiredLimits.maxBufferSize, requiredLimits.maxStorageBufferBindingSize) ||
        maps.some(m => m.layers > requiredLimits.maxTextureArrayLayers)) throw new RangeError("Insufficient WebGPU limits");
    renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: "high-performance", requiredLimits } as any);
    resize(v.size);
    renderer.toneMapping = THREE.NoToneMapping;
    await renderer.init();
    device = (renderer.backend as any).device;
    if (!device) throw new Error("WebGPU unavailable");
    signal.throwIfAborted();
    device.addEventListener("uncapturederror", e => lost(e.error.message));
    void device.lost.then(info => { if (info.reason !== "destroyed") lost(info.message || "Device lost"); });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    can.bc7 = can.rays = can.small = false;
    can.compactVaryings = device.limits.maxInterStageShaderVariables < 16;
    store = new VirtualStore(renderer, { delivery: "resident", memoryMiB: stop.bufferMiB, pixelError: 1, uploadMiB: 12, inFlightMiB: 22, budgetMs: 6 });
    original = (renderer as any).drawingPipeline;
    (renderer as any).drawingPipeline = store.pipeline;
  };

  const prepare = async (files: Uint8Array[], work: Preparation) => {
    work.next();
    const textures: THREE.DataArrayTexture[] = [];
    for (const [i, map] of maps.entries()) {
      textures.push(await texture(files[i], map, work));
      files[i] = new Uint8Array();
      work.report(i + 1, maps.length, "atlases");
    }
    const [a, b, signs] = textures, layers = { a, b };
    work.next();
    const street = await district(stop, files[maps.length + 1], store, layers, signs, work);
    const { net, objects, walls, shadows, backdrop } = street;
    const vehicles = fleet(files[maps.length]);
    files.length = 0;
    const movers = await Movers.load(store, vehicles, net, layers, signs, tracedMaterial(), TRAFFIC);
    movers.traffic.walking = true;
    const [west, north, east, south] = stop.cells;
    // Traffic crosses the walking boundary. It leaves the scene near the
    // outside edge of the adjoining roads, never beside the visitor.
    movers.onRoad = (x, z) => x > (west - 1) * 64 + 6 && x < (east + 2) * 64 - 6
      && z > (north - 1) * 64 + 6 && z < (south + 2) * 64 - 6;
    const clock = new Clock(scene, stop.view[4]), sky = new SkyLight(), lamps = new Lamps(20, 6), drops = rain(net);
    const cascades = new Cascades(clock.sun);
    (clock.sun.shadow as any).shadowNode = cascades;
    clock.sun.shadow.camera.layers.enable(RAYS);
    lamps.group.traverse(l => { l.castShadow = false; });
    scene.add(street.group, movers.group, clock.sun, lamps.group, drops);
    scene.traverse(o => { if (o === scene || (o as THREE.Group).isGroup) o.matrixAutoUpdate = false; });
    const air = airTo(positionWorld) as any;
    (scene as any).fogNode = vec4(mix(output.rgb, air.rgb, air.a), output.a);
    // One daylight curve across the entire cube. Local lift also depends on each
    // face's meter. Without it the live black point clips shaded cars and trees.
    // Leave the live camera and the flat cover on their normal adaptive meter.
    const picture = new Picture(renderer, scene, camera, still?.panorama ? {
      adapt: 0, local: 0, lift: 0, balance: 0, grain: 0, blots: 0,
      key: 0.57, black: 0, white: 4, contrast: 1.34, saturation: 1.24, crisp: 1.8, glow: 0.015
    } : undefined);
    // Adapt only the shading resolution. All clusters and wheels remain resident.
    const pace = new Pace([1, 0.88, 0.78, 0.68].map(share => ({ share, pixels: 1 })), 0, s => { picture.share = s.share; });
    let move = idle(), edge: Reach["state"] | undefined, heading = 0, tilt = 0, weather = 0, hour = stop.view[4];
    const at = camera.position;
    const floor = (x: number, z: number) => net.height(x, z) + (net.kind(x, z) === 1 ? 0.15 : 0) + 1.64;
    const reset = (returning = false) => {
      const [startX, startZ, yaw, pitch] = stop.view;
      const { x, z } = returning ? walls.returnTo(startX, startZ, movers.traffic) : { x: startX, z: startZ };
      at.set(x, floor(x, z), z);
      heading = (yaw - 90) * rad;
      tilt = pitch * rad;
      move = idle();
    };
    reset();
    const step = (dt: number) => {
      heading += move.dx;
      tilt = THREE.MathUtils.clamp(tilt - move.dy, -1.38, 1.52);
      move.dx = move.dy = 0;
      const c = Math.cos(heading), s = Math.sin(heading);
      const speed = (move.run ? 5.2 : 2.1) * dt / Math.max(1, Math.hypot(move.forward, move.right));
      if (move.forward || move.right) walls.move(at,
        (c * move.forward - s * move.right) * speed, (s * move.forward + c * move.right) * speed, movers.traffic);
      const reach = confine(stop.walk, at.x, at.z, 6);
      at.x = reach.x;
      at.z = reach.z;
      if (reach.state !== edge) { edge = reach.state; notify({ type: "edge", reach }); }
      at.y += (floor(at.x, at.z) - at.y) * (1 - Math.exp(-dt * 15));
      if (still) {
        const angle = (still.yaw - 90) * rad, pitch = still.pitch * rad;
        camera.fov = still.fov;
        camera.updateProjectionMatrix();
        camera.up.set(-Math.cos(angle) * Math.sin(pitch), Math.cos(pitch), -Math.sin(angle) * Math.sin(pitch));
        camera.lookAt(at.x + Math.cos(angle) * Math.cos(pitch), at.y + Math.sin(pitch), at.z + Math.sin(angle) * Math.cos(pitch));
      } else camera.lookAt(at.x + c * Math.cos(tilt), at.y + Math.sin(tilt), at.z + s * Math.cos(tilt));
      camera.updateMatrixWorld();
    };

    work.next();
    step(0);
    while (!store.preparation.complete) {
      store.update(camera, height, 0);
      const { installed, total } = store.preparation;
      work.report(installed, total, "bytes");
      await work.yield(0);
    }
    if (store.stats.behind || store.stats.triangles !== stop.triangles) throw new Error("Incomplete street installation");
    vehicles.leave();
    street.show();
    world.unlit.value = 0;
    const draw = (dt: number) => {
      step(dt);
      const delta = (hour - clock.hour + 36) % 24 - 12;
      clock.hour += Math.sign(delta) * Math.min(Math.abs(delta), 2.7 * dt);
      sky.update(clock, scene, at.y - net.height(at.x, at.z));
      clock.update(renderer, dt);
      drops.visible = clock.rain > 0.01;
      movers.update(camera, dt, objects, clock.rain);
      lamps.update(camera, dt, objects, movers.traffic, (x, z) => net.height(x, z));
      world.eye.value = Math.max(0.5, at.y - net.height(at.x, at.z));
      world.grain.value = (world.grain.value + 1) % 64;
      store.update(camera, height * pace.step.share, dt);
      cascades.follow(camera, clock.to, shadows.changes);
      backdrop.update(clock.level, clock.night);
      picture.render(dt, clock.level, 1 - 0.18 * clock.night, clock.night, clock.light);
    };
    let paused = false, since = 0, frames = 0;
    const input = (input: Input) => {
      if (input.type === "face") {
        heading = (input.yaw - 90) * rad;
        tilt = input.pitch * rad;
      }
      if (input.type === "resize") resize(input.size);
      if (input.type === "move") {
        const m = input.move;
        move = { ...m, dx: move.dx + m.dx, dy: move.dy + m.dy };
      }
      if (input.type !== "command") return;
      switch (input.what) {
        case "reset": reset(true); break;
        case "pause": paused = true; move = idle(); break;
        case "resume": paused = false; break;
        case "weather": weather = (weather + 1) % WEATHER.length; clock.turn(WEATHER[weather]); break;
        case "time": {
          const times = [6.3, 12, 16.7, 19.8];
          hour = times.find(h => h > hour + 0.1) ?? times[0];
          break;
        }
      }
    };
    const animate = (elapsed: number) => {
      if (paused || failure) return;
      draw(Math.min(0.09, elapsed / 1000));
      pace.frame(elapsed);
      since += elapsed;
      frames++;
      if (since > 500) {
        notify({ type: "stats", data: {
          x: at.x, z: at.z, yaw: heading / rad + 90, hour: clock.hour, weather, fps: frames * 1000 / since,
          activeCars: movers.visibleCars,
          triangles: (store.pipeline as any).info.triangles as number, behind: store.stats.behind, pressure: store.stats.pressure, share: pace.step.share
        } });
        since = frames = 0;
      }
    };
    work.next();
    await work.yield(0);
    await (renderer.drawingPipeline as any).prepareAsync(scene, camera);
    await preparePreviewSurface(renderer, () => draw(1 / 30), (done, total) => work.report(done, total, "pipelines"), {
      signal,
      // The publisher also photographs the sky and ground for the panorama.
      check: still ? undefined : {
        draw() {
          backdrop.group.visible = false;
          picture.reset();
          try { draw(0); }
          finally { backdrop.group.visible = true; picture.reset(); }
        },
        accept: streetVisible
      }
    });
    return { animate, input, draw, dispose };
  };
  const show = async (city: Awaited<ReturnType<typeof prepare>>, progress: Preparation) => {
    const frames = 5;
    const automatic = renderer.frameAutoUpdate;
    renderer.frameAutoUpdate = false;
    try {
      for (let i = 0; i < frames; i++) {
        await progress.yield(0);
        renderer.updateFrame(1 / 30);
        city.draw(1 / 30);
        await device.queue.onSubmittedWorkDone();
        if (failure) throw failure;
        progress.report(i + 1, frames, "frames");
      }
    } finally { renderer.frameAutoUpdate = automatic; }
  };
  try {
    return await preparePreview(base, stop, policy, {
      check, stages: [{ name: "textures", weight: 5 }, { name: "build", weight: 9 }, { name: "upload", weight: 7 }, { name: "compile", weight: 22 }],
      prepare, present: show
    }, report, signal);
  } catch (e) {
    dispose();
    throw e;
  }
}
