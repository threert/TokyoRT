// Keep large inflates and vertex reconstruction off the local HTTP event loop.
// The smallest reads cost less than a worker round trip.
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { loadFoliage } from "./foliage.ts";
import { expand, type Page, type Unpack } from "./pack.ts";

type Read = { data: Uint8Array; pages: Page[]; start: number; length: number };
type Job = { read: Read; done: (b: Uint8Array) => void; fail: (e: Error) => void };
if (!isMainThread && workerData?.decode) {
  const kit = loadFoliage(workerData.dir);
  parentPort!.on("message", ({ data, pages, start, length }: Read) => {
    try {
      const b = expand(data, pages, start, length, kit);
      parentPort!.postMessage(b, [b.buffer as ArrayBuffer]);
    } catch (error) { parentPort!.postMessage({ error: String(error) }); }
  });
}
export class Readers {
  private readonly dir: string;
  constructor(dir: string) { this.dir = dir; }
  private waiting: Job[] = [];
  private busy = new Map<Worker, Job>();
  private workers: Worker[] = [];
  private closing = false;
  readonly read: Unpack = async (data, pages, start, length) => {
    if (this.closing) throw new Error("Street readers closed");
    if (length < 65536 && pages[0][2] < 65536 && !pages.some(p => p[5]?.[4] === 5)) return expand(data, pages, start, length);
    return new Promise<Uint8Array>((done, fail) => {
      this.waiting.push({ read: { data, pages, start, length }, done, fail });
      this.dispatch();
    });
  };
  private dispatch() {
    if (this.closing || !this.waiting.length) return;
    let worker = this.workers.find(w => !this.busy.has(w));
    if (!worker) {
      if (this.workers.length >= 3) return;
      const w = new Worker(import.meta.filename, { workerData: { decode: true, dir: this.dir } });
      this.workers.push(w);
      w.on("message", (b: Uint8Array | { error: string }) => {
        const job = this.busy.get(w);
        if (b instanceof Uint8Array) job?.done(b); else job?.fail(new Error(b.error));
        this.busy.delete(w); this.dispatch();
      });
      w.once("error", e => this.busy.get(w)?.fail(e as Error));
      w.once("exit", () => {
        this.busy.get(w)?.fail(new Error("Reader stopped"));
        this.busy.delete(w);
        this.workers = this.workers.filter(q => q !== w);
        this.dispatch();
      });
      worker = w;
    }
    const job = this.waiting.shift()!;
    this.busy.set(worker, job);
    const { data } = job.read;
    // File reads use a dedicated allocation, never Node's slab.
    worker.postMessage(job.read, [data.buffer as ArrayBuffer]);
  }
  async close() {
    this.closing = true;
    this.waiting.splice(0).forEach(job => job.fail(new Error("Street readers closed")));
    await Promise.all(this.workers.map(w => w.terminate()));
  }
}
