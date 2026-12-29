// On a commercial foot street the customers arrive along, not across,
// the facade. Put lift tenants on a double-sided sign over the passage,
// and repeat the very same names on a reader board next to the door.
import { DIRECTORY, directoryPages, perPage, panelUV, type Label } from "../arcade-cards.ts";
import { layer, SIGN } from "../layers.ts";
import { look, type Builder, type V3 } from "./build.ts";
import { Dice, type City } from "./data.ts";
import type { Facet } from "./mass.ts";
import { mark, type Marks } from "./foot.ts";
import { write } from "./text.ts";

type Span = [number, number, number, number];
export type Stair = { u:number; y:number; top:number; sy:number };
interface Place {
  stairs?: Stair[];
  id: number; kind: string; levels: number[]; first: number; left: number; right: number;
  stand: number; signs: Span[]; used: Span[]; spots: Marks;
  ground: (u: number, half: number) => number;
  clear: (u0: number,u1: number,y0: number,y1: number) => boolean;
  free: (u: number,y: number) => number;
  fits: (a: number,z: number,l: number,h: number) => boolean;
}
interface Lease { id: number; floor: number }
const edge=look(0x454348,layer.metal,0.46,0.47), steel=look(0x949392,layer.metal,0.48,0.62);
const dark=look(0x181a20,layer.paint,0.51), pale=look(0xfaf1dc,layer.paint,0.51);
export function upperFloors(d: Dice, n: number, shop: boolean): Lease[] {
  const limit=Math.min(9,n,2+d.int(4)), result: Lease[]=[];
  for (let floor=2;floor<=limit;floor++) {
    // Office and retail buildings let space to different businesses.
    const page=d.chance(shop ? .34 : .76)?1:0;
    let id=page*perPage+d.int(perPage);
    while (result.some(t=>t.id===id)) id=page*perPage+(id+1)%perPage;
    result.push({floor,id});
  }
  return result;
}
type Panel = (u:number,v:number)=>V3;
function print(b: Builder, p: Panel, lease: Lease, type: Label, a:number,z:number,l:number,h:number, glow:number, light=false) {
  const page=Math.floor(lease.id/perPage), index=type==="floor"?lease.floor-2+(light?8:0):lease.id%perPage;
  b.quad(p(a,l),p(z,l),p(z,h),p(a,h),look(0xffffff,SIGN,.39,glow),b.programs![DIRECTORY+page],panelUV(type,index));
}
export function arcade(b: Builder, city: City, f: Facet, o: Place) {
  const {tx,tz,nx,nz,w}=f;
  if (w<3.3 || w>23 || f.curved || f.blind || f.street<.3 || o.levels.length<3) return;
  if (!["zakkyo","ribbon","glass","office"].includes(o.kind)) return;
  const point=(u:number,r=0):[number,number]=>[f.x+tx*u+nx*r,f.z+tz*u+nz*r];
  if (!city.promenades.frontage(...point(w*.5),nx,nz)) return;
  for (let i=0;i<directoryPages;i++) {
    const v=b.programs?.[DIRECTORY+i];
    if (v===undefined || !Number.isInteger(v) || v<0 || v>255) return;
  }
  const d=new Dice(o.id,f.x,f.z,717), left=o.left+.31, right=w-o.right-.31;
  if (right<left+.75 || (o.kind!=="zakkyo" && !d.chance(w<10?.9:.74))) return;
  const doors: number[]=[];
  for (let i=o.first;i<b.placed.length;i++) {
    const p=b.placed[i];
    if (!p.piece.startsWith("door.") || p.y>o.levels[0]+1) continue;
    const dx=p.x+b.ox-f.x,dz=p.z+b.oz-f.z, u=dx*tx+dz*tz;
    if (u>0 && u<w && Math.abs(dx*nx+dz*nz)<1.4) doors.push(u);
  }
  // The two visible sides of a corner building refer to the same leases.
  const leases=upperFloors(new Dice(o.id,718),o.levels.length-1,o.kind==="zakkyo" || o.kind==="ribbon");
  const width=d.range(.68,.92), half=d.range(.081,.114), gap=Math.max(.24,o.stand+.15);
  const height=d.range(2.32,3.04), h=Math.min(height,(f.y1-Math.max(f.y0+3.3,o.levels[1]-.35)-.28)/leases.length);
  if (h<1.78 || !leases.length) return;
  const low=Math.max(f.y0+3.3,o.levels[1]-.35)+d.range(.04,.17), high=low+leases.length*h;
  const from=o.stairs?.[0]?.u ?? (doors.length?d.pick(doors):d.chance(.5)?left:right);
  const candidates=[left,right,left+.48,right-.48,...doors.flatMap(v=>[v-1.18,v+1.18])].filter(u=>u>=left && u<=right);
  const order=(a:number,c:number)=>Math.abs(a-from)-Math.abs(c-from);
  // Protect named surveyed signs even if they are owned by a neighbouring
  // block. They are generated after the building itself.
  const surveyed=city.around(...point(w*.5),...point(w*.5),w*.5+3).flatMap(t=>t.signs)
    .filter(g=>g.style===1 && g.text && g.y+g.h*.5>low-.25 && g.y-g.h*.5<high+.25);
  const support=candidates.sort(order).find(u=>{
    if (!o.fits(u-.12,u+.12,low-.11,high+.1) || o.ground(u,.23)>low-3 || o.free(u,low)<gap+width+.15) return false;
    if ([...f.covered,...o.signs,...o.used].some(([a,z,l,h])=>u+.17>a && u-.17<z && l<high+.1 && h>low-.1)) return false;
    const [x,z]=point(u);
    if (surveyed.some(g=>Math.hypot(x-g.x,z-g.z)<Math.max(g.w,gap+width)+.51)) return false;
    return !b.blades.some(g=>Math.hypot(x-g.x,z-g.z)<Math.max(g.w,gap+width)+.49 && high+.12>g.y0 && low-.12<g.y1);
  });
  if (support===undefined) return;
  const [x,z]=point(support), O:V3=[x,0,z], tip=gap+width;
  b.blades.push({x,z,w:tip,y0:low-.08,y1:high+.08});
  o.used.push([support-.18,support+.18,low-.1,high+.1]);
  // One welded frame carries all cabinets. The outer moulding is visible
  // edge-on when approaching from the opposite side of the street.
  for (const r of [gap-.022,tip+.022]) b.slab(O,tx,tz,-.069,.069,low-.055,high+.055,r-.022,r+.022,steel,{bevel:0});
  for (let i=0;i<=leases.length;i++) {
    const y=low+h*i;
    b.slab(O,tx,tz,-.047,.047,y-.037,y+.037,-.022,tip+.04,edge,{bevel:0});
    b.slab(O,tx,tz,-.115,.115,y-.105,y+.105,-.033,gap-.091,steel,{bevel:.005});
  }
  const top=(r:number,y:number):V3=>[x+nx*r,y,z+nz*r];
  b.bar([top(gap,low+.51),top(gap*.48,low+.24),top(gap*.23,low+.32),top(.01,low+.65)],.013,dark,5);
  for (const [i,l] of leases.entries()) {
    const start=low+i*h+.044, end=start+h-.088, foot=start+Math.min(.39,h*.16);
    const white=d.chance(.28), t=half+d.range(-.009,.009), glow=d.range(.35,.68);
    b.slab(O,tx,tz,-t,t,start,end,gap,tip,edge,{bevel:.009});
    for (const s of [-1,1]) {
      const surface=(a:number):Panel=>(u,v)=>[x+tx*s*(t+a)+nx*(gap+width*.5-u*s),v,z+tz*s*(t+a)+nz*(gap+width*.5-u*s)];
      const side=width*.5-.026,p=surface(.002);
      print(b,p,l,"case",-side,side,foot,end-.026,glow);
      b.quad(p(-side,start+.027),p(side,start+.027),p(side,foot-.008),p(-side,foot-.008),white?pale:dark);
      print(b,surface(.004),l,"floor",-.165,.165,start+.031,foot-.012,glow,white);
    }
  }
  for (const stair of o.stairs??[]) {
    if (!stairDirectory(b,f,o,stair,leases)) continue;
    return leases;
  }
  if (!doors.length) return;
  // Only mount a plaque if there is a solid pier beside an actual door.
  const ends=doors.flatMap(v=>[.91,1.09,1.28,1.51,1.74].flatMap(a=>[v-a,v+a])).sort((a,b)=>Math.abs(a-support)-Math.abs(b-support));
  for (const u of ends) {
    if (u<left || u>right || doors.some(v=>Math.abs(v-u)<.87)) continue;
    const y=o.ground(u,.27), base=y+1.48-leases.length*.125, last=base+.25*leases.length;
    if (!o.clear(u-.265,u+.265,base-.061,last+.061) || o.free(u,y+.9)<.6 || o.used.some(([a,c,l,h])=>a<u+.27 && c>u-.27 && l<last+.05 && h>base-.05)) continue;
    const [x,z]=point(u), O:V3=[x,0,z];
    b.slab(O,tx,tz,-.251,.251,base-.038,last+.038,-.025,.22,edge,{bevel:.009});
    const p:Panel=(a,v)=>[x+tx*a+nx*.223,v,z+tz*a+nz*.223];
    for (const [i,l] of leases.entries()) {
      const low=last-(i+1)*.25+.007;
      print(b,p,l,"floor",-.231,-.086,low,low+.235,.32);
      print(b,p,l,"name",-.08,.231,low,low+.235,.32);
    }
    o.used.push([u-.27,u+.27,base-.04,last+.04]);
    mark(o.spots.taken,f,u-.28,u+.28);
    break;
  }
  return leases;
}

/** The service opening is 96 cm wide. Its left pier is 25 cm across. Its
 * right one often has an intercom. Keep that side and the leaf unobstructed. */
function stairDirectory(b:Builder,f:Facet,o:Place,s:Stair,leases:Lease[]) {
  const {tx,tz,nx,nz}=f, x=f.x+tx*s.u,z=f.z+tz*s.u;
  const O:V3=[x,s.y,z],d=new Dice(x,z,731);
  const spot=(u:number,v:number,r:number):V3=>[x+tx*u+nx*r,s.y+v,z+tz*u+nz*r];
  const printAt=(r:number):Panel=>(u,v)=>spot(u,v,r);
  const casing=d.chance(.43)?steel:edge;
  const row=.196, h=leases.length*row, center=1.47, low=center-.5*h, top=low+h;
  const free=(a:number,c:number,l:number,t:number)=>
    ![...o.used,...o.signs,...f.covered].some(([p,q,r,s1])=>s.u+c>p && s.u+a<q && s.y+t>r && s.y+l<s1);
  if (!free(-.724,-.499,low-.12,top+.08) || o.free(s.u-.61,s.y+low)<.37) return false;
  const body=(a:number,c:number,l:number,t:number,r:number,m:number,material=steel,bevel=0)=>
    b.slab(O,tx,tz,a,c,l,t,r,m,material,{bevel});
  // An aluminium carrier strapped to the pier, with a rain hood, one
  // back-lit tenant strip per landing and a drain gap under each lens.
  const u=-.607, out=d.range(.111,.143);
  body(u-.093,u+.093,low-.045,top+.029,-.012,out-.021,edge,.004);
  body(u-.112,u+.112,low-.027,top+.027,out-.04,out,casing,.006);
  body(u-.111,u+.111,top+.021,top+.036,out-.06,out+.035,casing,.003);
  for (const [i,k] of leases.entries()) {
    const y=top-(i+1)*row;
    print(b,printAt(out+.002),k,"name",u-.101,u+.101,y+.004,y+.126,.44);
    body(u-.101,u+.101,y+.125,y+.193,out,out+.002,dark);
    print(b,printAt(out+.004),k,"floor",u-.038,u+.038,y+.127,y+.191,.55);
    for(const a of [-.088,.088]) body(u+a-.006,u+a+.006,y+.154,y+.165,out+.002,out+.005,steel);
  }
  o.used.push([s.u-.724,s.u-.493,s.y+low-.047,s.y+top+.042]);
  mark(o.spots.taken,f,s.u-.728,s.u-.49);
  // The narrow face below the canopy is readable from across the alley.
  // An internal stair symbol remains visible when approaching from the side.
  const head=2.12*s.sy+.035;
  if (s.top>head+.29 && free(-.489,.489,head,head+.22) && o.free(s.u,s.y+head)>.5) {
    const p=d.range(.157,.237);
    body(-.489,.489,head,head+.21,-.02,p,casing,.006);
    body(-.473,.473,head+.013,head+.197,p,p+.003,dark);
    const q=spot(0,0,p+.006);
    const bright=look(0xf7f4de,layer.paint,.36);
    write(b,{o:q,tx,tz,nx,nz},leases.length===1?"2F":"2F – "+leases.at(-1)!.floor+"F",.083,head+.1,.584,.131,{font:2,look:bright,raise:0});
    const arrow=look(0xffb83f,layer.paint,.4);
    for(let i=0;i<3;i++) body(-.392+.055*i,-.335+.055*i,head+.036,head+.075+i*.047,p+.005,p+.007,arrow);
    body(-.43,.43,head-.006,head,-.004,p*.79,pale);
    o.used.push([s.u-.49,s.u+.49,s.y+head,s.y+head+.22]);
  }
  // A worn sill and two anti-slip strips sit in the recess itself.
  body(-.469,.469,.001,.012,-.281,-.008,steel,.003);
  for(const r of [-.067,-.129]) body(-.445,.445,.012,.016,r-.013,r+.013,edge);
  return true;
}
