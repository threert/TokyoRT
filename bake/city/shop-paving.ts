// Short setbacks between a shop and its pavement. These are part of the
// approach to the windows. A sign high on an office, or a street across
// the road, does not establish a pedestrian frontage.
import { walls } from "../../src/elevations.ts";
import { CELL, LOT, WALK, type City } from "./data.ts";
import { clip, snap, type Pt, type Multi } from "./cut.ts";
import { groundFascia } from "./shop-signs.ts";

type Street = Pick<City, "kindAt"|"buildingAt">;
export type Bay = { x: number; z: number; tx: number; tz: number; width: number };
const depth=2.55;
export function setback(city: Street, f: Bay) {
  const {x,z,tx,tz,width}=f;
  const at=(u: number,v: number): Pt=>[x+tx*u-tz*v,z+tz*u+tx*v];
  const result: Multi=[];
  const n=Math.max(1,Math.ceil(width/1.2));
  let start=-1;
  for(let i=0;i<=n;i++) {
    let access=false;
    if(i<n)for(let v=0.24;v<=depth+0.01;v+=0.23) {
      const [a,c]=at((i+0.5)*width/n,v);
      const kind=city.kindAt(a,c);
      if(kind!==LOT && kind!==WALK)break;
      if(v>0.56 && city.buildingAt(a,c))break;
      if(kind===WALK){access=true;break;}
    }
    if(access && start<0)start=i;
    if(!access && start>=0){
      const l=start*width/n-0.18,r=i*width/n+0.18;
      result.push([[at(l,-0.37),at(r,-0.37),at(r,depth),at(l,depth)].map(([a,c]): Pt=>[snap(a),snap(c)])]);
      start=-1;
    }
  }
  return result;
}

/** Return only unassigned pieces of a lot. All other polygons have already
 * been cut away, including kerbs, streets, paid parking and public paving. */
export function shopPaving(city: City,x0: number,z0: number,available: Multi) {
  const all: Multi=[];
  const add=(f: Bay)=>{
    const {x,z,tx,tz,width}=f, X=x+tx*width,Z=z+tz*width;
    if(Math.min(x,X)>x0+CELL+3 || Math.max(x,X)<x0-3 ||
       Math.min(z,Z)>z0+CELL+3 || Math.max(z,Z)<z0-3)return;
    all.push(...setback(city,f));
  };
  if(!available.length)return [];
  for(const w of walls) {
    if(!w.entrance && !w.shutterEnd && (w.door===undefined ||
       !["shelves","lobby","window","cafe"].includes(w.bands[0]?.[1])))continue;
    add({x:w.from[0],z:w.from[1],tx:w.tx,tz:w.tz,width:w.width});
  }
  // Only a street-level fascia can extend a paved shop approach onto
  // otherwise unassigned land. A house without one keeps its own yard.
  for(const t of city.around(x0,z0,x0+CELL,z0+CELL,22))for(const s of t.signs){
    if(!groundFascia(s) || Math.abs(s.x-x0-CELL/2)>CELL/2+s.w/2+3 ||
       Math.abs(s.z-z0-CELL/2)>CELL/2+s.w/2+3 || s.y-city.ground(s.x,s.z)>5.55)continue;
    add({x:s.x-s.nz*s.w/2,z:s.z+s.nx*s.w/2,tx:s.nz,tz:-s.nx,width:s.w});
  }
  if(!all.length)return [];
  const strips=clip("union",[all[0]],...all.slice(1).map(p=>[p]));
  return clip("intersection",available,strips);
}
