// A pedestrian shot needs the top of the actual ground triangles. The
// height field also describes the road under paint, kerbs and pavers.
import { Builder } from "../city/build.ts";
import { ground } from "../city/ground.ts";
import type { City } from "../city/data.ts";
import { CELL } from "../city/data.ts";

export type Station = { x:number;z:number };
type Sample = Station & { index:number;near:number };

/** Intersect vertical rays in local coordinates. Ignore overpasses and
 * buried faces, and fail a capture if the paving is genuinely missing. */
export function sampleSurface(b:Pick<Builder,"ox"|"oz"|"idx"|"pos">,stations:Sample[],result:number[]){
  const {pos,idx,ox,oz}=b;
  const bins=Array.from({length:256},()=>[] as Sample[]);
  const at=(x:number)=>Math.max(0,Math.min(15,Math.floor(16*x/CELL)));
  for(const q of stations)bins[at(q.x-ox)+16*at(q.z-oz)].push(q);
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i]*3,r=idx[i+1]*3,c=idx[i+2]*3;
    const x0=pos[a],x1=pos[r],x2=pos[c],z0=pos[a+2],z1=pos[r+2],z2=pos[c+2];
    const A=x1-x0,B=x2-x0,C=z1-z0,D=z2-z0,det=A*D-B*C;
    if(Math.abs(det)<1e-10)continue;
    const L=at(Math.min(x0,x1,x2)),R=at(Math.max(x0,x1,x2));
    const T=at(Math.min(z0,z1,z2)),H=at(Math.max(z0,z1,z2));
    for(let l=L;l<=R;l++)for(let t=T;t<=H;t++)for(const q of bins[l+16*t]){
      const x=q.x-ox-x0,z=q.z-oz-z0,u=(x*D-z*B)/det,v=(z*A-x*C)/det;
      if(u<-.00001||v<-.00001||u+v>1.00001)continue;
      const y=pos[a+1]*(1-u-v)+pos[r+1]*u+pos[c+1]*v;
      if(Math.abs(y-q.near)>.55)continue;
      if(!Number.isFinite(result[q.index])||y>result[q.index])result[q.index]=y;
    }
  }
}

export function footing(city:City,points:Station[]){
  const cells=new Map<string,{b:Builder;samples:Sample[]}>();
  points.forEach(({x,z},index)=>{
    const X=Math.floor(x/CELL),Z=Math.floor(z/CELL),key=X+"_"+Z;
    if(!cells.has(key))cells.set(key,{b:new Builder(X*CELL,Z*CELL),samples:[]});
    cells.get(key)!.samples.push({x,z,index,near:city.ground(x,z)});
  });
  const result=Array(points.length).fill(NaN);
  for(const {b,samples} of cells.values()){
    ground(b,city);
    sampleSurface(b,samples,result);
    cells.delete(b.ox/CELL+"_"+b.oz/CELL);
  }
  const missed=result.findIndex(y=>!Number.isFinite(y));
  if(missed>=0)throw Error("Missing walking surface at station "+missed);
  return result as number[];
}
