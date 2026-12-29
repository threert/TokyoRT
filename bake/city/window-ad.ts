import { INDOOR,layer } from "../layers.ts";
import { look,type Builder,type V3 } from "./build.ts";
import { showcases,standPlacement } from "./display-light.ts";
import { collection } from "./fashion.ts";
import type { SalesArea,ShopWindow } from "./merchandise.ts";
import { write,type Plane } from "./text.ts";

type Target={x:number;half:number;depth:number};
export type AdWindow={fixed:NonNullable<ShopWindow["panes"]>;targets:Target[];base:Plane;head:number};
export function adWindow(area:SalesArea,w:ShopWindow,base:Plane,head:number):AdWindow|undefined{
  const fixed=w.panes;
  if(!fixed?.length||area.depth<.929)return;
  const line=collection(w.name);
  const targets:Target[]=[];
  for(const item of showcases(area,w)){
    if(line==="hats"||line==="shoes"){
      targets.push({x:item.x,half:item.width*.43,depth:.619});
    }else{
      const {form,bag}=standPlacement(item,!!w.tenant||line==="coat"||line==="vintage");
      targets.push({x:form,half:.315,depth:.618});
      if(bag!==undefined)targets.push({x:bag,half:.174,depth:.551});
    }
  }
  if(targets.length)return {fixed,targets,base,head};
}

// Project from the shopper's position, including 73 cm to either
// side of a frontal view, to the actual plane of a rack or banner.
export function obscures(shop:AdWindow|undefined,u:number,half:number,d:number){
  return !!shop?.targets.some(t=>{
    const blend=(d+t.depth)/(1.85+t.depth);
    return Math.abs(u-t.x)<half+.042+(1-blend)*t.half+blend*.73;
  });
}

/** A small notice clipped to the inside of the fixed light. The printed
 * side lies 9 mm behind the glass. Leave the hours by the handle free. */
export function campaignCard(b:Builder,ad:AdWindow,where:number,line:string){
  let best:number|undefined,gap=Infinity;
  for(const q of ad.fixed){
    if(q.pitch<.735)continue;
    for(let j=0;j<q.count;j++){
      const c=q.start+q.pitch*(j+.5);
      const u=c+Math.sign(where-c)*(q.pitch*.5-.324);
      if(Math.abs(where-u)<gap){gap=Math.abs(where-u);best=u;}
    }
  }
  if(best===undefined||ad.head<2.31||gap>1.65)return false;
  const {o,tx,tz,nx,nz}=ad.base;
  const pt=(x:number,y:number,d:number):V3=>[o[0]+tx*x+nx*d,o[1]+y,o[2]+tz*x+nz*d];
  const y=Math.min(ad.head-.246,2.044);
  const cream=look(0xf6efd9,INDOOR,.86),red=look(0x9a2823,INDOOR,.75);
  const tape=look(0xc4b494,layer.paint,.74);
  function face(x:number,w:number,h:number,v:number,z:number,m:typeof red){
    b.quad(pt(x-w/2,v-h/2,z),pt(x+w/2,v-h/2,z),pt(x+w/2,v+h/2,z),pt(x-w/2,v+h/2,z),m);
  }
  face(best,.432,.174,y,-.257,cream);
  face(best-.192,.021,.172,y,-.256,red);
  face(best+.01,.354,.004,y-.057,-.255,red);
  for(const x of [best-.152,best+.15])face(x,.047,.025,y+.084,-.255,tape);
  write(b,{...ad.base,o:pt(0,y,-.254)},line,best+.01,.004,.333,.086,{font:3,look:red,raise:0});
  return true;
}
