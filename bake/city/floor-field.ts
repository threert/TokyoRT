// A narrow chair leg is easily lost in the first few mesh cuts.
// Integrate the light at the original sample positions. Stream that
// field independently and leave a much coarser fallback on the mesh.
import type { MeshData } from "@threert/three/virtual";
import { DINING } from "../layers.ts";
import { FLOOR_LIMIT, type FloorPixels } from "../../src/street-format.ts";
import type { Builder } from "./build.ts";

type Grid = { index: number; vertex: number; columns: number; rows: number };
const layouts = new WeakMap<Builder, Grid[]>();

/** Only regular rectangular panels. Patch grids in other shops can have
 * nonuniform spacing and are left to their original vertex lighting. */
export function floorGrid(b: Builder, columns: number, rows: number) {
  if (columns < 5 || rows < 5 || columns > FLOOR_LIMIT || rows > FLOOR_LIMIT) return;
  const list = layouts.get(b) ?? [];
  list.push({ index: b.idx.length, vertex: b.pos.length / 3, columns, rows });
  layouts.set(b, list);
}

function capture(m: MeshData, { index, vertex, columns, rows }: Grid): FloorPixels | undefined {
  const { position: p, surf, paint, uv } = m;
  if (!surf || !paint || !uv || m.index[index] !== vertex) return;
  const a = vertex * 3, b = a + (columns-1)*3, c = a + (rows-1)*columns*3;
  const x = p[a], y = p[a+1], z = p[a+2];
  const ux = p[b]-x, uz = p[b+2]-z, vx = p[c]-x, vz = p[c+2]-z;
  const det = ux*vz - uz*vx;
  if (!Number.isFinite(det) || Math.abs(det) < .01) return;
  const rgba = new Uint8Array(4*columns*rows);
  for (let j=0; j<rows; j++) for (let i=0; i<columns; i++) {
    const k = j*columns+i, s = vertex+k, q = s*4;
    if (surf[q+3] !== DINING || paint[q+3] < 128 || paint[q+3] >= 192) return;
    const u = i/(columns-1), v = j/(rows-1);
    if (Math.abs(p[s*3]-x-u*ux-v*vx) > .0001 || Math.abs(p[s*3+1]-y) > .0001 ||
        Math.abs(p[s*3+2]-z-u*uz-v*vz) > .0001) return;
    // Square-root encoding for direct irradiance and the diffuse return.
    // Visibility and access to the opening vary linearly.
    rgba[4*k] = Math.round(255*Math.min(1, Math.max(0, uv[s*2])));
    rgba[4*k+1] = Math.round(255*Math.min(1, Math.max(0, uv[s*2+1])));
    rgba[4*k+2] = paint[q+1];
    rgba[4*k+3] = paint[q+2];
  }
  softenReturn(rgba,columns,rows);
  return { x, y, z, ux, uz, vx, vz, columns, rows, rgba };
}

// Sample directions turn between neighbours to avoid repeating an
// image of a bright reflector. Average the resulting variance over a
// few centimetres, in linear light, stopping at occlusion boundaries.
// No filtering of the actual lamp disk or of contact visibility.
function softenReturn(rgba: Uint8Array, w: number, h: number) {
  const count=w*h, tmp=new Float32Array(2*count);
  const kernel=Array.from({length:9},(_,i)=>Math.exp(-i*i/18));
  const range=Array.from({length:256},(_,i)=>Math.exp(-i*i/(2*26*26)));
  for (const vertical of [false,true]) {
    const step=vertical?w:1,n=vertical?h:w;
    for (let i=0;i<count;i++) {
      const k=vertical?Math.floor(i/w):i%w,open=rgba[4*i+1];
      let sum=0,sky=0,returning=0;
      for (let j=Math.max(-8,-k);j<=Math.min(8,n-1-k);j++) {
        const p=i+j*step,q=4*p;
        const weight=kernel[Math.abs(j)]*range[Math.abs(open-rgba[q+1])];
        sum+=weight;
        sky+=weight*(vertical?tmp[2*p]:rgba[q+2]);
        returning+=weight*(vertical?tmp[2*p+1]:rgba[q+3]**2);
      }
      if(vertical) {
        rgba[i*4+2]=Math.round(sky/sum);
        rgba[i*4+3]=Math.round(Math.sqrt(returning/sum));
      } else {
        tmp[i*2]=sky/sum;
        tmp[i*2+1]=returning/sum;
      }
    }
  }
}

const stride = 4;
/** Rebuild the near index only. The builder keeps its room runs, ground
 * samples and complete triangle list for the ordinary far mesh. */
export function floorFields(b: Builder, m: MeshData) {
  const grids = layouts.get(b);
  const floors: FloorPixels[] = [];
  if (!grids) return { mesh: m, detail: b.smallShadows, floors };
  const next = new Uint32Array(m.index.length);
  let offset=0, read=0;
  const detail = b.smallShadows.map(([a,b]): [number, number] => [a,b]);
  for (const g of grids) {
    const { index, vertex, columns: w, rows: h } = g;
    const end = index+6*(w-1)*(h-1);
    if (index < read || end > m.index.length || b.smallShadows.some(([a,b]) => a < end && b > index)) continue;
    const field = capture(m,g);
    if (!field) continue;
    floors.push(field);
    next.set(m.index.subarray(read,index),offset);
    offset += index-read;
    read = end;
    const start = offset;
    for (let j=0; j<h-1; j+=stride) for (let i=0; i<w-1; i+=stride) {
      const a=vertex+j*w+i, dx=Math.min(stride,w-1-i), dy=w*Math.min(stride,h-1-j);
      next[offset++]=a; next[offset++]=a+dx; next[offset++]=a+dx+dy;
      next[offset++]=a; next[offset++]=a+dx+dy; next[offset++]=a+dy;
    }
    const drop = end-index-(offset-start);
    for (let k=0; k<detail.length; k++) if(b.smallShadows[k][0]>=end) {
      detail[k][0]-=drop;
      detail[k][1]-=drop;
    }
  }
  if (!floors.length) return { mesh: m, detail: b.smallShadows, floors };
  next.set(m.index.subarray(read),offset);
  const mesh = { ...m, index: next.subarray(0,offset+m.index.length-read) };
  return { mesh, detail, floors };
}
