// Work spread over threads: `crew(url, jobs, done)` runs the default export of a module for every job.
import { availableParallelism, setPriority } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";

/** Threads to use. Leaves some for whoever else is on the machine. */
export const threads = Number(process.env.THREADS) || Math.max(1, availableParallelism() - 3);
export async function crew<J, R>(url: URL, jobs: readonly J[], done: (result: R, job: J, index: number) => void | Promise<void>, data?: unknown, /** Jobs after which a thread is replaced, which gives its memory back. */ every = Infinity): Promise<void> {
  let next = 0;
  const turn = () => new Promise<void>((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { url: url.href, data } });
    let at = -1, given = 0;
    const give = () => { if (given++ >= every) { void w.terminate().then(() => resolve()); return; } at = next++; if (at >= jobs.length) { void w.terminate().then(() => resolve()); return; } w.postMessage(jobs[at]); };
    w.on("message", async m => {
      if (m.error) { reject(new Error(`${JSON.stringify(jobs[at])?.slice(0, 200)}: ${m.error}`)); void w.terminate(); return; }
      if (!m.ready) try { await done(m.result, jobs[at], at); } catch (e) { reject(e); void w.terminate(); return; }
      give();
    });
    w.on("error", reject);
  });
  const run = async (_: unknown, k: number) => { await new Promise(r => setTimeout(r, k * 150)); while (next < jobs.length) await turn(); };
  await Promise.all(Array.from({ length: Math.min(threads, jobs.length) }, run));
}

if (!isMainThread && workerData?.url) {
  try { setPriority(10); } catch { /* not allowed here */ }
  const module = await import(workerData.url), work = await module.default(workerData.data);
  parentPort!.on("message", async job => {
    try {
      const result = await work(job), move: ArrayBuffer[] = [];
      const find = (v: any) => { if (ArrayBuffer.isView(v)) { if (v.buffer instanceof ArrayBuffer && !move.includes(v.buffer)) move.push(v.buffer); } else if (v && typeof v === "object") for (const k of Object.values(v)) find(k); };
      find(result);
      parentPort!.postMessage({ result }, move);
    } catch (e) { parentPort!.postMessage({ error: (e as Error).stack }); }
  });
  parentPort!.postMessage({ ready: true });
}
