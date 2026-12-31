import { createDecoded, cut, decodeStep, UV_RANGE, VERTEX_BYTES, type MeshRecord } from "@threert/three/virtual";
import { slicePrefix } from "@threert/three/virtual/slice-build";

// A folded blade in bake/kit/trees.ts has a base, a tip and two corners on
// each side. Check the order of the four triangles in the cut, then map
// those vertices back to their positions in the source archive.
const fan = [0, 1, 2, 0, 2, 3, 0, 4, 1, 0, 5, 4];
const points = [[0.5, 0.02], [0.5, 0.98], [0.02, 0.75], [0.02, 0.16], [0.98, 0.75], [0.98, 0.16]];

/** Label the fixed Web cut, before slicing and compression. Leave any other
 * topology or artist-supplied UVs alone. The native archive is read-only. */
export function sprigUVs(mesh: MeshRecord, source: Uint8Array, error: number) {
  const { steps, bytes } = slicePrefix(mesh, error);
  const decoded = createDecoded(mesh, steps);
  const offsets = new Uint32Array(mesh.steps[steps - 1].vertices);
  let first = 0;
  for (let i = 0; i < steps; i++) {
    const s = mesh.steps[i];
    decodeStep(mesh, i, source.subarray(s.offset, s.offset + s.bytes), decoded);
    for (let v = first; v < s.vertices; v++) offsets[v] = s.offset + (v - first) * VERTEX_BYTES;
    first = s.vertices;
  }
  const { index, vertices } = cut(decoded, Math.max(error, mesh.steps[steps - 1].error));
  if (!index.length || index.length % 12 || vertices.length * 2 !== index.length) return;
  const data = Uint8Array.from(source.subarray(0, bytes)), view = new DataView(data.buffer);
  for (let i = 0; i < index.length; i += 12) {
    const base = i / 2;
    for (let j = 0; j < 12; j++) if (index[i + j] !== base + fan[j]) return;
    const tile = Math.imul(base / 6 + 7, 0x9e3779b1) >>> 30;
    for (let j = 0; j < 6; j++) {
      // The two signed UV components follow position and oct-normal.
      const at = offsets[vertices[base + j]] + 16;
      if (view.getUint32(at, true)) return;
      const [u, v] = points[j];
      view.setInt16(at, Math.round(((tile & 1) + u) * 0.5 * 32767 / UV_RANGE), true);
      view.setInt16(at + 2, Math.round(((tile >> 1) + v) * 0.5 * 32767 / UV_RANGE), true);
    }
  }
  return data;
}
