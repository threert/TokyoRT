// Short shop thresholds on sloping streets. Keep risers parallel to
// the door. The lowest riser meets the paving, whose height varies along
// its front edge. A kerb across the doorway can rule a landing out.
import { recordTread } from "./window-light.ts";
import { layer } from "../layers.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import { LOT, WALK, PARK, type City } from "./data.ts";
import { floor } from "./street.ts";
import type { Plane } from "./text.ts";

export type Site = (side:number,forward:number)=>{height:number;kind:number};
export type Stoop = { half:number;drop:number;count:number;run:number;foot:number;inset?:boolean };

const open=(k:number)=>k===LOT||k===WALK||k===PARK;
export function entrySteps(width:number,threshold:number,at:Site):Stoop|undefined{
  if(width<.92)return;
  const half=Math.min(.76,width/2-.033);
  const run=.286;
  const across=[-half,-half*.5,0,half*.5,half];
  const face=(i:number)=>.047+run*i;
  const edges=across.map(x=>threshold-at(x,.27).height);
  if(edges[2]<=.173 && Math.max(...edges)<.205)return;
  for(const count of [1,2]){
    const samples=across.map(x=>threshold-at(x,face(count)).height);
    const low=Math.min(...samples),high=Math.max(...samples);
    const drop=(samples[2]+.25*(low+high-2*samples[2]))/(count+1);
    if(drop>.18 || drop<.083 || high-drop*count>.207 || low-drop*count<.056)continue;
    let walk=false;
    for(const side of across){
      for(let j=0;j<=count*3;j++){
        const d=.047+run*j/3,t=at(side,d);
        if(!open(t.kind))return;
        if(t.kind===WALK)walk=true;
        if(t.height>threshold-drop*Math.max(1,Math.ceil(j/3))-.031)return;
      }
    }
    // A step may emerge onto a broad footway. Keep 1.25 m clear
    // beyond it, independently of any door or shop display.
    if(walk)for(const side of [-half,0,half])for(const extra of [.22,.55,.89,1.25]){
      if(!open(at(side,face(count)+extra).kind))return;
    }
    return {half,drop,count,run,foot:threshold-high-.135};
  }
}

const nosing=look(0x998c76,layer.metal,.57,.44), rubber=look(0x33332e,layer.paint,.84);
const speckle=look(0x8d8984,layer.granite,.68),joint=look(0x55504b,layer.concreteWorn,.88);
const shades=[0x787574,0x77736c,0x706b66,0x807f7b,0x716c69].map(n=>look(n,layer.granite,.64));

export function stoneSteps(b:Builder,p:Plane,x:number,s:Stoop){
  const {o,tx,tz}=p;
  const {half,drop,count,run,foot}=s;
  const part=(a:number,c:number,y:number,Y:number,z:number,Z:number,m:typeof joint,e=0)=>
    b.slab(o,tx,tz,x+a,x+c,y,Y,z,Z,m,{bevel:e});
  const n=Math.max(3,Math.round(half*2/.315)),span=(2*half-.004)/n;
  for(let i=0;i<count;i++){
    const y=.063-drop*(i+1),d=s.inset?.048-run:.047+run*i,end=d+run;
    const first=b.pos.length/3;
    part(-half,half,foot-o[1],y-.0025,d-.013,end-.013,joint,.003);
    for(let j=0;j<n;j++){
      const t=-half+.002+span*j;
      part(t+.002,t+span-.002,y-.029,y,d,end,shades[(j+3*i)%5],.003);
      part(t+.003,t+span-.003,y-drop+.01,y-.029,end-.017,end-.009,speckle);
    }
    // A recessed rubber strip held in a worn metal carrier.
    part(-half+.024,half-.024,y-.004,y+.002,end-.066,end-.016,nosing,.001);
    for(const r of [.029,.046])part(-half+.036,half-.036,y+.001,y+.004,end-r-.005,end-r+.005,rubber);
    if(b.walkLighting&&!s.inset)recordTread(b,{
      x:o[0]-b.ox+x*tx-end*tz,z:o[2]-b.oz+x*tz+end*tx,
      top:o[1]+y,c:tx,s:-tz,half,first,end:b.pos.length/3,
    });
  }
}

/** The small recess already occupied by a flat threshold can instead
 * contain a lower tread. Its leading edge stays behind the granite sill. */
export function insideStep(width:number,threshold:number,at:Site):Stoop|undefined {
  if(width<.92)return;
  const half=width*.5-.037;
  const edges=[-half,-half*.5,0,half*.5,half].flatMap(x=>[.047,.075,.119].map(d=>threshold-at(x,d).height));
  const low=Math.min(...edges), high=Math.max(...edges);
  // A sloping approach needs enough of the lower riser left on
  // its uphill side. Shorten the drop only if both risers still fit.
  const drop=Math.min(.178,low-.046,Math.max(.088,(low+high)*.25));
  if(high<.181 || drop<.084 || high-drop>.206 || high>.395)return;
  return {half,count:1,run:.186,drop,foot:threshold-high-.095,inset:true};
}

export function shopSteps(b:Builder,p:Plane,city:City,x:number,width:number){
  const {o,tx,tz,nx,nz}=p;
  const site:Site=(u,d)=>{
    const X=o[0]+(x+u)*tx+d*nx,Z=o[2]+(x+u)*tz+d*nz;
    return {height:floor(city,X,Z),kind:city.kindAt(X,Z)};
  };
  const steps=entrySteps(width,o[1]+.063,site)??insideStep(width,o[1]+.063,site);
  if(steps)stoneSteps(b,p,x,steps);
  return steps;
}

export type Notch={x:number;half:number;drop:number};
export function graniteBase(b:Builder,o:V3,tx:number,tz:number,a:number,c:number,m:Look,notch?:Notch){
  const stone=(l:number,r:number,top:number,d:number)=>{
    if(r-l>.002)b.slab(o,tx,tz,l,r,-.9,top,-.3,d,m,{bevel:.012,skip:"db"});
  };
  if(!notch){stone(a,c,.04,.05);return;}
  const l=notch.x-notch.half,r=notch.x+notch.half;
  stone(a,l,.04,.05);
  stone(r,c,.04,.05);
  stone(l,r,.04,-.134);
  b.slab(o,tx,tz,l,r,-.9,.033-notch.drop,-.14,.034,m,{bevel:.004,skip:"db"});
  b.slab(o,tx,tz,l+.006,r-.006,.039,.064,-.201,-.136,speckle,{bevel:.004});
}
