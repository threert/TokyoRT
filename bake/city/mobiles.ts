import { EMISSIVE,layer } from "../layers.ts";
import { look, type Builder } from "./build.ts";
import { aluminium,card,caseBlack,counter,lacquer } from "./counter.ts";
import { windowBays,type SalesArea,type ShopWindow } from "./merchandise.ts";
import type { Plane } from "./text.ts";
import { paper } from "./paper.ts";

/** Demo phones are tethered to a plinth, just behind the window. A
 * shallow outlet has room for one row and storage on the back wall. */
export function mobiles(b:Builder,p:Plane,area:SalesArea,h:number,window:ShopWindow){
  const {box,panel,pt}=counter(b,p),{left,right,depth}=area;
  const emerald=look(0x21754e,layer.paint,.47),led=look(0xf4faff,EMISSIVE,.4,.58);
  const z=-depth+.134,W=right-left,n=Math.floor((W-.11)/.75);
  b.inside(()=>{
    if(n>0 && h>1.85){
      const pitch=(W-.11)/n, size=Math.min(.62,pitch-.076,(h-.94)/1.51);
      for(let i=0;i<n;i++){
        const x=left+.055+(i+.5)*pitch;
        box(x-pitch*.5+.003,x+pitch*.5-.003,0,.78,z-.11,z,lacquer);
        box(x-pitch*.5,x+pitch*.5,.78,.82,z-.11,z+.02,emerald);
        box(x-size/2,x+size/2,.98,.98+size*1.5,z-.115,z-.063,caseBlack);
        panel(x,.98+size*.75,size-.018,size*1.5-.018,z-.058,card,i%2===0?"mobile":i%4===1?"ocean":"screen");
      }
    }
    if(depth<1.43)return;
    for(const [a,c] of windowBays(area,window.passage,.14)){
      const count=Math.max(1,Math.floor((c-a)/.374)),pitch=(c-a)/count;
      box(a+.05,c-.05,0,.16,-.934,-.56,caseBlack);
      box(a+.02,c-.02,.15,.88,-.968,-.53,lacquer);
      box(a,c,.88,.935,-.998,-.489,emerald,.008);
      panel((a+c)/2,.832,c-a-.08,.014,-.526,led);
      for(let i=0;i<count;i++){
        const x=a+(i+.5)*pitch, w=i%3===1?.092:.08;
        box(x-.067,x+.067,.935,.961,-.881,-.713,aluminium);
        box(x-.019,x+.019,.952,1.119,-.837,-.78,caseBlack);
        box(x-w*.5,x+w*.5,1.026,1.203,-.787,-.77,caseBlack,.005);
        panel(x,1.115,w-.007,.161,-.767,led,i%2?"ocean":"screen");
        b.wire([pt(x+.012,1.064,-.796),pt(x+.058,.978,-.848),pt(x+.04,.96,-.859)],.003,lacquer,4);
        box(x-.084,x+.084,.934,1.012,-.638,-.627,lacquer);
        paper(b,(u,v)=>pt(u,v,-.624),"sample",x,.972,.158,.066);
      }
      if(h>2.1 && c-a>.8) {
        const span=Math.min(1.21,c-a-.04),mid=(a+c)/2;
        box(mid-span*.5,mid+span*.5,h-.62,h-.4,-.71,-.65,emerald);
        paper(b,(u,v)=>pt(u,v,-.647),"handsets",mid,h-.51,span-.02,.20,.046);
        for(const s of [-1,1])box(mid+s*span*.38-.009,mid+s*span*.38+.009,h-.4,h,-.698,-.68,aluminium);
      }
    }
  });
}
