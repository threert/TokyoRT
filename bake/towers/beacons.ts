// The distant city places its two lights over the farthest corners of a
// footprint. On a multi-tier tower the highest roof may be a hundred metres
// away. Choose supported positions with a setback inside a flat roof triangle.
import { towerFinish } from "../../src/tower-details.ts";
import earcut from "earcut";
import type { Building } from "../city/data.ts";
import type { Tower } from "./survey.ts";
import type { RoofLight } from "../../src/rooflights.ts";

export type Beacon = { light: RoofLight; foot: number };
export function lamps(q:Building, t:Tower):Beacon[] {
  if(q.height<=60 || !q.polygons.length)return [];
  const outline=q.polygons[0][0];
  const farthest=(x:number,z:number)=>{
    let a=0,far=-1;
    for(let i=0;i<outline.length;i+=2){
      const d=Math.hypot(outline[i]-x,outline[i+1]-z);
      if(d>far){far=d;a=i;}
    }
    return a;
  };
  const a=farthest(q.x,q.z), b=farthest(outline[a],outline[a+1]);
  const choices:[number,number,number][]=[];
  for(const r of q.surfaces){
    if(!r.roof)continue;
    const coords:number[]=[],heights:number[]=[],holes:number[]=[];
    for(const ring of r.rings){
      if(coords.length)holes.push(coords.length/2);
      for(let i=0;i<ring.length;i+=3){coords.push(ring[i],ring[i+2]);heights.push(ring[i+1]);}
    }
    const low=Math.min(...heights),hi=Math.max(...heights);
    if(low<t.top-9||hi-low>.16)continue;
    const index=earcut(coords,holes);
    for(let k=0;k<index.length;k+=3){
      const edges=[0,1,2].map(i=>index[i+k]*2);
      const x=edges.map(i=>coords[i]),z=edges.map(i=>coords[i+1]);
      const area2=Math.abs((x[1]-x[0])*(z[2]-z[0])-(z[1]-z[0])*(x[2]-x[0]));
      if(area2<1.5)continue;
      // Minimum barycentric weight = desired setback / height to
      // that side. No fixtures on narrow strips, holes or slopes.
      const m=[0,1,2].map(i=>{const j=(i+1)%3,k=(i+2)%3;return .79*Math.hypot(x[j]-x[k],z[j]-z[k])/area2});
      const free=1-m[0]-m[1]-m[2];if(free<0)continue;
      const offset=(v:number[],i:number)=>m[0]*v[0]+m[1]*v[1]+m[2]*v[2]+free*v[i];
      for(const i of [0,1,2]){
        const X=offset(x,i),Z=offset(z,i);
        if(t.plant?.some(p=>Math.abs(p.y-hi)<.5&&Math.hypot(X-p.x,Z-p.z)<.52+Math.hypot(p.width,p.depth)/2))continue;
        choices.push([X,hi,Z]);
      }
    }
  }
  const result:Beacon[]=[];
  for(const i of [a,b]){
    const ox=q.x+(outline[i]-q.x)*.94,oz=q.z+(outline[i+1]-q.z)*.94;
    const score=([x,y,z]:number[])=>Math.hypot(ox-x,oz-z)+Math.abs(t.top-y)*1.35;
    const p=choices.sort((c,d)=>score(c)-score(d)).find(([x,,z])=>result.every(l=>Math.hypot(x-l.light[3],z-l.light[5])>7));
    if(!p)continue;
    const [x,y,z]=p;
    const height=towerFinish(t.name).mast ?? Math.min(3.2,1.85+Math.max(0,t.top-y));
    result.push({foot:y,light:[ox,q.base+q.height+1.2,oz,x,y+height,z]});
  }
  return result;
}
