import { EMISSIVE, INDOOR, DINING, layer } from "../layers.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import type { ShopWindow } from "./merchandise.ts";
import { floorShade,type Footprint } from "./studio-plan.ts";
import { floorGrid } from "./floor-field.ts";

type Local = (u: number, depth: number, up: number) => V3;
type Finish = { floor: Look; side: Look; back: Look; top: Look };

// The probe grid cannot resolve the last few centimetres where ceiling,
// floor and two walls meet. Carry their short-range occlusion on the room
// vertices. The middle of a panel keeps its material and all direct light.
function lining(b: Builder, a: V3, c: V3, e: V3, m: Look, open: "start" | "end" | "bottom" | "top" | "none",
  floor?:{patches:Footprint[];x:number;d:number}) {
  const r = c.map((n,i) => n-a[i]), s = e.map((n,i) => n-a[i]);
  const W = Math.hypot(...r), H = Math.hypot(...s);
  if (W < 0.01 || H < 0.01) return;
  const nx = (r[1]*s[2]-r[2]*s[1])/(W*H);
  const ny = (r[2]*s[0]-r[0]*s[2])/(W*H);
  const nz = (r[0]*s[1]-r[1]*s[0])/(W*H);
  const offset = b.pos.length / 3, u = Math.min(0.25,0.28/W), v = Math.min(0.25,0.28/H);
  const X = [0,u,1-u,1], Y = [0,v,1-v,1];
  if(m.layer===DINING) {
    // The shadow of a chair narrows to a few centimetres on the floor.
    // Save resolution for that surface, leaving the room above coarser.
    const closeFloor=m.extra<64&&ny>.9;
    const spacing=m.extra>=64?(ny>.9?.088:ny<-.9?.33:.214):ny>.9?.019:ny<-.9?.27:.139;
    for(const [axis,size] of [[X,W],[Y,H]] as const) {
      const count=Math.min(closeFloor?336:202,Math.max(2,Math.ceil(size/spacing)));
      axis.length=0;
      for(let i=0;i<=count;i++)axis.push(i/count);
    }
    if (b.walkLighting && closeFloor && !floor) floorGrid(b, X.length, Y.length);
  }
  // Refine only under occupied work bays. A floor with no seats keeps
  // the regular 16 vertices. Use the same floor material, UVs and height.
  if(floor) {
    const add=(l:number[],size:number,q:number,r:number)=>{
      for(const k of [-.94,-.45,0,.45,.94]){
        const t=(q+k*r)/size;
        if(t>.001 && t<.999 && !l.some(a=>Math.abs(a-t)*size<.067))l.push(t);
      }
    };
    for(const p of floor.patches){
      add(X,W,p.x-floor.x,p.rx);
      add(Y,H,p.depth-floor.d,p.rz);
    }
    X.sort((a,b)=>a-b);Y.sort((a,b)=>a-b);
  }
  for (let j=0;j<Y.length;j++) for (let i=0;i<X.length;i++) {
    const x = X[i], y = Y[j];
    const edgeX = (i===0 && open!=="start") || (i===X.length-1 && open!=="end");
    const edgeY = (j===0 && open!=="bottom") || (j===Y.length-1 && open!=="top");
    const contact=floor ? floorShade(floor.patches,floor.x+x*W,floor.d+y*H) : 1;
    const shade = (edgeX ? 0.79 : 1) * (edgeY ? 0.79 : 1) * contact;
    const part = shade === 1 || m.layer===DINING ? m : { ...m, tint: m.tint.map(t=>Math.round(t*shade)) as V3 };
    const point = (k: number) => a[k]+x*r[k]+y*s[k];
    b.vertex(point(0),point(1),point(2),nx,ny,nz,part);
    if (i && j) {
      const k = offset + j*X.length + i;
      b.tri(k-X.length-1,k-X.length,k); b.tri(k-X.length-1,k,k-1);
    }
  }
}

/** Interior returns, skirting, a plenum rail and a recessed entrance mat.
 * Nothing projects across a shared wall or out onto the public pavement. */
export function shopLining(b: Builder, at: Local, a: number, c: number, d: number, D: number, h: number, m: Finish,
  window?: ShopWindow, patches?:Footprint[]) {
  lining(b,at(a,d,0),at(c,d,0),at(a,D,0),m.floor,"bottom",patches?.length?{patches,x:a,d}:undefined);
  lining(b,at(a,D,h),at(c,D,h),at(a,d,h),m.top,"top");
  const recess=window?.recess;
  if(recess) {
    lining(b,at(a,D,0),at(recess.left,D,0),at(a,D,h),m.back,"none");
    lining(b,at(recess.right,D,0),at(c,D,0),at(recess.right,D,h),m.back,"none");
    shopLining(b,at,recess.left,recess.right,D,recess.depth,h,m);
  } else lining(b,at(a,D,0),at(c,D,0),at(a,D,h),m.back,"none");
  lining(b,at(a,d,0),at(a,D,0),at(a,d,h),m.side,"start");
  lining(b,at(c,D,0),at(c,d,0),at(c,D,h),m.side,"end");
  const skirting = look(0x484542,INDOOR,0.61), joint = look(0x575955,INDOOR,0.72);
  for (const [x,z,Z] of [[a+0.014,d,D],[c-0.014,D,d]]) {
    for (const [l,r] of [[0,0.115],[h-0.083,h-0.02]])
      b.quad(at(x,z,l),at(x,Z,l),at(x,Z,r),at(x,z,r),skirting);
  }
  if (D < 1.32 || c-a < 1.05) return;
  const mat = window?.passage;
  if (mat) {
    const left = Math.max(a+0.07,mat[0]+0.06), right = Math.min(c-0.07,mat[1]-0.06);
    const end = Math.min(d+1.04,D-0.06);
    if (right-left>0.54) {
      const cloth = look(0x393b3d,layer.plaster,0.91);
      b.quad(at(left,d,0.012),at(right,d,0.012),at(right,end,0.012),at(left,end,0.012),skirting);
      b.quad(at(left+0.036,d+0.026,0.018),at(right-0.036,d+0.026,0.018),
        at(right-0.036,end-0.036,0.018),at(left+0.036,end-0.036,0.018),cloth);
    }
  }
  // Service panels break a long ceiling. Keep the joints flush behind
  // the lamps, and do not draw them through the glass transom.
  for (let x=a+1.18;x<c-0.12;x+=1.18)
    b.quad(at(x,D,h-0.009),at(x+0.012,D,h-0.009),at(x+0.012,d,h-0.009),at(x,d,h-0.009),joint);
  for (let z=d+1.18;z<D-0.12;z+=1.18)
    b.quad(at(a,z,h-0.008),at(c,z,h-0.008),at(c,z-0.012,h-0.008),at(a,z-0.012,h-0.008),joint);
}

/** Split the large luminous proxy into rows above the aisles. This leaves
 * a darker band next to the lintel and at the edge of the room. */
export function ceilingRows(b: Builder, at: Local, a: number, c: number, d: number, D: number, h: number,
  hue: number, power: number) {
  const width = c-a, n = Math.min(4,Math.max(1,Math.round(width/1.9)));
  const beam = width/n, edge = Math.min((D-d)*0.23,0.42);
  const front = d + edge, rear = D - edge;
  for (let i=0;i<n;i++) {
    const center = a+beam*(i+0.5), u = Math.min(0.5,beam*0.305);
    b.glows.quad(at(center-u,rear,h-0.067),at(center+u,rear,h-0.067),
      at(center+u,front,h-0.067),at(center-u,front,h-0.067),look(hue,EMISSIVE,0.5,power));
  }
}
