import { SIGN, layer } from "../layers.ts";
import { STOCK, paperUV, type Card } from "../retail-cards.ts";
import { look, type Builder, type V3 } from "./build.ts";
import { Dice } from "./data.ts";
import type { Plane } from "./text.ts";

export type Surface = (x: number, y: number) => V3;
export function hasPrint(b: Builder) {
  const page = b.programs?.[STOCK];
  return page !== undefined && Number.isInteger(page) && page >= 0 && page < 256;
}

/** A single quad in the room's own mesh. Cards that share a layer get
 * the same draw, whether mounted on a glass door, shelf or light box. */
export function paper(b: Builder, front: Surface, key: Card, x: number, y: number, w: number, h: number, glow=0) {
  if (!hasPrint(b) || w < 0.01 || h < 0.01) return;
  const l=x-w/2, r=x+w/2, a=y-h/2, t=y+h/2;
  b.quad(front(l,a),front(r,a),front(r,t),front(l,t),look(0xffffff,SIGN,0.45,glow),b.programs![STOCK],paperUV(key));
}

/** Local to the sliding leaves of door.auto. The red patches supplied by
 * the base kit sit 27 mm behind the origin. The large instruction covers
 * the patch, and the pinch warning sits at each pocket, not at the seam. */
export function doorDecals(b: Builder, p: Plane, x: number, y: number, z: number, sx=1, sy=1) {
  if (!hasPrint(b)) return;
  const {o,tx,tz,nx,nz}=p, px=o[0]+x*tx+z*nx, pz=o[2]+x*tz+z*nz;
  const d = new Dice(px,pz,o[1]+y,634), cool=d.chance(0.38), dots=d.chance(0.37);
  const at: Surface = (u,v) => [px+u*tx*sx-0.021*nx,o[1]+y+v*sy,pz+u*tz*sx-0.021*nz];
  const silver = look(0xbec3c1,layer.paint,0.62);
  b.inside(()=>{
    for (const s of [-1,1]) {
      paper(b,at,cool ? s<0 ? "blueL":"blueR" : s<0 ? "redL":"redR",s*0.30,1.25,0.202,0.086);
      paper(b,at,"hands",s*0.831,1.49,0.101,0.089);
      if (dots) for (let i=0;i<6;i++) {
        const u=s*(0.089+i*0.146);
        b.quad(at(u-0.023,0.866),at(u+0.023,0.866),at(u+0.023,0.882),at(u-0.023,0.882),silver);
      }
    }
  });
}
