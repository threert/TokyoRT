import { canDrawPreview } from "@threert/three/preview";
// Loaded either as a dedicated module worker or, if the browser exposes WebGPU
// only on the main thread, as a module with the same message boundary.
import { visit, type Feedback, type Input, type Visit } from "../../src/preview/scene.ts";
import type { Progress } from "@threert/three/preview";

export type Output = Feedback | { type: "progress"; progress: Progress } | { type: "error"; message: string } | { type: "support"; worker: boolean };
export type Request = Input | { type: "start"; canvas: OffscreenCanvas | HTMLCanvasElement; visit: Visit };

export function connect(send: (out: Output) => void) {
  const control = new AbortController(), { signal } = control;
  let game: Awaited<ReturnType<typeof visit>> | undefined, last = 0, frame = 0;
  let pending: Input[] | undefined = [];
  const stop = () => {
    control.abort();
    cancelAnimationFrame(frame);
    game?.dispose();
    game = undefined;
    pending = undefined;
  };
  const fail = (e: unknown) => {
    if (signal.aborted) return;
    console.error(e);
    const message = e instanceof Error ? e.message : String(e);
    send({ type: "error", message });
    stop();
  };
  const tick = (now: number) => {
    try {
      if (signal.aborted) return;
      game!.animate(last ? Math.max(0, now - last) : 16);
      last = now;
      frame = requestAnimationFrame(tick);
    } catch (e) { fail(e); }
  };
  let phase = "", previous = 0;
  let initial: Extract<Input, { type: "face" }> | undefined, ready: Progress | undefined;
  const advance = (progress: Progress) => {
    if (!game && progress.ready) { ready = progress; return; }
    if (progress.ready || progress.stage !== phase || progress.elapsed - previous > 65 || progress.completed === progress.total) {
      phase = progress.stage;
      previous = progress.elapsed;
      send({ type: "progress", progress });
    }
  };
  async function start(data: Extract<Request, { type: "start" }>) {
    try {
      const next = await visit(data.canvas, data.visit, advance, send, fail, signal);
      if (signal.aborted) { next.dispose(); return; }
      game = next;
      for (const input of pending!) game.input(input);
      if (initial) { game.input(initial); game.animate(0); }
      if (ready) advance(ready);
      pending = undefined;
      frame = requestAnimationFrame(tick);
    } catch (e) { fail(e); }
  }
  return {
    stop,
    input(data: Request) {
      if (signal.aborted) return;
      if (data.type === "start") void start(data);
      else if (game) game.input(data);
      else if (data.type === "face") initial = data;
      else if (data.type !== "move") pending?.push(data);
    }
  };
}

if (typeof document === "undefined") {
  const session = connect(data => postMessage(data));
  globalThis.onmessage = ({ data }: MessageEvent<Request>) => session.input(data);
  const capable = typeof requestAnimationFrame === "function" && typeof OffscreenCanvas === "function";
  postMessage({ type: "support", worker: capable && await canDrawPreview(navigator.gpu) });
}
