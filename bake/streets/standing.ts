// A walk still can be on a mapped footway and yet be inside the phone
// booth. Use the placement and the off-centre bounds from the installed
// kit, in the same convention as the door and display audits.
import { join } from "node:path";
import { directory, readPages } from "./pack.ts";
import { json } from "./install.ts";
import { key } from "./cache.ts";
import type { City } from "../city/data.ts";
export type Occupant = {
  x:number; y:number; z:number; turn:number; sx:number; sy:number; sz:number;
  bounds:{ center:readonly number[]; size:readonly number[] };
};

export function handcarts(ox:number,oz:number,loads:readonly import("../../src/street-format.ts").Delivery[]=[]){
  return loads.map(([u,v,y,turn,w,d])=>({name:"delivery.cart",x:ox+u,z:oz+v,y,turn,sx:1,sy:1,sz:1,
    bounds:{center:[0,.46,0],size:[w,.92,d]}}));
}

export function streetObstacle(piece:string) {
  return /^(?:prop\.|road\.(?:cabinet|post|stonepost|chain|guard|meter|mast|bollard|soft|pole|transformer|light|lamp|signal|pedsignal|noparking|limit|stop|crossing|mirror)|in\.(?:stand|wagon|cartons)|shop\.(?:board|stand))/.test(piece);
}

/** Signed ground clearance for a standing observer. A negative number
 * rejects the pose. This is a conservative sampling test, not physics. */
export function bodyClearance(item:Occupant,x:number,y:number,z:number,radius=.24,height=1.76) {
  const {center,size}=item.bounds;
  const bottom=item.y+center[1]*item.sy, half=size[1]*Math.abs(item.sy)/2;
  if(bottom+half<=y+.055 || bottom-half>=y+height)return Infinity;
  const dx=x-item.x,dz=z-item.z,c=Math.cos(item.turn),s=Math.sin(item.turn);
  const a=Math.abs(dx*c-dz*s-center[0]*item.sx)-size[0]*Math.abs(item.sx)*.5;
  const b=Math.abs(dx*s+dz*c-center[2]*item.sz)-size[2]*Math.abs(item.sz)*.5;
  return Math.hypot(Math.max(a,0),Math.max(b,0))+Math.min(0,Math.max(a,b))-radius;
}

type Part = Occupant & {name:string};
type Mesh = Occupant["bounds"] & {name:string};
const shoulders=Array.from({length:12},(_,k)=>[.24*Math.cos(k*Math.PI/6),.24*Math.sin(k*Math.PI/6)]);

/** Only the standing position is tested. A tree, shutter or parked
 * bicycle in the picture is still part of the street being evaluated. */
export function standingRoom(city:Pick<City,"ground"|"buildingAt">,x:number,z:number) {
  const y=city.ground(x,z);
  return !city.buildingAt(x,z) && shoulders.every(([u,v])=>
    !city.buildingAt(x+u,z+v) && Math.abs(city.ground(x+u,z+v)-y)<=.22);
}

/** Read only the instance stream. Cache nearby cells during a walk and
 * keep memory bounded when a review covers several square kilometres. */
export function obstacles(dir:string,files:Set<string>,source:string) {
  const kit=json<{meshes:Mesh[]}>(join(dir,"city/kit.json")).meshes;
  const mapped=kit.map(m=>streetObstacle(m.name));
  const cache=new Map<string,Promise<Part[]>>();
  const read=async(id:string)=>{
    const path=join(dir,"seed",id+".cell"), d=await directory(path), {x,z,side}=d.cell;
    if(d.source!==source || key(x,z)!==id) throw Error("Unmatched cell "+id);
    const list:Part[]=handcarts(x*64,z*64,side.loads);
    for(const [u,v,y,turn] of side.cases??[])list.push({
      name:"shop.case",x:x*64+u,z:z*64+v,y,turn,sx:1,sy:1,sz:1,
      bounds:{center:[0,.805,0],size:[1.08,1.61,.36]}
    });
    if(!side.parts)return list;
    const b=await readPages(path,d,side.offset+side.placed,side.parts*40);
    const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
    for(let j=0;j<b.byteLength;j+=40){
      const k=v.getUint16(j+32,true);
      if(!mapped[k])continue;
      const f=(i:number)=>v.getFloat32(j+i*4,true);
      const part=kit[k];
      list.push({name:part.name,bounds:part,x:x*64+f(0),y:f(1),z:z*64+f(2),
        turn:f(3),sx:f(4),sy:f(5),sz:f(6)});
    }
    return list;
  };
  return async(x:number,y:number,z:number)=>{
    for(let i=Math.floor((x-8)/64);i<=Math.floor((x+8)/64);i++)
      for(let j=Math.floor((z-8)/64);j<=Math.floor((z+8)/64);j++){
        const id=key(i,j);
        if(!files.has(id))return "uncached";
        let pending=cache.get(id);
        if(!pending){
          if(cache.size>=48)cache.delete(cache.keys().next().value!);
          pending=read(id);cache.set(id,pending);
        }
        for(const item of await pending){
          if(Math.abs(item.x-x)>8||Math.abs(item.z-z)>8)continue;
          if(bodyClearance(item,x,y,z)<0)return item.name;
        }
      }
  };
}
