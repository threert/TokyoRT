// Native route benchmark. A sample measures the preceding frame including presentation,
// not the time it took JavaScript to submit that frame. Capturing is a separate run.
import { Town } from "./town.ts";
import { DetailFrames, WalkStats } from "./walk-stats.ts";

const V = {
  base: "/city", hour: 14, fov: 60, memoryMiB: 2560, move: {}, pixels: 1.3,
  hybrid: { renderScale: 0.5, upscaler: "auto" },
  speed: 2.2, up: 1.65, tilt: 0.035,
  seconds: 20, warmup: 2, timeout: 240, ...(globalThis as any).VIEW,
};
// The native view timer is enabled by targetFps. Hold the requested scale
// during a fixed-resolution test so the timer cannot change the workload.
const fixed = V.hybrid.targetFps === undefined;
if (fixed && V.timing !== false) V.hybrid = { raySampling: "sobol", ...V.hybrid, targetFps: 30 };
const sys = (globalThis as any).__native.sys, start = performance.now();
const town = await Town.load(V), { city, camera, net, renderer } = town;
if (!city.streetsClient || town.cascades) throw new Error("Requires a native street installation with ray queries");
if (fixed && V.timing !== false) renderer.setViewScale(1);
const route: number[][] = V.route;
if (!Array.isArray(route) || route.length < 2 || route.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)))
  throw new Error("The route needs at least two positions in survey metres");
const distances = [0];
for (let i = 1; i < route.length; i++) distances.push(distances[i-1] + Math.hypot(route[i][0] - route[i-1][0], route[i][1] - route[i-1][1]));
const distance = distances.at(-1)!;
if (!(distance > 0) || !Number.isFinite(distance)) throw new Error("The route needs at least two distinct positions");
if (![V.seconds, V.timeout, V.capture?.fps ?? 1].every(v => Number.isFinite(v) && v > 0) || !Number.isFinite(V.speed) || V.speed < 0) throw new Error("Invalid timing parameters");
function point(d: number) {
  let i = 1, end = distances.length - 1;
  while (i < end) {
    const mid = (i + end) >>> 1;
    if (distances[mid] <= d) i = mid + 1;
    else end = mid;
  }
  const [x, z] = route[i-1], [u, v] = route[i], n = distances[i] - distances[i-1];
  const t = n > 0 ? (d - distances[i-1]) / n : 0;
  return [x + t * (u - x), z + t * (v - z)];
}
function place(d: number) {
  const [x, z] = point(d), [u, v] = point(d + 4), y = net.height(x, z) + V.up;
  camera.position.set(x, y, z);
  camera.lookAt(u, y + V.tilt * Math.hypot(u - x, v - z), v);
  camera.updateMatrixWorld();
}
const round = (n: number) => Math.round(n * 100) / 100;
function percentiles(ms: number[]) {
  const a = ms.slice().sort((a, b) => a - b);
  const p = (q: number) => round(a[Math.max(0, Math.ceil(a.length * q) - 1)]);
  return a.length ? { median: p(0.5), p95: p(0.95), p99: p(0.99), worst: p(1) } : null;
}
const pressure: number[] = [], errorPixels: number[] = [];
// Generated cells can finish on a worker just before the most expensive
// GPU work starts. Attribute the first two seconds after new block records
// arrive separately, even when the generators have gone idle.
const uploadGpu: number[] = [], uploadFrames: number[] = [];
let uploadingUntil = 0, publications = 0, priorUpload = false;
const frames: number[] = [], gpu: number[] = [], startupGpu: number[] = [], busyGpu: number[] = [];
let previousTime: number | undefined;
function sampleGpu(target?: number[]) {
  const ms = (renderer as any).hybridStats?.viewGpuMs;
  // ThreeRT keeps the last timestamp in its stats between GPU queries.
  if (ms && ms > 0 && ms !== previousTime) {
    target?.push(ms);
    if (target === gpu && feed.building) busyGpu.push(ms);
    if (target === gpu && priorUpload) uploadGpu.push(ms);
  }
  previousTime = ms;
}
let before = 0, first = 0, full = 0, calm = 0, moving = 0, elapsed = 0, samples = 0;
let incomplete = 0, errors = 0, peak = 0, coarse = 0;
let peakTraffic = 0, peakVisible = 0, peakInstances = 0, missingBlocks = 0;
const hardware = () => {
  const h = (renderer as any).hybridStats;
  return h && { active: h.active, reflection: h.reflectionMode, indirect: h.bounce, upscaler: h.upscaler, denoiser: h.denoiser,
    reconstructionFallback: h.reconstructionFallback, gpuTimingFallback: h.dynamicResolutionFallback, rayBudgetLevel: h.rayBudgetLevel,
    raySampling: h.raySampling, radianceCache: h.radianceCache, interleavedGI: h.interleavedGI, interleavedAO: h.interleavedAO,
    render: [h.renderWidth, h.renderHeight], reflectionRays: [h.reflectionRayWidth, h.reflectionRayHeight],
    shadowRays: [h.shadowRayWidth, h.shadowRayHeight], diffuseRays: [h.diffuseRayWidth, h.diffuseRayHeight] };
};
let home = 0, rayMisses = 0, blocked = 0, gaps = 0, triangles = 0, building = 0, fallback = 0, complete = 0, neighborhood = 0;
const loading: number[] = [];
const travel = new WalkStats(), target = new WalkStats();
const detail = new DetailFrames();
const duration = Math.min(V.seconds, V.speed > 0 ? distance / V.speed : Infinity);
let wasNear = false, wasTarget = false;
const phaseKeys = ["clock", "movers", "lamps", "stream", "store", "render"];
const previous = new Float64Array(phaseKeys.length), phaseTime = new Float64Array(phaseKeys.length);
const stalls: { at: number; ms: number; callbackMs: number; phases: Record<string, number>; building: number; builds: number; updates: number; waiting: number }[] = [];
let submitted = 0, generatedAtStart = 0, peakBuilders = 0;
const reads = city.streetsClient.io.stats;
let startupReads = { ...reads }, meshMiB = 0;
let during = 0, loadingMisses = 0, loadingFallback = 0, loadingGaps = 0, visible = false;
const hitFallback = () => {
  const h = (renderer as any).hybridStats;
  return !h?.active || h.rasterReason || h.reflectionMode !== "hardware" || !h.bounce;
};
function fps(ms: number[]) {
  return !V.capture && ms.length ? round(ms.length * 1000 / ms.reduce((a, b) => a + b, 0)) : null;
}
const feed = city.streetsClient;
// A projected block may be downloaded well before it enters the near
// circle. Keep transfer time separate from the visible delay on arrival.
const requested = new Map<string, number>(), received = new Map<string, number>(), issued = new Map<string, number>();
const transfers: number[] = [], onWalk: number[] = [], prefetched: number[] = [], fromRequest: number[] = [];
feed.transfer = (id, done) => {
  if (!done) {
    if (!requested.has(id)) { received.delete(id); requested.set(id, performance.now()); }
    return;
  }
  const then = requested.get(id), now = performance.now();
  received.set(id, now);
  if (moving) { publications++; uploadingUntil = now + 2000; }
  if (then !== undefined) {
    issued.set(id, then);
    transfers.push(now - then);
    if (moving && then >= moving) onWalk.push(now - then);
    requested.delete(id);
  }
};
// Measure every entry into the near circle, including calls answered by
// prefetched data in the same frame. Keep unfinished samples separate.
const visits = new Map<string, { last: number; began: number; ready: boolean; walking: boolean; request?: number }>();
const arrival: number[] = [], underway: number[] = [];
let tick = 0, observation = 0, abandoned = 0, demand = 0, waiting = 0;
feed.observe = (x, z, ready) => {
  const id = (x / city.world.block) + "_" + (z / city.world.block);
  let v = visits.get(id);
  if (!v || v.last < tick - 1) {
    if (v && !v.ready) abandoned++;
    const available = received.get(id);
    if (available !== undefined && available <= observation) prefetched.push(observation - available);
    v = { last: tick, began: observation, ready: false, walking: !!moving, request: requested.get(id) };
    visits.set(id, v);
  }
  v.last = tick;
  v.request ??= requested.get(id);
  if (ready && !v.ready) {
    arrival.push(observation - v.began);
    const since = v.request ?? issued.get(id);
    if (since !== undefined && (v.request !== undefined || since >= v.began)) fromRequest.push(observation - since);
    if (v.walking) underway.push(observation - v.began);
    v.ready = true;
  }
  if (!ready) demand++;
};
function finish(ok: boolean) {
  const report = {
    ok, measurement: V.measurement, capture: !!V.capture, route, speed: V.speed, hardware: hardware(), preset: V.preset,
    benchCache: V.benchCache, initialCells: V.initialCells, jscFTL: V.jscFTL,
    output: [renderer.domElement.width, renderer.domElement.height], window: [innerWidth, innerHeight], hybrid: V.hybrid, pixels: V.pixels,
    up: V.up, tilt: V.tilt, hour: V.hour, wet: V.wet ?? 0, warmup: V.warmup, waitAll: !!V.waitAll,
    memoryMiB: V.memoryMiB, coarse: V.coarse ?? 1, open: V.open, move: V.move, reach: feed.reach,
    reads: { ...reads, setupBytes: startupReads.bytes, setupRequests: startupReads.requests,
      movingBytes: reads.bytes - startupReads.bytes, movingRequests: reads.requests - startupReads.requests,
      movingReused: reads.reused - startupReads.reused,
      movingMeshMiB: round(town.store.stats.readMiB - meshMiB) },
    fixedScale: fixed, gpuSamples: gpu.length, backgroundGpuSamples: busyGpu.length, backgroundGpuMs: percentiles(busyGpu),
    publication: { blocks: publications, windowMs: 2000, gpuSamples: uploadGpu.length,
      gpuMs: percentiles(uploadGpu), frames: uploadFrames.length, frameMs: percentiles(uploadFrames) },
    loading: { gpuSamples: startupGpu.length, gpuMs: percentiles(startupGpu), frames: loading.length, fps: fps(loading), frameMs: percentiles(loading), rayMisses: loadingMisses, fallbackFrames: loadingFallback, gaps: loadingGaps },
    transfers: { completed: transfers.length, unfinished: requested.size, inMotion: onWalk.length,
      ms: percentiles(transfers), inMotionMs: percentiles(onWalk), prefetched: prefetched.length,
      leadMs: percentiles(prefetched), requestedWhileNeeded: fromRequest.length, requestToVisibleMs: percentiles(fromRequest) },
    arrivals: { completed: arrival.length, inMotion: underway.length,
      unfinished: abandoned + [...visits.values()].filter(v => !v.ready).length,
      ms: percentiles(arrival), inMotionMs: percentiles(underway), waitingFrames: waiting },
    fullDetailMs: full ? round(full - start) : null, completeFrames: complete, neighborhoodFrames: neighborhood,
    coarseMs: coarse ? round(coarse - start) : null, firstDetailMs: first ? round(first - start) : null, readyMs: moving ? round(moving - start) : null,
    metres: round(Math.min(elapsed * V.speed, distance)), seconds: round(elapsed),
    travel: { neighborhood: travel.report(V.speed), atTarget: target.report(V.speed) },
    frames: frames.length, fps: fps(frames),
    frameMs: percentiles(frames), gpuMs: percentiles(gpu), over50ms: frames.filter(n => n > 50).length,
    over100ms: frames.filter(n => n > 100).length, homeFrames: home, rayMisses, gaps, blocked,
    incompleteFrames: incomplete, detailCounts: detail.counts, detailEvents: detail.events,
    missingBlockFrames: missingBlocks, maxRayTriangles: triangles, peakStorePercent: round(peak * 100),
    peakVisibleTriangles: peakVisible, peakMovingInstances: peakTraffic, peakPlacedParts: peakInstances,
    backgroundFrames: building, peakBuilders, generated: feed.generated, generatedInMotion: feed.generated - generatedAtStart,
    quality: {
      pressure: percentiles(pressure), aboveTargetFrames: pressure.filter(v => v > 1.001).length,
      worstPixels: percentiles(errorPixels),
    },
    stalls, fallbackFrames: fallback, errors: Math.max(errors, feed.errors),
    laps: Object.fromEntries(Object.entries(town.laps ?? {}).map(([k, v]) => [k, round(v / Math.max(1, frames.length))])),
  };
  console.log("street-benchmark " + JSON.stringify(report));
  sys.exit(ok ? 0 : 2);
}
place(0);
renderer.setAnimationLoop(() => {
  const now = performance.now();
  tick++; observation = now; demand = 0;
  if (!moving) {
    town.frame(1 / 60, 20);
    if (!coarse && town.there && !city.stats.home) {
      coarse = now;
      if (V.before) sys.shot(V.before);
    }
    if (city.stats.home && !first) first = now;
    if (town.settled && !city.stats.uncached && !demand && !full) full = now;
    visible ||= town.there;
    sampleGpu(visible && (feed.pending || !city.stats.home || city.stats.uncached) ? startupGpu : undefined);
    if (visible && (!city.stats.home || feed.pending || city.stats.uncached)) {
      if (during) {
        loading.push(now - during);
        if (city.stats.untraced) loadingMisses++;
        if (hitFallback()) loadingFallback++;
        if (city.bare) loadingGaps++;
      }
      during = now;
    } else during = 0;
    if (now - start > V.timeout * 1000) { finish(false); return; }
    if (town.settled && (!V.waitAll || (!feed.pending && !city.stats.uncached && !demand))) {
      if (!calm) calm = now;
      if (now - calm > V.warmup * 1000) {
        town.complete();
        if (V.after) sys.shot(V.after);
        generatedAtStart = feed.generated;
        startupReads = { ...reads }; meshMiB = town.store.stats.readMiB;
        moving = before = performance.now(); town.laps = {};
        console.log("street-start " + JSON.stringify({ ms: round(now - start), home: city.stats.home, hardware: hardware() }));
      }
    } else calm = 0;
    return;
  }
  const dt = now - before; before = now;
  const advance = V.capture ? 1 / V.capture.fps : dt / 1000;
  // The first interval is the final warmup frame. Include the last measured
  // frame by collecting its interval before checking the stopping condition.
  if (samples) {
    frames.push(dt);
    const step = Math.min(advance, Math.max(0, duration - elapsed));
    travel.sample(step * 1000, wasNear);
    target.sample(step * 1000, wasTarget);
    elapsed += step;
    if (priorUpload) uploadFrames.push(dt);
    if (!V.capture && dt > 50 && (stalls.length < 20 || dt > stalls.at(-1)!.ms)) {
      const h = renderer.hybridStats;
      stalls.push({ at: round(elapsed), ms: round(dt), callbackMs: round(submitted),
        phases: Object.fromEntries(phaseKeys.map((k, i) => [k, round(phaseTime[i])])),
        building: feed.building,
        builds: h?.blasBuilds ?? 0, updates: h?.instanceUpdates ?? 0, waiting: city.stats.waiting });
      stalls.sort((a,b) => b.ms - a.ms);
      if (stalls.length > 20) stalls.pop();
    }
  }
  if (samples && elapsed >= duration - 1e-8) { finish(true); return; }
  place(elapsed * V.speed);
  town.frame(Math.min(0.1, advance));
  submitted = performance.now() - now;
  for (let i = 0; i < phaseKeys.length; i++) {
    const value = town.laps?.[phaseKeys[i]] ?? 0;
    phaseTime[i] = value - previous[i]; previous[i] = value;
  }
  pressure.push(town.store.stats.pressure); errorPixels.push(town.store.stats.worstPixels);
  const report = town.report;
  priorUpload = now < uploadingUntil;
  sampleGpu(gpu);
  if (demand) waiting++;
  if (report.home) home++;
  if (report.untraced) rayMisses++;
  if (report.blocked) blocked++;
  if (city.bare) gaps++;
  const h = (renderer as any).hybridStats;
  if (hitFallback()) fallback++;
  const near = report.home && !demand && !report.uncached && !report.untraced && !city.bare && !hitFallback();
  wasNear = near;
  wasTarget = near && !report.waiting && !report.unlit && !report.missing && town.store.stats.pressure <= 1.001;
  if (near) neighborhood++;
  if (report.waiting || report.unlit || report.missing || !report.home) incomplete++;
  else if (near) complete++;
  detail.sample(elapsed*V.speed,city.stats);
  if (report.uncached) missingBlocks++;
  peakVisible = Math.max(peakVisible, report.triangles || 0);
  peakTraffic = Math.max(peakTraffic, h?.movingInstances || 0);
  peakInstances = Math.max(peakInstances, report.parts);
  errors = Math.max(errors, feed.errors);
  peak = Math.max(peak, report.memory);
  if (feed.building) building++;
  peakBuilders = Math.max(peakBuilders, feed.building);
  triangles = Math.max(triangles, city.stats.triangles);
  if (V.capture) sys.shot(V.capture.prefix + String(frames.length).padStart(5, "0") + ".png");
  samples++;
});
