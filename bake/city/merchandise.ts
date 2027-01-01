// Fittings that cannot share the grocery racks. The same interval stays
// open at the door and just inside the shop; coordinates run along the bay.
import { EMISSIVE, INDOOR, SIGN, layer } from "../layers.ts";
import { cut, photo } from "../photos.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import { write, type Plane } from "./text.ts";
import type { Dice } from "./data.ts";
import { hasPrint, paper, type Surface } from "./paper.ts";
import type { Card } from "../retail-cards.ts";
import type { Exhibition } from "../../src/survey/elevations.ts";

export type ShopWindow = {
  tenant?:import("./tenants.ts").Tenant;
  surveyed?:boolean;
  /** Position in a continuous run of windows for one surveyed tenant. */
  order?: number;
  name: string; passage?: [number,number]; externalDisplay?: boolean;
  exhibition?: Exhibition; takeaway?: boolean; recess?: SalesArea;
  /** Gross width before fitting an opaque return inside the window. */
  leaseWidth?: number;
  panes?: import("./studio-plan.ts").WindowPanes;
};
export type SalesArea = { left: number; right: number; depth: number };
export function goodsOf(name:string,tenant?:import("./tenants.ts").Tenant) {
  if(tenant==="phones"||tenant==="devices"||tenant==="care"||tenant==="watches"||tenant==="jewels"||tenant==="optics"||
     tenant==="treats"||tenant==="flowers"||tenant==="bakery")return tenant;
  name=name.normalize("NFKC");
  if (/^(OKURA|おお蔵)(?:$|\s*渋谷)|時計店|時計館|腕時計|時計専門店/i.test(name)) return "watches";
  if (/カプセルトイ|ガチャガチャ|ガシャポン|シープラ|\bC[-・ ]?PLA\b/i.test(name)) return "capsules";
  if (/\bMINEO\b|\bY!MOBILE\b|楽天モバイル|ソフトバンクショップ|ドコモショップ|auショップ/i.test(name)) return "phones";
  if (/カメラ|家電|電機|電器|携帯|スマホ|モバイル|MOBILE|パソコン/i.test(name)) return "devices";
  if (/ドラッグ|くすり|薬局|薬店|薬品|DRUG/i.test(name)) return "care";
  return "market";
}

export function windowBays(area: SalesArea, passage?: [number,number], gap = 0.10) {
  const a = area.left + 0.09, c = area.right - 0.09;
  const spans: [number,number][] = passage
    ? [[a, Math.min(c, passage[0] - gap)], [Math.max(a, passage[1] + gap), c]] : [[a, c]];
  return spans.filter(([l,r]) => r-l > 0.68);
}

const black = look(0x181c21, layer.paint, 0.29), skirt = look(0x48494a, INDOOR, 0.67);
const shelf = look(0xb6b6b0, layer.metal, 0.34, 0.44), porcelain = look(0xdcdedb, INDOOR, 0.61);
const led = look(0xe1f6ff, EMISSIVE, 0.33, 0.67), accent = look(0x982621, INDOOR, 0.43);

/** Display islands, demo devices on stands and a bank of screens. These
 * are part of the interior mesh only and cost no extra calls or textures. */
export function showroom(b: Builder, p: Plane, area: SalesArea, h: number, window: ShopWindow, d: Dice) {
  const { left, right, depth } = area, { o,tx,tz,nx,nz } = p;
  const pt = (x: number, y: number, z: number): V3 => [o[0]+x*tx+z*nx, o[1]+y, o[2]+x*tz+z*nz];
  const box = (a: number,c: number,l: number,t: number,z: number,Z: number,m: Look) =>
    b.slab(o,tx,tz,a,c,l,t,z,Z,m,{ bevel: 0, skip:"bd" });
  const face = (a: number,c: number,l: number,t: number,z: number,m: Look) =>
    b.quad(pt(a,l,z),pt(c,l,z),pt(c,t,z),pt(a,t,z),m);
  const palette = [0x245996,0x146170,0xa74355,0x5e4b87,0xd78336,0x243b5c];
  const demos = ["alps","torii","fuji","palms","nightcity","cherry","wave","desert"];
  const screen = (x: number,v: number,z: number,w: number,H: number,i: number) => {
    const a = x-w/2, c = x+w/2, t = v+H, e = Math.min(0.017,w*0.043);
    box(a-e,c+e,v-e,t+e,z-0.035,z,black);
    // Demonstration reels use the travel photographs already in the kit.
    if (w > H) {
      const still = photo(demos[i%demos.length]), Z = z+0.006;
      b.quad(pt(a,v,Z),pt(c,v,Z),pt(c,t,Z),pt(a,t,Z),look(0xffffff,SIGN,0.23,0.59),still.layer,cut(still,w/H));
      if (hasPrint(b) && w>0.44) {
        paper(b,(u,v)=>pt(u,v,Z+0.004),i%3===1?"sample":"price",a+0.114,v+0.054,0.188,0.081);
      } else face(a+0.025,a+0.19,v+0.01,v+0.065,Z+0.004,porcelain);
    } else {
      face(a,c,v,t,z+0.003,look(palette[i%palette.length],EMISSIVE,0.29,0.35));
      face(a+w*0.11,c-w*0.11,t-H*0.22,t-H*0.14,z+0.005,porcelain);
      for (let j=0; j<3; j++) face(a+w*(0.13+j*0.29),a+w*(0.29+j*0.29),v+H*0.09,v+H*0.18,z+0.005,led);
    }
  };
  b.inside(() => {
    const a = left+0.055, c = right-0.055, z = -depth+0.13;
    const n = Math.max(1,Math.floor((c-a)/0.94)), span = (c-a)/n;
    box(a,c,0.022,0.62,z-0.10,z+0.24,skirt);
    box(a,c,0.61,0.65,z-0.10,z+0.27,shelf);
    box(a,c,0.65,h-0.14,z-0.09,z-0.04,black);
    const w = Math.min(1.12,span-0.075,(h-1.18)*0.82);
    if (w > 0.25) for (let i=0; i<n; i++) for (let k=0;k<2;k++)
      screen(a+span*(i+0.5),0.728+k*(w*0.5625+0.09),z,w,w*0.5625,i+k*n);
    if (h > 2.22) {
      box(a,c,h-0.46,h-0.18,z-0.07,z+0.06,accent);
      write(b, { ...p, o:pt(0,0,z+0.063) }, "テレビ　・　デジタル家電", (a+c)/2, h-0.32,
        Math.min(3.7,(c-a)*0.87),0.155,{font:3,look:led,raise:0});
    }
    if (depth < 2.1) return;
    // A strip of campaigns in shallow frames on each return. These must
    // stop short of the rear screens and the tabletop in the window.
    if (hasPrint(b)) for (const side of [-1,1]) {
      const wall = side<0 ? left : right, near = 1.10, far=depth-0.52, span=far-near;
      const size = Math.min((h-1.2)*0.43,0.665,span-0.1);
      if (size<0.36) continue;
      const n = Math.min(2,Math.floor(span/(size+0.09)));
      for (let i=0;i<n;i++) {
        const u=near+span*(i+0.5)/n, a=wall-side*0.01, c=wall-side*0.055;
        const center = Math.min(1.51,h-0.19-size);
        // Viewed from inside, the right edge is nearer the street on
        // the right-hand wall and farther away on the left-hand wall.
        const mounted: Surface = (x,y) => pt(c-side*0.008,y,side*x-u);
        box(Math.min(a,c),Math.max(a,c),center-size-0.027,center+size+0.027,-u-size/2-0.028,-u+size/2+0.028,skirt);
        paper(b,mounted,(side>0)===(i===0)?"camera":"audio",0,center,size,size*2,0.026);
      }
    }
    for (const [a,c] of windowBays(area,window.passage)) {
      const count = Math.max(1,Math.floor((c-a)/0.44)), span = (c-a)/count;
      if (hasPrint(b) && c-a>1.52 && h>2.29) {
        const center=(a+c)/2, w=Math.min(1.48,c-a-0.18), y=h-0.48;
        for (const e of [-1,1]) {
          const u=center+e*w*0.36;
          box(u-0.009,u+0.009,y+0.1,h,-0.878,-0.86,skirt);
        }
        box(center-w/2,center+w/2,y-w*0.1,y+w*0.1,-0.922,-0.845,black);
        paper(b,(u,v)=>pt(u,v,-0.84),"handsets",center,y,w-0.025,w*0.174,0.051);
      }
      box(a+0.052,c-0.052,0.01,0.134,-1,-0.51,skirt);
      box(a+0.018,c-0.018,0.13,0.894,-1.014,-0.48,porcelain);
      box(a,c,0.89,0.948,-1.055,-0.44,black);
      face(a+0.02,c-0.02,0.83,0.85,-0.477,led);
      for (let i=0; i<count; i++) {
        const x = a+(i+0.5)*span;
        if (i) face(x-span/2-0.004,x-span/2+0.004,0.14,0.82,-0.478,skirt);
        const w = d.pick([0.082,0.091,0.129,0.15]);
        box(x-0.087,x+0.087,0.948,0.966,-0.85,-0.661,shelf);
        box(x-0.025,x+0.025,0.964,1.132,-0.8,-0.744,skirt);
        screen(x,1.01,-0.712,w,w<0.1?0.17:0.205,d.int(palette.length));
        box(x-0.083,x+0.083,0.948,1.018,-0.553,-0.539,porcelain);
        if (hasPrint(b)) paper(b,(u,v)=>pt(u,v,-0.535),"sample",x,0.984,0.153,0.064);
        else {
          face(x-0.067,x+0.043,0.984,0.997,-0.536,black);
          face(x-0.067,x+0.067,0.963,0.971,-0.536,accent);
        }
      }
    }
  });
}

/** A back-board over the stock, 2.1 m above the floor. The board sits on
 * the rack itself, and therefore never marks a bay without an actual rack. */
export function careHeader(b: Builder, p: Plane, x: number, depth: number, h: number, index: number, width=1.188) {
  if (!hasPrint(b) || h<2.39 || depth<0.97 || width<0.62 || index<0 || index>2) return;
  const {o,tx,tz,nx,nz}=p, z=0.448-depth;
  const at: Surface = (u,v) => [o[0]+u*tx+z*nx,o[1]+v,o[2]+u*tz+z*nz];
  const headers: Card[] = ["cosmetics","care","essentials"];
  b.inside(()=>{
    const w = Math.min(width-0.038,1.16);
    b.slab(o,tx,tz,x-width/2,x+width/2,2.092,2.333,z-0.092,z-0.006,porcelain,{bevel:0,skip:"bd"});
    paper(b,at,headers[index],x,2.212,w,w*0.178,0.045);
  });
}
