import {EMISSIVE,INDOOR,layer} from "../layers.ts";
import {look,type Builder} from "./build.ts";
import {counter} from "./counter.ts";
import type {SalesArea,ShopWindow} from "./merchandise.ts";
import {write,type Plane} from "./text.ts";

const aluminium=look(0xabaeaf,layer.metal,.39,.57),ash=look(0x606467,layer.metal,.51,.36);
const slate=look(0x252c31,INDOOR,.61),paper=look(0xe3dccc,INDOOR,.8),shadow=look(0x574d44,INDOOR,.82);
const bronze=look(0x877457,layer.metal,.34,.61),amber=look(0xf2be67,EMISSIVE,.36,.8);

/** Only the recorded occupants and floor are known. A shallow bay is a
 * directory. A deeper bay with a door has room for a common lift lobby. */
export function floorGuide(b:Builder,p:Plane,area:SalesArea,h:number,window:ShopWindow){
  const {left:l,right:r,depth:D}=area,W=r-l;
  const {pt,box,panel,round}=counter(b,p);
  const mid=(l+r)*.5;
  const z=-Math.min(D,3.46)+.08;
  const display=(x:number,y:number,w:number,Z:number)=>{
    const H=Math.min(w*.94,1.29);
    box(x-w*.5,x+w*.5,y-H*.5,y+H*.5,Z-.051,Z,aluminium,.004);
    panel(x,y,w-.031,H-.031,Z+.003,slate);
    const at={...p,o:pt(0,0,Z+.009)};
    const type=(s:string,X:number,Y:number,span:number,height:number)=>
      write(b,at,s,X,Y,span,height,{font:3,look:paper,raise:0});
    type("B1",x-w*.092,y+.166*H,w*.371,h>2.3?H*.35:H*.28);
    type("↓",x+w*.247,y+.162*H,w*.18,H*.215);
    panel(x,y-.06*H,w*.84,.012,Z+.01,bronze);
    type(window.name,x,y-.231*H,w*.8,.117);
    panel(x,y-.37*H,w*.14,.013,Z+.012,amber);
  };
  b.inside(()=>{
    if(W<.45)return;
    if(window.passage&&D>=2.3&&W>2.18&&h>=2.24){
      // Beside the landing, to avoid putting any board on the door.
      const left=(window.passage[0]+window.passage[1])*.5<=mid;
      const c=left?l+.81:r-.81,s=left?1:-1;
      const roof=Math.min(2.142,h-.192);
      box(l,r,0,h-.02,z-.067,z-.028,ash);
      box(c-.65,c+.65,0,roof,z-.027,z+.026,slate,.006);
      for(const k of [-1,1]){
        const a=c+k*.294;
        box(a-.29,a+.29,.02,roof-.052,z+.027,z+.056,aluminium,.003);
        box(a-.27,a+.27,.069,.091,z+.056,z+.0588,bronze);
      }
      box(c-.67,c+.67,.002,.021,z-.02,z+.191,ash);
      const tap=c+s*.753;
      box(tap-.057,tap+.057,.89,1.27,z-.028,z+.02,slate);
      for(const k of [0,1])round(tap,1.007+k*.113,z+.02,z+.035,.035,.03,aluminium,k?ash:amber);
      box(c-.153,c+.153,roof-.002,roof+.106,z-.024,z+.026,slate);
      write(b,{...p,o:pt(0,0,z+.031)},"1",c,roof+.053,.089,.075,{font:3,look:amber,raise:0});
      const w=Math.min(1.3,W-1.798);
      display(c+s*(.901+w/2),1.42,w,z+.035);
      return;
    }
    const back=-Math.min(D,1.18)+.078;
    box(l+.018,r-.018,.023,h-.012,back-.066,back,ash,.006);
    const w=Math.min(1.48,W-.119);
    display(mid,Math.min(1.45,h-.72),w,back+.058);
    if(W>2.24)for(const sign of [1,-1]){
      const n=Math.min(30,Math.floor(((W-w)*.5-.082)/.115));
      for(let i=0;i<n;i++){
        const x=mid+sign*(w*.5+.103+.115*i);
        box(x-.023,x+.023,.08,h-.031,back-.001,back+.044,bronze);
      }
    }
  });
}

/** Close the space softly behind the window. No offer, stock or assumed
 * opening hours. A light line between overlaps leaves the glass readable. */
export function emptyUnit(b:Builder,p:Plane,area:SalesArea,h:number){
  const {left:l,right:r}=area,w=r-l;
  const {pt,box,panel}=counter(b,p);
  const n=Math.max(1,Math.ceil(w/.91)),pitch=w/n;
  b.inside(()=>{
    box(l,r,.02,h-.023,-.484,-.469,shadow);
    for(let i=0;i<n;i++){
      const x=l+i*pitch,z=-.421+(i%2)*.008;
      const card=look([0xbfb5a4,0xd7cdbd,0xc5bcae,0xc9bfad][i%4],INDOOR,.85);
      const base=.043+(i%3)*.018;
      b.quad(pt(x,base,z),pt(x+pitch,base+.006,z+.009),pt(x+pitch,h-.06,z-.013),pt(x,h-.071,z),card);
      if(i>0)panel(x,h*.5,.014,h-.193,z+.017,shadow);
      if(pitch>.4){
        for(const y of [.222,h-.182]){
          const a=i>0?x+.056:x+.1;
          panel(a,y,.161,.057,z+.026,paper);
        }
      }
    }
    box(l,r,h-.131,h-.071,-.467,-.385,ash);
    box(l,r,.012,.078,-.468,-.37,slate);
  });
}
