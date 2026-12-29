// Dimensions and normal offsets in metres from a shop wall.
import { layer } from "../layers.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import { write, type Plane } from "./text.ts";
const metal=look(0x797f83,layer.metal,0.37,0.62), blue=look(0x173e68,layer.paint,0.54);

export const frame=(b: Builder,p: Plane) => {
  const {o,tx,tz,nx,nz}=p;
  const at=(u: number,y: number,d: number): V3 => [o[0]+u*tx+d*nx,o[1]+y,o[2]+u*tz+d*nz];
  const box=(a: number,c: number,l: number,h: number,d: number,e: number,m: Look,r=0,skip="b")=>
    b.slab(o,tx,tz,a,c,l,h,d,e,m,{bevel:r,skip});
  const rect=(a: number,c: number,l: number,h: number,d: number,m: Look,uv?:[number,number,number,number])=>
    b.quad(at(a,l,d),at(c,l,d),at(c,h,d),at(a,h,d),m,m.cavity,uv);
  const tube=(a: V3,c: V3,r: number,m=metal) => b.beam(at(...a),at(...c),r,r,m);
  const letters=(text: string,u: number,v: number,d: number,w: number,h: number,m=blue,font=3)=>
    write(b,{...p,o:at(0,0,d)},text,u,v,w,h,{font,look:m,raise:0});
  const obstacle=(a: number,c: number,d: number,e: number) => {
    // Used by the same pavement pass that keeps bicycles away from fences.
    for(const z of [d,(d+e)/2,e]){
      const l=at(a,0,z), r=at(c,0,z);
      b.fences.push([l[0],l[2],r[0],r[2]]);
    }
  };
  return {b,p,at,box,rect,tube,letters,obstacle};
};
