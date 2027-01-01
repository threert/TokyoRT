import type { SalesArea,ShopWindow } from "./merchandise.ts";
import type { Footprint } from "./studio-plan.ts";

export type CafeKind="coffee"|"kissaten";
export function cafeKind(name:string,tenant?:import("./tenants.ts").Tenant):CafeKind|undefined {
  const s=name.normalize("NFKC").toUpperCase();
  if(/漫画|マンガ|まんが|ネット|メイド|猫|ゲーム|INTERNET|MANGA/.test(s))return;
  if(/喫茶|珈琲/.test(s))return "kissaten";
  if(tenant==="coffee"||/カフェ|コーヒー|(?:^|[^A-Z])(?:COFFEE|CAF[EÉ])(?:$|[^A-Z])/.test(s))return "coffee";
}

type Furniture="service"|"case"|"rail"|"booth";
export type CafeUnit={kind:Furniture;x:number;depth:number;width:number;length:number;seats:number};
export type CafeLayout={units:CafeUnit[];front:number;passage?:[number,number];shading:Footprint[]};

/** Ordinates measured from the glazing line into the room. The first
 * 27 cm already belong to the frame. A passage reaches the order point,
 * including in a narrow unit where a second row of seats would fit
 * geometrically but make it impossible to get to the till. */
export function cafePlan(area:SalesArea,kind:CafeKind,door?:ShopWindow["passage"]):CafeLayout {
  const {left,right,depth:D}=area, W=right-left;
  const units:CafeUnit[]=[],shading:Footprint[]=[];
  const add=(kind:Furniture,x:number,depth:number,width:number,length:number,seats=0)=>{
    if(width<=0||length<=0)return;
    units.push({kind,x,depth,width,length,seats});
    for(let i=0,n=Math.max(1,Math.ceil(width/.51));i<n;i++)
      shading.push({x:x+((i+.5)/n-.5)*width,depth,rx:width/n*.86+.12,rz:length*.49+.15,
        strength:kind==="service"||kind==="case"?.60:.40});
  };
  const passage=door && door[1]>left && door[0]<right ? [Math.max(left,door[0]),Math.min(right,door[1])] as [number,number] : undefined;
  const mid=(left+right)/2, entry=passage?(passage[0]+passage[1])/2:mid;
  // Place the service opening on the side away from the public entrance.
  let front=D-.12;
  const counter=W>=1.64 && D>=3.05;
  if(counter){
    const opening=W>2.72?.86:.10;
    front=Math.min(4.65,D-1.64);
    const start=entry<=mid?left+.09:left+opening;
    add("service",start+(W-.09-opening)*.5,front+.31,W-.09-opening,.62);
  }

  const spans:[number,number][] = passage?
    [[left+.10,passage[0]-.115],[passage[1]+.115,right-.10]] : [[left+.10,right-.10]];
  // At least one seat in a viable front bay. More than three metres
  // without an entrance is often a display return, not a second shop.
  let glass=0;
  for(const [a,c] of spans){
    const w=c-a;
    if(w<.68 || D<.52)continue;
    const x=(a+c)*.5;
    const show=(l:number,r:number)=>{
      const length=Math.min(.47,D-.395,front-(counter?1.195:.38));
      if(length<.16 || r-l<.68)return;
      add("case",(l+r)/2,.335+length/2,r-l,length);glass++;
    };
    if(front<2.58 || w<.81){
      const n=Math.max(1,Math.ceil(w/2.75));
      for(let j=0;j<n;j++)show(a+w*j/n+.012,a+w*(j+1)/n-.012);
      continue;
    }
    let end=c;
    if(w>3.02 && !glass){
      const cabinet=Math.min(1.54,w*.36);
      show(c-cabinet,c);end=c-cabinet-.13;
    }
    const length=end-a, seats=Math.min(5,Math.max(1,Math.floor(length/.68)));
    if(kind==="kissaten" && length>=1.68){
      const tables=Math.min(3,Math.floor(length/1.68));
      for(let j=0;j<tables;j++)
        add("booth",a+length*(j+.5)/tables,1.01,Math.min(1.88,length/tables-.035),1.22,2);
    }else{
      add("rail",(a+end)/2,.951,length,1.19,seats);
    }
    if(front>=4.36 && length>1.76)
      add("booth",a+length*.5,2.72,1.64,1.14,2);
  }
  return {units,front,passage,shading};
}
