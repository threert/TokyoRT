// Axes of a shelf or cabinet seen from the street. +z is toward the
// pavement. The drawer or dial can project just short of the glass.
import { INDOOR, SIGN, layer } from "../layers.ts";
import { SPECIALTIES,labels,printUV,type PrintLabel } from "../shop-cards.ts";
import { DISPLAYS, inset, type Insert } from "../display-cards.ts";
import { look, type Builder, type V3, type Look } from "./build.ts";
import type { Plane } from "./text.ts";
export function counter(b:Builder,p:Plane){
  const {o,tx,tz,nx,nz}=p;
  const pt=(x:number,y:number,z:number):V3=>[o[0]+x*tx+z*nx,o[1]+y,o[2]+x*tz+z*nz];
  function box(l:number,r:number,a:number,t:number,z:number,Z:number,m:Look,bevel=0){
    if(r>l && t>a && Z>z)b.slab(o,tx,tz,l,r,a,t,z,Z,m,{bevel,skip:"b"});
  }
  function panel(x:number,y:number,w:number,h:number,z:number,m:Look,key?:Insert|PrintLabel){
    const label=key && Object.hasOwn(labels,key);
    const sheet=b.programs?.[label?SPECIALTIES:DISPLAYS],l=x-w*.5,r=x+w*.5,a=y-h*.5,t=y+h*.5;
    if(key && sheet!==undefined && Number.isInteger(sheet) && sheet>=0 && sheet<256){
      b.quad(pt(l,a,z),pt(r,a,z),pt(r,t,z),pt(l,t,z),look(0xffffff,SIGN,.39,m.extra/255),sheet,label?printUV(key as PrintLabel):inset(key as Insert));
    } else b.quad(pt(l,a,z),pt(r,a,z),pt(r,t,z),pt(l,t,z),m);
  }
  // A short tapered cylinder pointing out from the counter.
  function round(x:number,y:number,z:number,Z:number,a:number,r:number,side:Look,m:Look,n=10,key?:Insert){
    const sheet=b.programs?.[DISPLAYS], face=key && sheet!==undefined && Number.isInteger(sheet) && sheet>=0 && sheet<256 ? inset(key) : undefined;
    const point=(i:number,d:number,w:number)=>pt(x+Math.cos(i*Math.PI*2/n)*w,y+Math.sin(i*Math.PI*2/n)*w,d);
    const vertex=(u:number,v:number,P:V3)=>face?
      b.vertex(...P,nx,0,nz,look(0xffffff,SIGN,.36,.055),sheet,0,face[0]+(face[2]-face[0])*u,face[1]+(face[3]-face[1])*v)
      :b.vertex(...P,nx,0,nz,m);
    const mid=vertex(.5,.5,pt(x,y,Z));
    let last=vertex(1,.5,point(0,Z,r));
    for(let i=1;i<=n;i++){
      const angle=i*2*Math.PI/n, now=vertex(.5+.5*Math.cos(angle),.5+.5*Math.sin(angle),point(i,Z,r));
      if(z<Z)b.quad(point(i-1,z,a),point(i,z,a),point(i,Z,r),point(i-1,Z,r),side);
      b.tri(mid,last,now); last=now;
    }
  }
  return {pt,box,panel,round};
}
export const lacquer=look(0xeceae4,INDOOR,.32),caseBlack=look(0x212128,layer.paint,.33),
  aluminium=look(0xb3b8bd,layer.metal,.32,.59), card=look(0xfaf3e1,INDOOR,.47,.075);

// Rebase an individual item on the same floor, and turn it about y.
export function pedestal(p:Plane,u:number,y:number,z:number,yaw:number):Plane{
  const s=Math.sin(yaw),c=Math.cos(yaw);
  const tx=p.tx*c-p.nx*s,tz=p.tz*c-p.nz*s;
  return {tx,tz,nx:-tz,nz:tx,
    o:[p.o[0]+u*p.tx+z*p.nx,p.o[1]+y,p.o[2]+u*p.tz+z*p.nz]};
}
