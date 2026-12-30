import { walkPicture } from "../src/walk-picture.ts";
import { walkPath } from "../bake/streets/coverage.ts";
import { sidewalk, stops } from "./street-stops.ts";

// Keep player-only flags out of the native compiler.
export function streetBuildFlags(flags: readonly string[]) {
  return flags.filter(a=>a!=="--walk-lighting" && !/^--(street|preset|walk|bench-mode|bench-cache)=/.test(a));
}

// A stationary look through the shop window. Kept separate from
// preload stops and benchmark paths which continue straight ahead.
const windowView = { name:"渋谷センター街 Shibuya Center Gai",
  x:-49.18511,z:3292.78368,up:1.60,turn:230.384,tilt:-11.819 };

// The near radius, ray geometry and light paths are shared. These presets
// vary sample counts, pixel budgets, distant detail and traffic.
const walking = {
  dots: 1920 * 1080, pixels: 1.6, open: [180, 450, 1450],
  // Leave room for ray geometry, hit records and vendor reconstruction on 8 GB cards.
  coarse: 0.5,
  picture: { glow: 0 }, move: { cars: 75, people: 250, reach: 98 },
};
const samples = { shadowSamples: 2, aoSamples: 4, diffuseSamples: 1, reflectionSamples: 1, interleavedAO: true };
const presets = {
  performance: {
    ...walking,
    hybrid: { ...samples, renderScale: 1 / 3, upscaler: "auto" },
  },
  balanced: {
    ...walking,
    hybrid: { ...samples, renderScale: 0.5, upscaler: "auto" },
  },
  quality: {
    // Keep more of the mesh pool for storefronts and signs. Expanding
    // blocks beyond this point can increase the error on the near meshes.
    dots: 1920 * 1080, pixels: 1, open: [192, 480, 1520], coarse: 0.6,
    hybrid: { renderScale: 0.5833, upscaler: "auto" },
  },
  custom: {},
};

// On a base M5 two mesh builders plus the renderer can exhaust unified
// memory during the first visit. Offline preparation has its own thread count.
export function interactiveWorkers(model: string, cpus: number, bytes: number) {
  return Math.max(1, Math.min(model === "Apple M5" ? 1 : 2, cpus - 3, Math.floor(bytes / 12e9)));
}

export function streetView(model: string, args: string[], options: Record<string, any>, benchmark: boolean, dir = "") {
  const start = args.find(v => v.startsWith("--street="))?.slice(9);
  const selection = args.find(v => v.startsWith("--preset="))?.slice(9) ?? "auto";
  const name = selection !== "auto" ? selection : model === "Apple M5" ? "performance" : "balanced";
  if (!Object.hasOwn(presets, name)) throw new Error("Choose --preset=auto, performance, balanced, quality or custom");
  const settings = presets[name as keyof typeof presets] as Record<string, any>;
  const view: Record<string, any> = { ...settings, ...options, preset: name };
  // Reuse recently decoded ranges across turns. This is CPU memory.
  if (name !== "custom") {
    const unified = model.startsWith("Apple ");
    view.readMiB ??= unified ? 512 : 1024;
    view.memoryMiB ??= unified ? (name === "quality" ? 2650 : 2048) : 2176;
  }
  for (const key of ["hybrid", "picture", "move"]) {
    if (settings[key] && options[key]) view[key] = { ...settings[key], ...options[key] };
  }
  if (args.includes("--walk-lighting")) {
    view.picture = { ...walkPicture, ...options.picture };
    view.walkLighting = true;
  }
  if (name === "performance" && model === "Apple M5") {
    view.hybrid = { ...settings.hybrid, maxRenderPixels: 480 * 270, upscaler: "temporal", ...options.hybrid };
  }
  const cache = args.find(v => v.startsWith("--bench-cache="))?.slice(14);
  if (cache !== undefined && !benchmark) throw new Error("--bench-cache is for bench:streets");
  if (benchmark) {
    view.benchCache = cache ?? "installed";
    if (!["installed", "start", "empty"].includes(view.benchCache)) throw new Error("Choose --bench-cache=installed, start or empty");
    const image = !!(view.before || view.after || view.capture);
    const mode = args.find(v => v.startsWith("--bench-mode="))?.slice(13) ?? view.measurement ?? (image ? "capture" : "window");
    if (!["capture", "window", "throughput"].includes(mode)) throw new Error("Choose --bench-mode=window, throughput or capture");
    if (image && mode !== "capture") throw new Error("Run image capture separately from presentation and throughput tests");
    view.measurement = mode;
  }
  if (!benchmark && start==="shibuya-window") {
    view.startPlace = windowView;
    view.walkingHeight ??= windowView.up;
    view.hour ??= 18.78;
    view.wet ??= .12;
    view.fov ??= 50;
  } else if (start !== undefined) {
    if (!Object.hasOwn(stops, start)) throw new Error("Choose --street=" + [...Object.keys(stops), ...(benchmark ? [] : ["shibuya-window"])].join(", "));
    const p = stops[start];
    if (benchmark) {
      const a = (p.turn - 90) * Math.PI / 180;
      view.route ??= [[p.x, p.z], [p.x + Math.cos(a) * 50, p.z + Math.sin(a) * 50]];
      view.tilt ??= Math.tan((p.tilt ?? 0) * Math.PI / 180);
    } else view.startPlace = p;
  }
  const walk = args.find(v => v.startsWith("--walk="))?.slice(7);
  if (walk !== undefined) {
    if (!benchmark || start !== undefined || view.route) throw new Error("Use --walk with the benchmark and without --street or a route");
    const path = walkPath(dir, walk);
    const speed = view.speed ?? 1.75;
    if (!(speed > 0)) throw new Error("The walking speed must be positive");
    const metres = path.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);
    view.route = path; view.speed = speed;
    view.seconds ??= Math.ceil(metres / speed) + 2;
    view.up ??= 1.68; view.tilt ??= 0.07; view.waitAll ??= true;
  }
  if (benchmark && !view.route) {
    view.route = sidewalk;
    view.up ??= 1.68; view.tilt ??= 0.07; view.speed ??= 1.75; view.seconds ??= 24;
  }
  return view;
}

// Some native hosts can exit with status zero after a driver error. Accept
// a result only after both streams have closed and a complete run was logged.
export class StreetRun {
  private finished = false;
  error?: string;
  line(text: string) {
    if (/Suspected memory corruption: invalid handle|JavaScriptCore garbage collector detected a dangling reference/i.test(text))
      this.error ??= "JavaScriptCore reported an invalid heap reference";
    if (/\[error\]|GPUValidationError|uncaptured (?:Validation|Out of Memory) error|not enough memory left|panicked at/i.test(text))
      this.error ??= text;
    const s = text.match(/(?:^|\s)street-benchmark (\{.*\})\s*$/);
    if (!s) return;
    try {
      const report = JSON.parse(s[1]);
      if (this.finished || !report.ok || !(report.frames > 0)) this.error ??= "Incomplete or duplicate street benchmark";
      this.finished = true;
    } catch { this.error ??= "Unreadable street benchmark"; }
  }
  check(code: number | null = 0, signal: string | null = null) {
    if (this.error) throw new Error("Invalid street benchmark: " + this.error);
    if (signal || code !== 0) throw new Error("The benchmark host stopped with " + (signal ?? "exit code " + code));
    if (!this.finished) throw new Error("The host stopped before the street benchmark completed");
  }
}
