// A route is laid out in metres once, before dividing it among cells.
// Long runs share the four-tile kit. Crossings already own the dots at
// both ends. Do not start the bars half way through a warning tile.
import { guidanceLines } from "../../src/survey/plazas.ts";
import type { PlanPoint } from "../../src/survey/crossings.ts";
import type { Builder } from "./build.ts";
import { CELL, WALK, type City } from "./data.ts";

type Run = { x:number; z:number; turn:number; length:number; piece:"road.dots"|"road.bars"|"road.bars4" };
type Side = { dx:number; dz:number; length:number };
const half=0.15;
const joint=(a: Side,b: Side)=>Math.acos(Math.max(-1,Math.min(1,a.dx*b.dx+a.dz*b.dz)));
export function guideRuns(line: readonly PlanPoint[]): Run[]{
  const plan: Run[]=[];
  const sides=line.slice(1).map(([X,Z],i)=>{
    const [x,z]=line[i],length=Math.hypot(X-x,Z-z);
    if(!(length>=0.63))throw Error("Overlapping guide junctions");
    return {dx:(X-x)/length,dz:(Z-z)/length,length};
  });
  const ends=line.map((_,i)=>{
    if(i===0||i===sides.length)return {before:half,after:half,warning:false};
    const angle=joint(sides[i-1],sides[i]);
    if(angle>Math.PI/5){
      // Warning pad is square with the outgoing leg. An oblique arrival
      // reaches its corner before it reaches the middle of the near edge.
      const before=0.30*(Math.abs(Math.cos(angle))+Math.abs(Math.sin(angle)));
      return {before,after:0.30,warning:true};
    }
    const trim=half*Math.tan(angle/2);
    return {before:trim,after:trim,warning:false};
  });
  for(const [i,{dx,dz,length}] of sides.entries()){
    const [x,z]=line[i],turn=Math.atan2(-dz,dx);
    if(ends[i].warning){
      for(const u of [-half,half])for(const v of [-half,half]){
        plan.push({x:x+u*dx-v*dz,z:z+u*dz+v*dx,turn,length:0.3,piece:"road.dots"});
      }
    }
    const span=length-ends[i].after-ends[i+1].before;
    if(span<0.2)continue;
    const n=Math.max(1,Math.round(span/0.3)),pitch=span/n;
    for(let k=0;k<n;){
      const count=n-k>=4?4:1,u=ends[i].after+(k+count/2)*pitch;
      plan.push({x:x+u*dx,z:z+u*dz,turn,length:count*pitch,piece:count===4?"road.bars4":"road.bars"});
      k+=count;
    }
  }
  return plan;
}
const paths=guidanceLines.map(guideRuns);
const at=(q: Run,u: number,v: number): PlanPoint=>[q.x+u*Math.cos(q.turn)+v*Math.sin(q.turn),q.z-u*Math.sin(q.turn)+v*Math.cos(q.turn)];
export function onPavement(q: Run,kind: (x: number,z: number)=>number,house: (x: number,z: number)=>number){
  const n=Math.ceil(q.length/0.145);
  for(let k=0;k<=n;k++)for(const t of [-0.14,0,0.14]){
    const [x,z]=at(q,q.length*(k/n-0.5),t);
    if(kind(x,z)!==WALK || house(x,z))return false;
  }
  return true;
}
/** Reserve before bins, guide boards and bicycle racks. Ownership by
 * centre avoids duplicate tiles where a long run straddles two cells. */
export function guidance(b: Builder,city: City,here: (x:number,z:number)=>boolean,take: (x:number,z:number,r:number)=>void){
  for(const plan of paths) {
    if(!plan.some(q=>Math.abs(q.x-b.ox-CELL/2)<=CELL/2+2 && Math.abs(q.z-b.oz-CELL/2)<=CELL/2+2))continue;
    if(!plan.every(q=>onPavement(q,(x,z)=>city.kindAt(x,z),(x,z)=>city.buildingAt(x,z))))continue;
    for(const q of plan){
      const {x,z,turn,length,piece}=q;
      if(x<b.ox-2||x>b.ox+CELL+2||z<b.oz-2||z>b.oz+CELL+2)continue;
      const n=piece==="road.bars4"?4:1;
      for(let i=0;i<n;i++)take(...at(q,((i+0.5)/n-0.5)*length,0),0.24);
      if(here(x,z))b.put(piece,x,city.ground(x,z)+0.15+(piece==="road.dots"?0.006:0.001),z,turn,{sx:length/(n*0.3)});
    }
  }
}
