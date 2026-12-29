// Small fittings below the resolution of the light probes. Keep their
// floor contacts tied to the measured stands, including a narrow shop
// where one entire side of the room has to be left free.
import { windowBays,type SalesArea,type ShopWindow } from "./merchandise.ts";
import { namePosition,type Footprint } from "./studio-plan.ts";
import { layer, INDOOR } from "../layers.ts";
import type { Builder,Look,V3 } from "./build.ts";
import type { Plane } from "./text.ts";

export type Showcase={x:number;width:number;sign:number;order:number};
export function showcases(area:SalesArea,window:ShopWindow){
  const list:Showcase[]=[];
  if(area.depth<.929)return list;
  for(const [a,c] of windowBays(area,window.passage,.143)){
    const n=Math.min(3,Math.max(1,Math.round((c-a)/1.624)));
    const dx=(c-a)/n;
    for(let j=0;j<n&&list.length<3;j++){
      const l=a+dx*j,r=l+dx;
      const width=Math.min(1.83,dx-.018),middle=(l+r)/2;
      const x=namePosition(l,r,width,middle,window.panes);
      list.push({x,width,sign:x<(area.left+area.right)*.5?-1:1,order:list.length});
    }
  }
  return list;
}
export function standPlacement(show:Showcase,bags:boolean){
  const {x,width,sign}=show;
  const bag=bags&&width>1.22;
  return {form:x+(bag?sign*.229:0),bag:bag?x-sign*.346:undefined};
}
export function rackRuns(area:SalesArea){
  const {left,right,depth:D}=area;
  const runs:{x:number;depth:number;span:number;side:number;order:number}[]=[];
  if(right-left<1.65||D<2.85)return runs;
  const end=D-.706,start=1.284;
  const n=Math.min(3,Math.floor((end-start)/1.122));
  if(n)for(const side of [-1,1]){
    if(side>0&&right-left<2.32)continue;
    const x=side<0?left+.045:right-.045;
    const width=(end-start)/n;
    for(let i=0;i<n;i++)
      runs.push({x,depth:start+width*(i+.5),span:Math.min(1.636,width-.061),side,order:i});
  }
  return runs;
}
export function windowShade(area:SalesArea,w:ShopWindow,bags:boolean,hats:boolean):Footprint[] {
  const list:Footprint[]=[];
  if(area.right-area.left<.82)return list;
  for(const item of showcases(area,w)){
    if(hats){
      const n=item.width>1.42?3:item.width>1.0?2:1;
      for(let j=0;j<n;j++)list.push({x:item.x+(j-(n-1)/2)*.442,depth:.618,rx:.39,rz:.38,strength:.62});
    }else{
      const {form,bag}=standPlacement(item,bags);
      list.push({x:form,depth:.618,rx:.562,rz:.479,strength:.68});
      if(bag!==undefined)list.push({x:bag,depth:.551,rx:.397,rz:.36,strength:.63});
    }
  }
  for(const rack of rackRuns(area))
    list.push({x:rack.x-rack.side*.266,depth:rack.depth,rx:.54,rz:rack.span*.79,strength:.52});
  return list;
}
export function caseShade(area:SalesArea,w:ShopWindow):Footprint[] {
  const list:Footprint[]=[];
  const d=Math.min(.48,area.depth-.391);
  if(d<.272)return list;
  for(const [l,r] of windowBays(area,w.passage,.116)){
    const n=Math.min(6,Math.ceil((r-l)/.73));
    for(let j=0;j<n;j++)list.push({x:l+(j+.5)*(r-l)/n,depth:.332+d/2,
      rx:(r-l)/n*.89+.122,rz:d*.56+.204,strength:.69});
  }
  return list;
}

// In a window, the colour on a welt turns away from the ceiling and
// the floor blocks the last few centimetres. Use short ranges only.
// The lights and shadow rays still determine illumination of the shop.
export function contact(b:Builder,begin:number,p:Plane,area:SalesArea){
  for(let k=begin;k<b.pos.length;k+=3){
    const j=k/3*4,tex=b.surf[j+3];
    if(tex!==INDOOR && tex!==layer.wood && tex!==layer.metal && tex!==layer.paint)continue;
    const x=b.pos[k]+b.ox-p.o[0],y=b.pos[k+1]-p.o[1],z=b.pos[k+2]+b.oz-p.o[2];
    const d=-x*p.nx-z*p.nz,u=x*p.tx+z*p.tz;
    const up=b.nor[k+1], facing=b.nor[k]*p.nx+b.nor[k+2]*p.nz;
    const rim=Math.max(0,1-Math.max(0,Math.min(u-area.left,area.right-u,area.depth-d))/.23);
    const base=Math.max(0,1-Math.max(y,0)/.245);
    const under=Math.min(1,Math.max(0,-up));
    const mask=(1-.24*rim*rim)*(1-.35*base*base)*(1-.203*under)*(1-.073*Math.max(0,1-Math.abs(facing)-Math.abs(up)));
    if(mask>.999)continue;
    for(let i=0;i<3;i++)b.surf[j+i]=Math.round(mask*b.surf[j+i]);
  }
}
export function shaded(m:Look,f:number):Look{
  return {...m,tint:m.tint.map(c=>Math.round(c*f)) as V3};
}
