// npm run play [-- <city or street installation> <options …>]. The options are those
// of node engine/cli/threert.ts build, for example --with-dlss.
import { spawn } from "node:child_process";
import { trial } from "./street-trial.ts";
import { availableParallelism, cpus, release, totalmem } from "node:os";
import { createInterface } from "node:readline";
import { interactiveWorkers, StreetRun, streetBuildFlags, streetView } from "./street-view.ts";
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { node, root, run } from "./step.ts";

const benchmark = process.argv[2] === "--benchmark", crossing = process.argv[2] === "--crossing";
const facades = crossing || process.argv[2] === "--facades";
const scripted = benchmark || facades;
const words = process.argv.slice(scripted ? 3 : 2), own = words[0]?.startsWith("--") === false;
const dir = resolve(root, own ? words[0] : scripted ? "city-live" : "city"), streets = existsSync(join(dir, "streets.json"));
const city = streets ? join(dir, "city") : dir;
const target = crossing ? "out/review-crossing" : facades ? "out/review-streets" : benchmark ? "out/bench-streets" : streets ? "out/play-streets" : "out/play";
const out = join(root, target + (streets && words.includes("--with-dlss") ? "-dlss" : ""));
if (!existsSync(join(city, "world.json"))) {
  console.error(`${join(city, "world.json")} is missing. Run npm run data and npm run bake, or select a street installation.`);
  process.exit(1);
}
if (scripted && !streets) throw new Error("The capture needs a street installation");
const flags = words.slice(own ? 1 : 0);
const model = streets ? cpus()[0]?.model ?? "" : "";
const settings: Record<string, any> = facades ? {
  preset: "review", move: null, pixels: 1, memoryMiB: 2920, coarse: 0.6, open: [192,480,1520],
  hybrid: { renderScale: 0.75, upscaler: "temporal" }, rest: 52, most: 660, reach: -1,
} : streets ? streetView(model, flags, JSON.parse(process.env.STREET_VIEW ?? "{}"), benchmark, dir) : {};
const buildFlags = facades ? flags.filter(a => !a.startsWith("--zones=") && !(crossing && ["--traffic", "--clip"].includes(a))) : streets ? streetBuildFlags(flags) : flags;
const unlock = streets ? (await import("../bake/streets/package.ts")).lock(dir) : undefined;
if (unlock) process.once("exit", unlock);
const binary = process.platform === "win32" ? "threert-hybrid.exe" : "threert-hybrid", program = join(out, binary);
const host = join(root, "engine/out/hybrid"), reuse = scripted && !buildFlags.length && existsSync(join(host, binary));
// No --project: threert.json is for the ThreeRT app, whose files are all in web.
const entrypoint = facades ? "src/still.ts" : benchmark ? "src/streets-bench.ts" : "src/main.ts";
const hasOption = (key: string) => buildFlags.some(v => v === key || v.startsWith(key + "="));
const options = scripted ? [
  ...(reuse ? ["--js-only"] : []),
  ...(!hasOption("--quality") ? ["--quality", "high"] : []),
  ...(!hasOption("--denoiser") ? ["--denoiser", "temporal"] : []),
  ...buildFlags,
] : ["--html", join(root, "main.html"), ...buildFlags];
node("the program", "cli/threert.ts", ["build", "--renderer", "hybrid", "--entry", join(root, entrypoint), "--assets", city, "--out", out, ...options], { cwd: join(root, "engine") });
if (reuse) {
  copyFileSync(join(host, binary), program);
  if (process.platform === "win32") for (const f of readdirSync(host)) if (f.endsWith(".dll")) copyFileSync(join(host, f), join(out, f));
}
if (process.platform === "darwin") run("the right to compile scripts", "codesign", ["-s", "-", "-f", "--entitlements", join(root, "tools/jit.entitlements"), program]);
if (!streets) run("Tokyo", program, [], { cwd: out });
else {
  const { serve } = await import("../bake/streets/server.ts");
  const { PLACES } = await import("../src/places.ts");
  const available = interactiveWorkers(model, availableParallelism(), totalmem());
  const threads = facades ? 0 : Number(process.env.STREET_THREADS ?? available);
  if (!Number.isInteger(threads) || threads < 0 || threads > 16) throw new Error("STREET_THREADS must be between 0 and 16");
  if (!threads) settings.reach = -1;
  const entry = join(out, "sample.js"), script = readFileSync(entry, "utf8");
  let service: Awaited<ReturnType<typeof serve>> | undefined;
  const isolated = benchmark && settings.benchCache !== "installed";
  if (isolated && threads === 0) throw new Error("Isolated runs need STREET_THREADS >= 1");
  const scratch = isolated ? trial(dir, out, settings.benchCache === "start" ? settings.route[0] : undefined) : undefined;
  try {
    let review: import("./facade-review.ts").FacadeReview | undefined;
    if (facades) {
      const { FacadeReview, selectCameras, reviewZones } = await import("./facade-review.ts");
      const ids = reviewZones(flags.find(v => v.startsWith("--zones="))?.slice(8));
      if (crossing && ids.length) throw new Error("Select --zones with review:streets, or run review:crossing without --zones");
      const folder = join(process.env.STREET_REVIEW_OUT ? resolve(process.env.STREET_REVIEW_OUT) : out, "frames-" + Date.now());
      if (crossing) {
        const { crossingReview } = await import("./streets-crossing.ts");
        const capture = crossingReview(folder, flags.includes("--traffic"), flags.includes("--clip"));
        if ("move" in capture.settings && !JSON.parse(readFileSync(join(city, "movers.json"), "utf8")).user.people.length) throw new Error("The motion review needs a city baked with pedestrians");
        Object.assign(settings, capture.settings);
        review = new FacadeReview(folder, capture.cameras);
      } else review = new FacadeReview(folder, await selectCameras(dir,ids));
      settings.shots = review.shots;
      settings.timeout = Math.max(300, review.shots.length * 95, 2 * (settings.clip?.frames ?? 0));
    }
    service = await serve(dir, threads, console.log, scratch?.path);
    const base = "/" + relative(root, city).split(sep).join("/");
    const options = settings;
    const p = options.startPlace ?? PLACES[options.place ?? 0];
    console.log("Street preset", options.preset, "·", threads, "generation workers");
    const first = benchmark ? options.route[0] : options.spot ? [options.spot[0], options.spot[2]] : p && p.up < 100 ? [p.x, p.z] : undefined;
    if (first && (options.reach ?? 72) >= 0) service.prime(first[0], first[1]);
    // The OS 27 JavaScriptCore host on a base M5 stopped in the collector
    // on the loop route. Use the lower JIT tiers on this host only. Preserve
    // explicit environment choices and leave the parent process unchanged.
    const env = { ...process.env };
    if (process.platform === "darwin" && release().startsWith("27.") && model === "Apple M5")
      env.JSC_useFTLJIT ??= "false";
    if (env.JSC_useFTLJIT) console.log("JSC_useFTLJIT=" + env.JSC_useFTLJIT);
    const view = { ...options, base, jscFTL: env.JSC_useFTLJIT ?? "host-default", initialCells: service.initialCells, coverage: scripted ? undefined : service.snapshot(), streets: { url: service.url, packs: service.packs, reach: options.reach, readMiB: options.readMiB, parallel: options.parallel } };
    writeFileSync(entry, "globalThis.VIEW=" + JSON.stringify(view) + ";\n" + script);
    const mode = facades ? "capture" : options.measurement;
    const deadline = (options.timeout ?? 240) + (options.seconds ?? 20) + 90;
    const args = scripted ? ["--script", entry, "--size", facades ? "1600x900" : process.env.STREET_SIZE ?? "1920x1080",
      "--frames", String(Math.max(1_000_000, Math.ceil(deadline * 300))), "--timeout", String(Math.ceil(deadline)),
      ...(mode === "capture" ? ["--shot", join(out, "last.png")] :
        [mode === "throughput" ? "--offscreen-bench" : "--window-bench"])] : [];
    const result = benchmark ? new StreetRun() : review;
    const player = spawn(program, args, { cwd: out, env, stdio: result ? ["inherit", "pipe", "pipe"] : "inherit" });
    if (result) {
      for (const [input, output] of [[player.stdout!, process.stdout], [player.stderr!, process.stderr]] as const) {
        createInterface({ input, crlfDelay: Infinity }).on("line", line => {
          output.write(line + "\n");
          result.line(line);
          if (result.error && player.exitCode === null && !player.killed) player.kill();
        });
      }
    }
    const stop = () => { if (player.exitCode === null) player.kill(); };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    await new Promise<void>((done, fail) => {
      player.once("error", fail);
      player.once("close", (code, signal) => {
        if (code && !signal) process.exitCode = code;
        else if (signal && signal !== "SIGINT" && signal !== "SIGTERM") process.exitCode = 1;
        done();
      });
    });
    await result?.check(player.exitCode, player.signalCode);
  } finally {
    try { await service?.close(); }
    finally {
      scratch?.close();
      writeFileSync(entry, script);
      unlock?.();
    }
  }
}
