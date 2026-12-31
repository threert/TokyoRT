import { Preparation, presentProgress, type ProgressView } from "@threert/three/preview";
import { atlasProgress } from "./atlas.ts";
import { fetched } from "./packed.ts";
import type { Town } from "./town.ts";
import type { BlockCache } from "./start-cache.ts";

const amountRead = (bytes: number) => bytes < 100_000
  ? Math.ceil(bytes / 1000) + " kB" : (bytes / 1e6).toFixed(1) + " MB";

const steps = [
  ["renderer", "Starting renderer", 4],
  ["index", "Opening city index", 4],
  ["materials", "Loading surfaces and street maps", 15],
  ["city", "Building city blocks", 13],
  ["traffic", "Preparing traffic", 12],
  ["lighting", "Preparing lights and sky", 8],
  ["compile", "Compiling lighting and materials", 19],
  ["view", "Drawing the first view", 8],
  ["detail", "Loading street details", 17],
] as const;

/** City streaming has no total byte count. Report the measured start archive
 * separately. Entry depends on the visible street, not on a download estimate. */
export function startJob(view: ProgressView, remote: boolean, refineStreet = false) {
  let cache: BlockCache | undefined;
  let waitingForShade = false, shadeSince: number | undefined;
  let waitingForStreet = false, streetSince: number | undefined;
  let lastPicture = -Infinity, finishing = false;
  let step = -1, detail = false, stopped = false, quiet = 0, changed = performance.now(), previous = "", last = 0;
  const job = new Preparation(steps.map(([, name, weight]) => ({ name, weight })), p => {
    const stage = waitingForShade ? "Finishing nearby shadows" : waitingForStreet ? "Finishing nearby buildings" : p.stage;
    presentProgress({ ...p, stage }, {
      ...view, describe: p => {
        const pct = Math.floor(p.fraction * 100) + "%";
        if (p.ready) return pct;
        const amount = fetched.start && fetched.intro < fetched.start
          ? " · Opening archive " + (fetched.intro / 1e6).toFixed(1) + " / " + (fetched.start / 1e6).toFixed(1) + " MB"
          : remote && fetched.bytes ? " · " + amountRead(fetched.bytes) + " from archive" : "";
        const local = cache?.reused ? " · " + amountRead(cache.reused) + " reused" : "";
        return pct + (p.total ? " · " + p.completed + " / " + p.total + " " + p.unit : "") + amount + local;
      }
    });
  });
  const next = (name: string) => {
    if (steps[++step]?.[0] !== name) throw new Error("Unexpected preparation step " + name);
    job.next();
  };
  const tick = remote ? setInterval(() => {
    const bytes = fetched.bytes + atlasProgress.completed + (cache?.reused ?? 0);
    if (step < 0 || last === bytes) return;
    last = bytes;
    if (steps[step][0] === "materials" && atlasProgress.total) {
      job.report(Math.round(atlasProgress.completed / 1e6), Math.round(atlasProgress.total / 1e6), "MB decoded");
    } else job.report();
  }, 250) : undefined;
  return {
    turn: () => job.yield(0),
    pipelines: (n: number, total: number) => job.report(n, total, "pipelines"),
    async phase(name: string, storage?: BlockCache) { cache ??= storage; next(name); await job.yield(0); },
    stop() { if (tick !== undefined) clearInterval(tick); },
    // While the loading panel covers the scene, keep streaming every tick.
    // Draw occasionally for GPU feedback, then continuously before reveal.
    wantsPicture(now: number) { return finishing || now - lastPicture >= 750; },
    check(town: Town, frame: number, now: number, submitted = true) {
      if (stopped) return false;
      if (submitted) lastPicture = now;
      if (!detail) { next("detail"); detail = true; }
      const { store, city, movers } = town;
      const { meshes, resident, behind } = store.stats;
      const { missing, waiting, unlit } = city.stats;
      const ready = town.there && town.settled && (!movers || movers.carsReady(store, 60));
      // Give optional shadow files a bounded grace period. Their failure
      // cannot waive any street, vehicle or geometry requirement.
      if (ready && !city.shadowsReady) shadeSince ??= now;
      waitingForShade = shadeSince !== undefined && !city.shadowsReady && now - shadeSince < 20_000;
      // A complete street may still show the coarser buildings of a
      // parent block. Give those replacements a short head start. The
      // grace periods overlap and neither relaxes a required check.
      const refining = ready && refineStreet && city.refiningStreet;
      if (refining) streetSince ??= now;
      waitingForStreet = refining && streetSince !== undefined && now - streetSince < 5_000;
      const complete = ready && !waitingForShade && !waitingForStreet;
      // Meter the finished street. History from occasional draws with
      // missing walls can otherwise darken the first few visible seconds.
      if (refineStreet && complete && !finishing) town.picture.reset();
      finishing = complete;
      quiet = finishing && submitted ? quiet + 1 : 0;
      if (frame > 8 && quiet >= 3) { job.finish(); return true; }
      const state = [meshes, resident, behind, missing, waiting, unlit, waitingForShade, waitingForStreet, fetched.bytes, cache?.reused].join("/");
      if (previous !== state) {
        previous = state;
        changed = now;
        // Only count geometry meeting the measured target. The working set grows as blocks open.
        job.report(Math.max(0, resident - behind), meshes, "meshes");
      } else if (now - changed > 120_000) {
        stopped = true;
        if (view.stage) view.stage.textContent = "City data stopped arriving. Reopen the scene to retry.";
        if (view.detail) view.detail.textContent = "";
        console.error("City preparation stalled", state);
        void town.renderer.setAnimationLoop(null);
      }
      return false;
    }
  };
}
