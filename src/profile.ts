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
