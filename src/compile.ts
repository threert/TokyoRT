// A browser makes a pipeline for a material when it is first drawn, and the page waits: up to a second for each on Windows, half
// a minute until the city stands. Here those of the large materials are made on the browser's own threads, all at a time. What is
// drawn with one that is not there yet is left out of the picture until it is. Small ones, of which much is drawn once and kept
// (pictures' smaller sizes, the sky's light), are waited for as ever.
type Later = { label: string; real?: GPURenderPipeline };
const LARGE = /^renderPipeline_(Mesh(Standard|Physical)NodeMaterial|flow)/;
/** `pending`: how many are being made. */
export function compileAside(device: GPUDevice): { pending: number } {
  const state = { pending: 0 }, at_once = device.createRenderPipeline.bind(device);
  device.createRenderPipeline = d => {
    if (!LARGE.test(d.label ?? "")) return at_once(d);
    const l: Later = { label: d.label! }; state.pending++;
    void device.createRenderPipelineAsync(d).then(p => { l.real = p; }, e => console.error(`${l.label}: ${e?.message ?? e}`)).finally(() => { state.pending--; });
    return l as unknown as GPURenderPipeline;
  };
  const pass = GPURenderPassEncoder.prototype as any; if (pass.waits !== undefined) return state; pass.waits = false;
  const { setPipeline } = pass; pass.setPipeline = function (p: Later | GPURenderPipeline) { const real = p instanceof GPURenderPipeline ? p : p.real; if (this.waits !== !real) this.waits = !real; if (real) setPipeline.call(this, real); };
  for (const k of ["draw", "drawIndexed", "drawIndirect", "drawIndexedIndirect", "multiDrawIndirect", "multiDrawIndexedIndirect"]) { const f = pass[k]; if (f) pass[k] = function (...a: unknown[]) { if (!this.waits) f.apply(this, a); }; }
  return state;
}
