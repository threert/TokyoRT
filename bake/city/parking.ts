// Park against the shop front, including at diagonal windows. Bicycles
// have off-centre meshes. The placement origin may be on the footway
// even when the back wheel would pass through the window behind it.
import type { Builder,Placed } from "./build.ts";
import { kit } from "../kit/index.ts";
import { CELL,WALK,LOT,type City } from "./data.ts";
import { sampleSurface } from "../streets/footing.ts";
import { intersects,outsideDoor } from "./thresholds.ts";
type Bounds=(piece:string)=>readonly number[];
type Ground=Pick<City,"kindAt"|"ground"|"buildingAt"|"onRoad">;
const bikes=/^prop\.(bicycle|scooter)/;
const obstacles=/^(?:prop\.|road\.(?:meter|pole|mast|post|guard|stonepost|lamp|light|cabinet)|foot\.|car\.|in\.(?:rack|wagon|stand)|shop\.(?:board|stand))/;

// Reduced silhouettes can omit a basket or the wheel behind a child
// seat. The source fields retain the bounds of both, including steering.
function footprint(p:Placed,box:Bounds){
  const f=bikes.test(p.piece) && kit[p.piece]?.field?.bounds;
  return f ? [f[0],f[2],f[3],f[5]] : box(p.piece);
}

function rect(p:Placed,[x,z,X,Z]:readonly number[]){
  const a=(x+X)*p.sx*.5,b=(z+Z)*p.sz*.5,s=Math.sin(p.turn),c=Math.cos(p.turn);
  return {x:p.x+a*c+b*s,z:p.z-a*s+b*c,c,s,u:(X-x)*Math.abs(p.sx)*.5+.044,v:(Z-z)*Math.abs(p.sz)*.5+.044};
}
type Rect=ReturnType<typeof rect>;

/** Required translation along the normal of a frame at floor level.
 * Allow for the projecting sill as well as the glass itself. */
export function standOff(r:Rect,frame:Placed){
  const s=Math.sin(frame.turn),c=Math.cos(frame.turn),dx=r.x-frame.x,dz=r.z-frame.z;
  const a=r.c*c+r.s*s,b=r.s*c-r.c*s,x=dx*c-dz*s,z=dx*s+dz*c;
  const h=Math.abs(a)*r.v+Math.abs(b)*r.u,span=.8*Math.abs(frame.sx);
  if(z<-.12 || z-h>.2 || !intersects(x,z,a,b,r.u,r.v,span,.2))return 0;
  return h+.25-z;
}

export function clearWindows(b:Builder,city:Ground,box:Bounds,groundEnd:number) {
  const frames=b.placed.filter(p=>p.piece==="shop.pane");
  if(!frames.length)return;
  const bikesHere=b.placed.filter(p=>bikes.test(p.piece));
  if(!bikesHere.length)return;
  const others=b.placed.filter(p=>obstacles.test(p.piece)||p.piece.startsWith("door."));
  const probes:{x:number;z:number;near:number;index:number}[]=[],levels:number[]=[];
  const moves=new Map<Placed,{p:Placed;i:number}>();
  const gone=new Set<Placed>();
  for(const p of bikesHere){
    const close=frames.filter(f=>Math.abs(p.y-f.y)<.63&&Math.abs(p.x-f.x)<3.2&&Math.abs(p.z-f.z)<3.2);
    if(!close.length)continue;
    const bounds=footprint(p,box),r=rect(p,bounds);
    let by=0,face=close[0];
    for(const f of close){
      const d=standOff(r,f);
      if(d>by){by=d;face=f;}
    }
    if(!by)continue;
    // Try the normal first. A gap nearer the opposite jamb is allowed
    // only if it belongs to the same bay, with no entry or fixture there.
    const c=Math.cos(face.turn),s=Math.sin(face.turn);
    let parked=false;
    for(const shift of [0,-.19,.19,-.39,.39]){
      const q={...p,x:p.x+s*by+c*shift,z:p.z+c*by-s*shift};
      const a=rect(q,bounds);
      if(by>1.05 || close.some(f=>standOff(a,f)))continue;
      const onGround=(u:number,v:number)=>{
        const x=a.x+a.c*u+a.s*v,z=a.z-a.s*u+a.c*v,X=b.ox+x,Z=b.oz+z;
        const k=city.kindAt(X,Z);
        return x>.01&&x<CELL-.01&&z>.01&&z<CELL-.01&&(k===WALK||k===LOT)&&
          !city.buildingAt(X,Z)&&!(k===LOT&&city.onRoad(X,Z))&&Math.abs(city.ground(X,Z)-p.y)<.345;
      };
      if(![-a.u,0,a.u].every(u=>[-a.v,0,a.v].every(v=>onGround(u,v))))continue;
      if(others.some(t=>{
        if(t===p||gone.has(t))return false;
        const o=moves.get(t)?.p??t;
        if(Math.abs(q.y-o.y)>.62||Math.abs(a.x-o.x)>4||Math.abs(a.z-o.z)>4)return false;
        if(o.piece.startsWith("door."))return outsideDoor(q,o,bounds);
        const h=rect(o,footprint(o,box)),x=h.x-a.x,z=h.z-a.z;
        return intersects(x*a.c-z*a.s,x*a.s+z*a.c,h.c*a.c+h.s*a.s,h.s*a.c-h.c*a.s,h.u,h.v,a.u,a.v);
      }))continue;
      const X=a.x+b.ox,Z=a.z+b.oz;
      if(b.fences.some(([x,z,U,V])=>{
        const dx=U-x,dz=V-z,t=Math.max(0,Math.min(1,((X-x)*dx+(Z-z)*dz)/Math.max(.0001,dx*dx+dz*dz)));
        const u=x+t*dx-X,v=z+t*dz-Z;
        return Math.abs(u*a.c-v*a.s)<a.u+.09 && Math.abs(u*a.s+v*a.c)<a.v+.09;
      }))continue;
      moves.set(p,{p:q,i:probes.length});
      for(const u of [-.51,0,.51])probes.push({x:q.x+b.ox+a.c*u,z:q.z+b.oz-a.s*u,near:p.y,index:probes.length});
      parked=true;
      break;
    }
    if(!parked && by>.24)gone.add(p);
  }
  if(probes.length){
    sampleSurface({pos:b.pos,idx:b.idx.slice(0,groundEnd),ox:b.ox,oz:b.oz},probes,levels);
    for(const [p,{p:q,i}] of moves){
      const a=levels[i],h=levels[i+1],d=levels[i+2];
      if(!Number.isFinite(a+h+d)||Math.abs(a-d)>.131||Math.abs(h-(a+d)*.5)>.039){
        gone.add(p);continue;
      }
      p.x=q.x;p.z=q.z;p.y=(a+d)*.5;
      const g=(d-a)/1.02;
      p.slope=[g*Math.cos(p.turn),-g*Math.sin(p.turn)];
    }
  }
  if(gone.size)b.placed.splice(0,b.placed.length,...b.placed.filter(p=>!gone.has(p)));
}
