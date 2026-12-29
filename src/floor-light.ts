import * as THREE from "three/webgpu";
import { abs, cameraPosition, clamp, dot, float, If, length, mix, smoothstep, texture, uniform, uniformArray, vec2, vec4 } from "three/tsl";
import type { ReadRange } from "@threert/three/streaming";
import { walkingFeet } from "./footprints.ts";
import { FLOOR_LIMIT, type CellRecord, type FloorGrid, type FloorPixels } from "./street-format.ts";

const width = FLOOR_LIMIT*2, reach = 16;
// All coordinates below are world metres except for distances in the
// map, which run from sample centre to sample centre, never to a border.
export function axesOf(f: FloorGrid) {
  const { ux, uz, vx, vz, rows, columns } = f;
  const det = ux*vz-uz*vx;
  if (!Number.isInteger(rows) || !Number.isInteger(columns) || rows<2 || columns<2 ||
      rows>FLOOR_LIMIT || columns>FLOOR_LIMIT || ![f.x, f.y, f.z, det].every(Number.isFinite) ||
      (f.grade!==undefined && (!Array.isArray(f.grade) || f.grade.length!==2 || !f.grade.every(Number.isFinite))) ||
      Math.abs(det)<.01) throw new Error("Invalid dining floor grid");
  return [vz/det,-vx/det,-uz/det,ux/det] as const;
}

/** The mesh already carries a lower-resolution copy. A missing or
 * truncated optional page must never stop a cell or its other rooms
 * from being drawn. Keep byte offsets local until the bounds check. */
export async function readFloors(side: CellRecord["side"], start: number, read: ReadRange,
  origin: { x: number; z: number }): Promise<FloorPixels[]> {
  if (!Array.isArray(side.floors)) return [];
  const pages = await Promise.allSettled(side.floors.map(async ({offset,...grid}) => {
    axesOf(grid);
    const bytes = grid.rows*grid.columns*4;
    if (!Number.isSafeInteger(offset) || offset < start || offset+bytes > side.bytes ||
        !Number.isSafeInteger(side.offset+offset+bytes)) throw new Error("Floor outside its cell");
    const rgba = await read(side.offset+offset,bytes);
    if (rgba.byteLength !== bytes) throw new Error("Truncated dining floor grid");
    return { ...grid, x: grid.x+origin.x, z: grid.z+origin.z, rgba: rgba.slice() };
  }));
  return pages.flatMap(p=>p.status==="fulfilled"?[p.value]:[]);
}

export function proximity(f: FloorGrid, eye: THREE.Vector3) {
  const [s,t,u,v]=axesOf(f);
  const x=eye.x-f.x,z=eye.z-f.z;
  const a=Math.max(0,Math.min(1,x*s+z*t)),b=Math.max(0,Math.min(1,x*u+z*v));
  const y=f.y+(f.grade?f.grade[0]*a+f.grade[1]*b:0);
  return Math.hypot(x-f.ux*a-f.vx*b,eye.y-y,z-f.uz*a-f.vz*b);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;
const slot = (i: number) => ({
  left: (i%2)*FLOOR_LIMIT, top: (i>>1)*FLOOR_LIMIT,
  origin: uniform(new THREE.Vector4(0,0,0,0)),
  axes: uniform(new THREE.Vector4()),
  region: uniform(new THREE.Vector4()),
  grade: uniform(new THREE.Vector2()),
  floor: undefined as FloorPixels | undefined,
});

/** Four nearby rooms share one linear 4 MiB texture. A slot persists
 * while its owner is in range. When a room unloads, clearing the valid
 * bit is sufficient. Other and distant rooms use vertex lighting. */
export class FloorLights {
  // Moving contacts have their own buffer. They never go into a room grid.
  readonly soles = uniformArray(Array.from({ length: walkingFeet.limit*2 }, () => new THREE.Vector4()), "vec4");
  readonly walking = uniform(0, "int");

  readonly slots = [slot(0),slot(1),slot(2),slot(3)];
  readonly data = new Uint8Array(width*width*4);
  readonly map = new THREE.DataTexture(this.data,width,width);

  constructor() {
    this.map.minFilter=this.map.magFilter=THREE.LinearFilter;
    this.map.generateMipmaps=false;
    this.map.needsUpdate=true;
  }

  update(candidates: Iterable<FloorPixels>, eye: THREE.Vector3) {
    const choices: { floor: FloorPixels; distance: number }[] = [];
    for(const floor of candidates) {
      const d=proximity(floor,eye);
      if(d>(floor.grade?11:reach))continue;
      // Leave a margin where two doorways compete for the last slot.
      // Keep the larger room if it competes with a wheel near a doorway.
      const distance=d+(floor.grade?2:0)-(this.slots.some(s=>s.floor===floor) ? .8 : 0);
      choices.push({floor,distance});
    }
    choices.sort((a,b)=>a.distance-b.distance);
    const live=new Set(choices.slice(0,this.slots.length).map(p=>p.floor));
    for(const s of this.slots) {
      if(s.floor && live.delete(s.floor)) continue;
      s.floor=undefined;
      s.origin.value.w=0;
    }
    let changed=false;
    for(const f of live) {
      const s=this.slots.find(e=>!e.floor)!;
      const {columns:w,rows:h,rgba}=f;
      if(rgba.byteLength!==w*h*4)throw new Error("Truncated dining floor grid");
      for(let j=0;j<h;j++)this.data.set(rgba.subarray(j*w*4,(j+1)*w*4),((s.top+j)*width+s.left)*4);
      s.origin.value.set(f.x,f.y,f.z,f.grade?2:1);
      s.grade.value.set(...(f.grade??[0,0] as const));
      s.axes.value.set(...axesOf(f));
      s.region.value.set((s.left+.5)/width,(s.top+.5)/width,(w-1)/width,(h-1)/width);
      s.floor=f;
      changed=true;
    }
    if(changed)this.map.needsUpdate=true;
  }

  contact(p:N,base:N,ao:N,glow:N) {
    const near:N=length(cameraPosition.sub(p));
    If(near.lessThan(10),()=>{
      const open:N=float(1).toVar();
      for(const s of this.slots){
        const o:N=s.origin,axes:N=s.axes,rect:N=s.region;
        const local:N=p.xz.sub(o.xz);
        const uv:N=vec2(dot(local,axes.xy),dot(local,axes.zw));
        const inside:N=abs(uv.sub(.5));
        const dy:N=abs(p.y.sub(o.y).sub(dot(uv,s.grade)));
        If(o.w.equal(2).and(dy.lessThan(.065))
          .and(inside.x.lessThan(.5)).and(inside.y.lessThan(.5)),()=>{
          const patch:N=texture(this.map,rect.xy.add(uv.mul(rect.zw))).level(float(0));
          const visible:N=patch.x.mul(.71).add(patch.y.mul(.29));
          open.assign(open.min(mix(visible,float(1),smoothstep(.022,.065,dy))));
        });
      }
      const access:N=mix(open,float(1),smoothstep(5,10,near));
      ao.mulAssign(access);
      base.mulAssign(access.mul(.74).add(.26));
      glow.mulAssign(access);
    });
  }

  /** Keep directional transfer and ambient access independent of the
   * coarse mesh cut. Only the narrow band close to the viewer uses a
   * texture fetch. Its contents are coefficients, never a final colour. */
  apply(p: N, values: N) {
    const d:N=length(cameraPosition.sub(p));
    If(d.lessThan(14),()=>{
      const hit:N=vec4(0).toVar();
      for(const s of this.slots) {
        const o:N=s.origin, axes:N=s.axes, rect:N=s.region;
        const local:N=p.xz.sub(o.xz);
        const uv:N=vec2(dot(local,axes.xy),dot(local,axes.zw));
        const inside:N=abs(uv.sub(.5));
        If(o.w.equal(1).and(abs(p.y.sub(o.y)).lessThan(.012))
          .and(inside.x.lessThanEqual(.50001)).and(inside.y.lessThanEqual(.50001)),()=>{
          hit.assign(vec4(rect.xy.add(clamp(uv,0,1).mul(rect.zw)),float(1),float(0)));
        });
      }
      If(hit.z.greaterThan(0),()=>{
        const field:N=texture(this.map,hit.xy).level(float(0));
        values.assign(mix(field,values,smoothstep(8,14,d)));
      });
    });
  }
}
