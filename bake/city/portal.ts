// Related doors, wall panels and window cases are fabricated together
// even when the underlying survey divides the premises at a column.
import { EMISSIVE,INDOOR,layer } from "../layers.ts";
import { look,type Builder } from "./build.ts";
import { write,type Plane } from "./text.ts";
import type { Tenant } from "./tenants.ts";

export type Finish={frame:number;side:number;ink:number;cloth:number;lining:number;edge:number;font:number;variant:number};
const palette:Finish[]=[
  {frame:0x352e2a,side:0x594c40,ink:0xffefd4,cloth:0x392723,lining:0xddcbae,edge:0xb48d52,font:5,variant:0},
  {frame:0x242528,side:0x4a4846,ink:0xf8ede2,cloth:0x443f39,lining:0xdcd9d2,edge:0xa29988,font:3,variant:1},
  {frame:0x434334,side:0x5b5548,ink:0xf9f3d4,cloth:0x343c35,lining:0xd7cfbc,edge:0xb99c6f,font:6,variant:2},
  {frame:0x292e37,side:0x43464b,ink:0xfff8ee,cloth:0x2c3742,lining:0xc8ced2,edge:0x998d82,font:1,variant:3}
];
export function storeFinish(name:string,kind?:Tenant):Finish|undefined {
  if(kind!=="clothes"&&kind!=="shoes"&&kind!=="jewels"&&kind!=="optics"&&kind!=="watches")return;
  let seed=61;
  for(const c of name.normalize("NFKC").toUpperCase())seed=Math.imul(31,seed)+c.charCodeAt(0)>>>0;
  if(kind==="jewels")return {...palette[0],frame:0x263c34,side:0x375045,cloth:0x12352e,lining:0xe4d8c0,edge:0xbf9e62,variant:seed%3};
  if(kind==="watches")return {...palette[3],font:5};
  if(kind==="optics")return {...palette[1],side:0x5f635e};
  if(kind==="shoes")return palette[3];
  return palette[seed%4];
}

export function storeTitle(b:Builder,p:Plane,y:number,w:number,h:number,text:string,s:Finish){
  const metal=look(s.edge,layer.metal,.35,.61),wall=look(s.frame,layer.metal,.51,.31);
  const a=y-h*.5,t=y+h*.5,l=-w*.5,r=w*.5;
  b.slab(p.o,p.tx,p.tz,l,r,a,t,-.025,.117,wall,{bevel:.009});
  for(const v of [a+.018,t-.027])
    b.slab(p.o,p.tx,p.tz,l+.019,r-.019,v,v+.009,.115,.124,metal);
  // Edge-lit letters on separate studs, with a removable border rail.
  write(b,{...p,o:[p.o[0]+p.nx*.124,0,p.o[2]+p.nz*.124]},text,0,y,w*.875,h*.56,
    {font:s.font,look:look(s.ink,EMISSIVE,.38,.46),raise:.026});
}
export function fitPortal(b:Builder,p:Plane,s:Finish,u:number,v:number,top:number,head:number){
  const metal=look(s.edge,layer.metal,.37,.61),wall=look(s.frame,layer.metal,.46,.42);
  const seam=look(0x282722,layer.paint,.67),strip=look(0xffedc8,EMISSIVE,.41,.42);
  const box=(l:number,r:number,y:number,Y:number,d:number,D:number,m:typeof metal,e=.002)=>{
    if(r-l>.002&&Y-y>.002)b.slab(p.o,p.tx,p.tz,l,r,y,Y,d,D,m,{bevel:e});
  };
  const h=top+.041,H=Math.max(h+.071,head);
  box(u-.081,v+.077,h,H,-.015,.089,wall,.006);
  box(u-.081,v+.077,h+.019,h+.036,.087,.1,metal);
  box(u+.016,v-.016,top-.021,top,.051,.101,strip);
  for(const [x,d] of [[u,1],[v,-1]]){
    // Door posts turn back into the recess. Do not narrow the opening.
    box(x-.027,x+.027,.087,h,-.16,.096,wall,.005);
    box(x-.014,x+.014,.106,h-.027,.095,.104,metal);
    box(x-.031,x+.031,.025,.177,.012,.101,seam);
    const t=x-d*.055;
    box(t-.023,t+.023,.045,h,-.007,.086,look(s.side,layer.metal,.48,.38));
    for(let v=.179;v<h;v+=.81)box(t-.024,t+.024,v,v+.007,.084,.09,seam);
  }
}
export function boutiqueFinish(s:Finish){
  return {floor:look(s.lining,layer.granite,.42),side:look(s.lining,INDOOR,.58),
    back:look(s.side,INDOOR,.62),top:look(0xe6dfd3,INDOOR,.72)};
}
