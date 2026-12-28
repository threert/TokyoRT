// Times the methods of the renderer's parts, for finding where a frame's script goes. Only with PARTS set.
export function profile(roots: Record<string, any>, after = 200): () => string {
  const seen = new Set<any>(), total = new Map<string, { t: number; own: number; n: number }>(), stack: number[] = []; let on = false; const only = (globalThis as any).PARTS?.only as string[] | undefined;
  const wrap = (o: any, name: string, depth: number) => {
    if (!o || typeof o !== "object" || seen.has(o) || depth > 4 || ArrayBuffer.isView(o) || o.isObject3D || o.isTexture || o.isBufferGeometry || o.isMaterial || o.isNode) return; seen.add(o);
    for (let p = Object.getPrototypeOf(o); p && p !== Object.prototype && p !== Map.prototype && p !== Set.prototype && p !== WeakMap.prototype && p !== Array.prototype; p = Object.getPrototypeOf(p)) for (const k of Object.getOwnPropertyNames(p)) {
      const d = Object.getOwnPropertyDescriptor(p, k); if (!d || typeof d.value !== "function" || only && !only.includes(`${o.constructor.name}.${k}`) && !only.includes(k) || k === "constructor" || Object.prototype.hasOwnProperty.call(o, k)) continue; const f = d.value as Function, key = `${o.constructor.name}.${k}`;
      try { o[k] = function (this: any, ...a: any[]) { if (!on) return f.apply(this, a); if (k === "writeBuffer") { const n = a[4] ?? (a[2].byteLength - (a[3] ?? 0)), bytes = ArrayBuffer.isView(a[2]) && a[4] !== undefined ? n * ((a[2] as any).BYTES_PER_ELEMENT ?? 1) : n, w = `write ${a[0].label || "?"} of ${a[0].size}`, e = total.get(w) ?? { t: 0, own: 0, n: 0 }; e.t += bytes / 1e6; e.n++; total.set(w, e); } const s = performance.now(); stack.push(0); try { return f.apply(this, a); } finally { const t = performance.now() - s, inner = stack.pop()!; if (stack.length) stack[stack.length - 1] += t; const e = total.get(key) ?? { t: 0, own: 0, n: 0 }; e.t += t; e.own += t - inner; e.n++; total.set(key, e); } }; } catch { /* frozen */ }
    }
    for (const k of Object.keys(o)) { let v; try { v = o[k]; } catch { continue; } if (v && typeof v === "object" && !Array.isArray(v)) wrap(v, `${name}.${k}`, depth + 1); }
  };
  for (const [k, v] of Object.entries(roots)) wrap(v, k, 0); let frames = 0; (globalThis as any).PROFILE = (go: boolean) => { on = go; }; void after;
  return () => { frames ||= 1; return [...total].sort((a, b) => b[1].own - a[1].own).filter(([k]) => !k.startsWith("write ")).slice(0, 70).map(([k, e]) => `${k.padEnd(52)} own ${e.own.toFixed(1)}  all ${e.t.toFixed(1)}  calls ${e.n}`).join("\n") + "\n" + [...total].filter(([k]) => k.startsWith("write ")).sort((a, b) => b[1].t - a[1].t).slice(0, 24).map(([k, e]) => `${k}: ${e.t.toFixed(2)} MB in ${e.n}`).join("\n"); };
}

/** What a frame has the graphics card make: calls and ms by the kind of thing, of the frame since the last question. For finding what a long frame waits for. */
export function made(device: any): () => string {
  const now = new Map<string, { n: number; t: number; size: number }>();
  for (const k of ["createBuffer", "createTexture", "createShaderModule", "createRenderPipeline", "createComputePipeline", "createBindGroup", "createBindGroupLayout", "createPipelineLayout", "createQuerySet"]) {
    const f = device[k]; if (typeof f !== "function") continue;
    device[k] = function (...a: any[]) { const t = performance.now(), r = f.apply(device, a), e = now.get(k) ?? { n: 0, t: 0, size: 0 }; e.n++; e.t += performance.now() - t; if (k === "createBuffer") { e.size += a[0].size; if (a[0].size > 2 ** 20) { const l = `${a[0].label || "buffer"} ${(a[0].size / 2 ** 20).toFixed(1)} MiB`; now.set(l, { n: (now.get(l)?.n ?? 0) + 1, t: 0, size: 0 }); } } now.set(k, e); return r; };
  }
  return () => { const r = [...now].map(([k, e]) => `${k} ×${e.n}${e.t > 0.5 ? ` ${e.t.toFixed(1)} ms` : ""}${e.size ? ` ${(e.size / 2 ** 20).toFixed(1)} MiB` : ""}`).join(", "); now.clear(); return r; };
}

/** One line of numbers for each frame, kept in memory and written when the way is over: what a frame of a flight was made of. For finding what makes a
 *  frame long, which means and maxima do not show. `begin` before the frame's work, `end` after it, `write` once. */
export function trace(town: any) {
  const device = town.renderer.backend.device, queue = device.queue, native = (globalThis as any).__native?.gpu, NAMES = ["f", "at", "took", "script", "clock", "movers", "lamps", "stream", "store", "render", "measure", "request", "install", "swap", "relieve", "compact", "writeMs", "writeMB", "poolMB", "writes", "submitMs", "submits", "makeMs", "buffers", "bufferMB", "groups", "pipelines", "textures", "changes", "near", "far", "missing", "squares", "loading", "queued", "behind", "pressure", "beside", "memory", "readMB", "unlit", "rays", "worst", "native", "calls"];
  /** Of a frame that took long: the native calls that took most of it, and the buffers most was written to. `NATIVE` is filled by film/native.js, if that ran before the program. */
  const calls = (globalThis as any).NATIVE as Record<string, { t: number; n: number }> | undefined, into = new Map<string, number>(), most: string[] = [], top = (l: [string, number][], unit: string) => l.sort((a, b) => b[1] - a[1]).slice(0, 5).filter(e => e[1] > 0.5).map(([k, v]) => `${k} ${v.toFixed(1)}${unit}`).join(", ");
  const rows: number[][] = [], sum: Record<string, number> = {}, add = (k: string, v: number) => { sum[k] = (sum[k] ?? 0) + v; };
  const time = (o: any, k: string, as: string, more?: (a: any[]) => void) => { const f = o[k]; if (typeof f !== "function") return; o[k] = function (this: any, ...a: any[]) { const t = performance.now(); try { return f.apply(this, a); } finally { add(as, performance.now() - t); more?.(a); } }; };
  time(queue, "writeBuffer", "writeMs", a => { const each = ArrayBuffer.isView(a[2]) && a[4] !== undefined ? (a[2] as any).BYTES_PER_ELEMENT ?? 1 : 1, mb = (a[4] ?? (a[2].byteLength - (a[3] ?? 0))) * each / 1e6; add("writeMB", mb); add("writes", 1); if (/virtual (vertices|triangles)/.test(a[0].label ?? "")) add("poolMB", mb); const to = `${a[0].label || "buffer"}/${(a[0].size / 1e6).toFixed(1)}`; into.set(to, (into.get(to) ?? 0) + mb); });
  time(queue, "submit", "submitMs", () => add("submits", 1));
  time(device, "createBuffer", "makeMs", a => { add("buffers", 1); add("bufferMB", a[0].size / 1e6); }); time(device, "createBindGroup", "makeMs", () => add("groups", 1)); time(device, "createTexture", "makeMs", () => add("textures", 1));
  for (const k of ["createRenderPipeline", "createComputePipeline", "createShaderModule"]) time(device, k, "makeMs", () => add("pipelines", 1));
  for (const k of ["measure", "request", "install", "swap", "relieve", "compact"]) time(town.store, k, k); town.laps ??= {}; void native;
  const laps: Record<string, number> = {}; let changes = 0, read = 0, start = 0;
  return {
    begin() { start = performance.now(); },
    end(f: number, at: number, took: number) {
      const s = town.store.stats, c = town.city.stats, now = town.laps, lap = (k: string) => { const v = (now[k] ?? 0) - (laps[k] ?? 0); laps[k] = now[k] ?? 0; return v; };
      Object.assign(sum, { f, at, took, script: performance.now() - start, changes: c.changes - changes, near: c.near, far: c.far, missing: c.missing + c.waiting, squares: c.squares, loading: s.loading, queued: s.queued, behind: s.behind, pressure: s.pressure, beside: s.beside, memory: s.memory, readMB: s.readMiB - read, unlit: c.unlit, rays: c.triangles / 1e6, worst: Math.min(999, s.worstPixels) }); for (const k of ["clock", "movers", "lamps", "stream", "store", "render"]) sum[k] = lap(k);
      if (calls) { const l = Object.entries(calls).map(([k, e]) => [k, e.t] as [string, number]); sum.native = l.reduce((a, e) => a + e[1], 0); sum.calls = Object.values(calls).reduce((a, e) => a + e.n, 0); if (sum.script > 28) most.push(`${f} at ${at.toFixed(1)}: ${sum.script.toFixed(0)} ms, native ${sum.native.toFixed(0)}: ${top(l, " ms")} | written ${top([...into], " MB")}`); for (const e of Object.values(calls)) e.t = e.n = 0; } into.clear();
      changes = c.changes; read = s.readMiB; rows.push(NAMES.map(k => Math.round((sum[k] ?? 0) * 100) / 100)); for (const k of Object.keys(sum)) sum[k] = 0;
    },
    write() { console.log(`[trace] ${JSON.stringify(NAMES)}`); for (let i = 0; i < rows.length; i += 50) console.log(`[trace] ${JSON.stringify(rows.slice(i, i + 50))}`); rows.length = 0; for (const l of most) console.log(`[most] ${l}`); },
  };
}

/** What calls of a few methods took, by who called whom: the mean of so many frames, ms and calls a frame. Cheap enough to leave the frame as long as it was.
 *  Frames whose script took longer than `long` ms are counted by themselves. */
export function tree(parts: [any, string, string, ((a: any[], self: any) => string)?][], long = 27) {
  type Node = { t: number; n: number; in: Map<string, Node> }; const make = (): Node => ({ t: 0, n: 0, in: new Map() }), usual = make(), slow = make(); let now = make(), at = now, frames = 0, longs = 0;
  for (const [o, k, name, more] of parts) { const f = o?.[k]; if (typeof f !== "function") { console.log(`tree: no ${name}`); continue; }
    o[k] = function (this: any, ...a: any[]) { const up = at, key = more ? `${name} ${more(a, this)}` : name; let e = up.in.get(key); if (!e) up.in.set(key, e = make()); at = e; const t = performance.now(); try { return f.apply(this, a); } finally { e.t += performance.now() - t; e.n++; at = up; } }; }
  const merge = (to: Node, from: Node) => { to.t += from.t; to.n += from.n; for (const [k, c] of from.in) { let e = to.in.get(k); if (!e) to.in.set(k, e = make()); merge(e, c); } };
  const lines = (e: Node, deep: number, frames: number): string[] => [...e.in].sort((a, b) => b[1].t - a[1].t).filter(([, c]) => c.t / frames > 0.04).flatMap(([k, c]) => [`${"  ".repeat(deep)}${(c.t / frames).toFixed(2)} ms ×${(c.n / frames).toFixed(1)} ${k}  own ${((c.t - [...c.in.values()].reduce((s, d) => s + d.t, 0)) / frames).toFixed(2)}`, ...lines(c, deep + 1, frames)]);
  return { frame() { let t = 0; for (const c of now.in.values()) t += c.t; if (!t) return; if (t > long) { longs++; merge(slow, now); } else { frames++; merge(usual, now); } now = at = make(); }, text: () => `${frames} frames\n${lines(usual, 0, frames || 1).join("\n")}\n${longs} frames longer than ${long} ms\n${lines(slow, 0, longs || 1).join("\n")}` };
}
