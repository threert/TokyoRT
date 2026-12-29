import type { MeshData } from "@threert/three/virtual";
import { buildDag, buildVirtualMesh } from "@threert/three/virtual/build";
import { DINING } from "../layers.ts";

const weights = { normal: .01, surf: .12, paint: .09, uv: .02 };

/** The surrounding block still stops at 4 mm. Only the self-contained
 * display needs the finer cut (curved plates, lettering, silhouettes).
 * Cut the ordinary mesh before sharing its stream with the display,
 * so loading a price label does not load submillimetre detail on roofs.
 * The ranges are disjoint triangle runs, not arbitrary surface patches. */
export function closeDetail(m: MeshData, ranges: readonly [number, number][], name: string,
  levels: number | undefined, floor: number) {
  if (!ranges.length || levels === 0) return buildVirtualMesh(m, { name, levels, finest: floor, weights });
  const selected = ranges.reduce((n, [a,b]) => n + b - a, 0);
  if (selected === m.index.length) return buildVirtualMesh(m, { name, levels, finest: .00065, weights });
  const other = new Uint32Array(m.index.length - selected);
  let out = 0, prev = 0;
  for (const [a,b] of ranges) {
    if (a < prev || b <= a || a % 3 || b % 3 || b > m.index.length) throw new Error("Invalid display run");
    other.set(m.index.subarray(prev,a),out);
    out += a - prev;
    prev = b;
  }
  other.set(m.index.subarray(prev),out);
  // On the dining floor UV stores light, including the last centimetres
  // of penumbra around a chair foot. Give that signal extra weight in
  // this preliminary cut only. Copy the original UVs into the stream.
  let cost=m.uv;
  if(m.uv&&m.surf&&m.paint){
    for(let s=0;s<m.surf.length;s+=4){
      if(m.surf[s+3]!==DINING||m.paint[s+3]<128||m.paint[s+3]>=192)continue;
      if(cost===m.uv)cost=m.uv.slice();
      cost![s/2]*=8;
      cost![s/2+1]*=8;
    }
  }
  const { source, clusters, position, normal } = buildDag({...m, uv:cost, index: other}, { weights });
  const epsilon = Math.fround(floor);
  const cut = clusters.filter(c => c.error <= epsilon && epsilon < c.parentError);
  const count = cut.reduce((n,c) => n + c.triangles.length, 0);
  const index = new Uint32Array(count + selected);
  const ids = new Uint32Array(source.length), tray = new Uint32Array(m.position.length/3);
  const max = Math.min(index.length, ids.length + tray.length);
  const xyz = new Float32Array(max*3), nor = new Float32Array(max*3),
    uv = new Float32Array(max*2), surf = new Uint8Array(max*4), paint = new Uint8Array(max*4);
  let i = 0, n = 0;
  // The simplifier creates new normals at a crease. Only material and
  // texture coordinates come from the corresponding source vertex.
  function put(id:number, display:boolean) {
    const used = display ? tray : ids;
    if (!used[id]) {
      const s = display ? id : source[id], P = display ? m.position : position, N = display ? m.normal : normal;
      for (let k=0; k<3; k++) { xyz[3*n+k]=P[3*id+k]; nor[3*n+k]=N[3*id+k]; }
      for (let k=0; k<2; k++) uv[2*n+k]=m.uv?.[2*s+k] ?? 0;
      for (let k=0; k<4; k++) { surf[4*n+k]=m.surf?.[4*s+k] ?? 255; paint[4*n+k]=m.paint?.[4*s+k] ?? 255; }
      used[id]=++n;
    }
    index[i++]=used[id]-1;
  }
  for (const c of cut) for (const id of c.triangles) put(id,false);
  for (const [a,b] of ranges) for (let j=a; j<b; j++) put(m.index[j],true);
  const mesh={ position:xyz.subarray(0,3*n), normal:nor.subarray(0,3*n), uv:uv.subarray(0,2*n),
    surf:surf.subarray(0,4*n), paint:paint.subarray(0,4*n), index };
  return buildVirtualMesh(mesh,{ name, levels, finest: .00065, weights });
}
