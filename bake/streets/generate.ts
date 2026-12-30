import { setPriority } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import type { CellData, CellJob } from "../city/cell-worker.ts";
import { checkRules, inputs, recipeAt } from "./install.ts";
import { foliage } from "./foliage.ts";
import { packCell } from "./pack.ts";

export type Generated = { x: number; z: number; bytes?: Uint8Array; error?: string; ms: number[]; hash?: string; rays?: number; triangles?: number };

if (!isMainThread && workerData?.survey) {
  const dir = workerData.survey as string;
  parentPort!.postMessage(inputs(dir, recipeAt(dir)));
}
if (!isMainThread && workerData?.street) {
  try { setPriority(8); } catch { /* The OS may keep the process priority. */ }
  const data = workerData as { data: CellData; source: string; interactive: boolean };
  const { default: worker } = await import("../city/cell-worker.ts");
  const build = await worker(data.data), kit = foliage(data.data.parts.far, data.data.pieces);
  parentPort!.on("message", ({ x, z }: CellJob) => {
    try {
      const a = build({ x, z }), t = performance.now();
      const bytes = a.near && packCell(x, z, a, data.source, data.interactive ? 0 : 2, kit);
      const result: Generated = { x, z, bytes, hash: a.hash, ms: [...a.ms, performance.now() - t], triangles: a.triangles.near, rays: a.triangles.rays };
      parentPort!.postMessage(result, bytes ? [bytes.buffer as ArrayBuffer] : []);
    } catch (e) {
      parentPort!.postMessage({ x, z, error: e instanceof Error ? e.stack : String(e), ms: [] });
    }
  });
}

/** Shared survey, independent generators. At most one job per thread is irrevocable:
 *  a change of route drops the old queue before any more work starts. */
export class Generators {
  private readonly data: CellData;
  private readonly source: string;
  private readonly fast: boolean;
  private workers = new Set<Worker>();
  private idle: Worker[] = [];
  private jobs = new Map<Worker, { resolve: (r: Generated) => void; reject: (e: Error) => void }>();
  private closed = false;
  readonly count: number;
  static async open(dir: string, count: number) {
    // Unpack on a spare thread. Serving base meshes must continue on a cold start.
    const data = await new Promise<CellData>((resolve, reject) => {
      const w = new Worker(import.meta.filename, { workerData: { survey: dir } });
      w.once("message", resolve);
      w.once("error", reject);
      w.once("exit", code => reject(new Error("Street input worker exited " + code)));
    });
    return new Generators(dir, count, data);
  }
  constructor(dir: string, count: number, data?: CellData, fast = !!data) {
    if (!Number.isInteger(count) || count < 1 || count > 32) throw new Error("Choose 1 to 32 street workers");
    this.fast = fast;
    this.count = count;
    const recipe = recipeAt(dir);
    checkRules(recipe);
    this.source = recipe.source;
    this.data = data ?? inputs(dir, recipe);
  }
  get free() { return this.closed ? 0 : this.count - this.jobs.size; }
  private spawn(): Worker {
    const w = new Worker(import.meta.filename, { workerData: { street: true, data: this.data, source: this.source, interactive: this.fast } });
    this.workers.add(w);
    w.on("message", (r: Generated) => {
      const job = this.jobs.get(w);
      this.jobs.delete(w);
      this.idle.push(w);
      job?.resolve(r);
    });
    const stop = (error: Error) => {
      this.jobs.get(w)?.reject(error);
      this.jobs.delete(w);
      this.workers.delete(w);
      this.idle = this.idle.filter(q => q !== w);
    };
    w.on("error", stop);
    w.on("exit", code => stop(new Error("Generator exited " + code)));
    return w;
  }
  build(x: number, z: number): Promise<Generated> {
    if (!this.free) throw new Error("No generator available");
    const w = this.idle.pop() ?? this.spawn();
    return new Promise((resolve, reject) => {
      this.jobs.set(w, { resolve, reject });
      w.postMessage({ x, z });
    });
  }
  async close() {
    this.closed = true;
    await Promise.all([...this.workers].map(w => w.terminate()));
  }
}
