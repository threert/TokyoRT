import { look, Builder, placedMesh, type Look, type Placed, type V3 } from "./build.ts";
import { DINING, EMISSIVE, INDOOR, layer } from "../layers.ts";
import { interior } from "../kit/interior.ts";
import { localRays } from "./close-shade.ts";
import { diningTint,seatLight,stoolTint } from "../../src/fixtures.ts";
import type { MeshData } from "@threert/three/virtual";
import { reduced } from "./far.ts";

/** The standard street shell leaves out stools and simplifies a table
 * down to its top. Keep a closer silhouette only in the tagged room.
 * Nothing about the instanced kit or its use elsewhere has to change. */
export function diningShadows(items:Placed[]) {
  const shapes=new Map<string,MeshData>(),result=new Map<Placed,MeshData>();
  for(const p of items){
    const tag=p.tint>>>24;
    if(tag<128||tag>=180)continue;
    if(p.piece!=="in.stool"&&p.piece!=="in.table"&&p.piece!=="in.bar")continue;
    let shape=shapes.get(p.piece);
    if(!shape){
      const original=interior[p.piece]?.mesh?.();
      if(!original)continue;
      shape=reduced(original,.005,.024);
      shapes.set(p.piece,shape);
    }
    result.set(p,shape);
  }
  return result;
}

// Light which the tracing pass can see, at the openings of the fixtures
// used by bake/kit/interior.ts. The actual lamp meshes stay instanced.
export function diningEmitters(b:Builder,items:Placed[],gain:number) {
  for(const p of items) {
    const cap=p.piece==="in.pendant";
    if(!cap && p.piece!=="in.spots")continue;
    const x=p.x+b.ox,y=p.y-(cap?.964:.207)*p.sy,z=p.z+b.oz;
    const c=Math.cos(p.turn),s=Math.sin(p.turn);
    const a=cap?.135:.092,v=cap?0:.05,u=cap?[0]:[-.45,0,.45];
    const m=look(cap?0xffdda9:0xffefdb, EMISSIVE,.5,gain*(cap?.82:.29));
    const at=(i:number,j:number):[number,number,number]=>[x+i*c+j*s,y,z-i*s+j*c];
    for(const t of u)b.glows.quad(at(t-a,v-a),at(t+a,v-a),at(t+a,v+a),at(t-a,v+a),m);
  }
}

type Finish={floor:Look;side:Look;back:Look;top:Look};
export function diningFinish(f:Finish,display=false):Finish {
  const panel=(m:Look):Look=>({...m,layer:DINING,extra:m.layer+(display?64:0)});
  return {floor:panel(f.floor),back:panel(f.back),side:panel(f.side),top:panel(f.top)};
}

type Local=(u:number,d:number,v:number)=>V3;
type Stock={vertex:number;index:number;limit:number};
type Pending={stock?:Stock;items:Placed[];from:number;end:number;at:Local;l:number;r:number;near:number;rear:number;h:number;gain:number};
const queue=new WeakMap<Builder,Pending[]>();
/** The doorway pass can still remove tables. Resolve occlusion only when
 * the final furniture list is known, and only for this room's vertices. */
export function requestDining(b:Builder,items:Placed[],from:number,at:Local,l:number,r:number,near:number,rear:number,h:number,gain:number,stock?:Stock){
  const rooms=queue.get(b)??[];
  rooms.push({items,stock,from,end:b.pos.length/3,at,l,r,near,rear,h,gain});
  queue.set(b,rooms);
}
export function finishDining(b:Builder){
  const rooms=queue.get(b);
  if(!rooms)return;
  queue.delete(b);
  const live=new Set(b.placed);
  for(const q of rooms){
    const items=q.items.filter(p=>live.has(p));
    diningEmitters(b,items,q.gain);
    diningTransfer(b,items,q.from,q.at,q.l,q.r,q.near,q.rear,q.h,q.gain,q.end,q.stock);
    const shades=items.filter(p=>p.piece==="in.pendant");
    for(const p of items) {
      const type=p.piece.slice(3);
      if(!Object.hasOwn(seatLight,type))continue;
      let best=type==="stool"?.79:.18,lamp:Placed|undefined;
      for(const s of shades){
        const d=Math.hypot(s.x-p.x,s.z-p.z);
        if(d<best){best=d;lamp=s;}
      }
      if(!lamp)continue;
      const opening=lamp.y-.964-(type==="pendant"?q.at(q.l,q.near,0)[1]:p.y);
      if(type==="stool"){
        const x=lamp.x-p.x,z=lamp.z-p.z,c=Math.cos(p.turn),s=Math.sin(p.turn);
        p.tint=stoolTint(p.tint,opening,x*c-z*s,x*s+z*c);
      }else p.tint=diningTint(p.tint,seatLight[type as keyof typeof seatLight],opening);
    }
  }
}
const disk=(n:number)=>Array.from({length:n},(_,k)=>{
  const a=k*2.399963229728653,r=Math.sqrt((k+.5)/n);
  return [r*Math.cos(a),r*Math.sin(a),Math.sqrt(1-r*r)];
});
const dome=disk(32),lampDisk=disk(10),floorDome=disk(20),spotDisk=disk(4);
// Integrate over a small receiver as well as the opening of the lamp.
// Permuting the two disks avoids tracing parallel rays. Keep the kernel
// narrower than a chair leg so it doesn't erase the contact.
const footDisk=disk(lampDisk.length).map((_,i)=>lampDisk[(i*7+3)%lampDisk.length]);
// Shelves and garments are part of the static shop mesh. Keep the
// original topology and the UVs of all lettering and labels.
function includeStock(b:Builder,shadow:Builder,stock:Stock,end:number){
  const first=stock.vertex,offset=shadow.pos.length/3-first;
  for(let i=first;i<end;i++){
    const f=i*4,k=i*3,l=b.surf[f+3];
    shadow.vertex(b.pos[k]+b.ox,b.pos[k+1],b.pos[k+2]+b.oz,
      b.nor[k],b.nor[k+1],b.nor[k+2],{layer:l,tint:b.surf.slice(f,f+3) as V3,rough:0,extra:0});
    if(l===INDOOR||l===layer.wood||l===layer.plaster||l===layer.paint){
      b.surf[f+3]=DINING;
      b.paint[f+3]=l+64;
    }
  }
  for(let j=stock.index;j<stock.limit;j++){
    const i=b.idx[j];
    if(i<first||i>=end)throw new RangeError("Shop topology crosses the lining");
    shadow.idx.push(i+offset);
  }
}

/** Fixed diffuse transfer to room surfaces. There is no camera or time
 * of day in the bake. The ceiling, aperture, metal feet and the underside
 * of every seat take part, including parts culled from distant ray meshes.
 * Instancing, materials and the walkable surface are left intact. */
export function diningTransfer(b:Builder,items:Placed[],first:number,at:Local,
  left:number,right:number,near:number,rear:number,h:number,gain:number,end=b.pos.length/3,stock?:Stock) {
  const shadow=new Builder(b.ox,b.oz),m=look(0x6e5241,0);
  const finish=(i:number)=>({...m,tint:b.surf.slice(i*4,i*4+3) as V3});
  const floor=finish(first);
  let wall=m;
  for(let i=first;i<end;i++)if(b.surf[4*i+3]===DINING&&Math.abs(b.nor[i*3+1])<.1){wall=finish(i);break;}
  const a=at(left,near,0),c=at(right,near,0),d=at(right,rear,0),e=at(left,rear,0);
  const up=(p:V3):V3=>[p[0],p[1]+h,p[2]];
  shadow.quad(a,c,d,e,floor);shadow.quad(up(a),up(e),up(d),up(c),m);
  for(const [u,v] of [[c,d],[d,e],[e,a]])shadow.quad(v,u,up(u),up(v),wall);
  const sources:number[][]=[];
  for(const p of items) {
    const cap=p.piece==="in.pendant";
    if(cap||p.piece==="in.spots"){
      const s=Math.sin(p.turn),c=Math.cos(p.turn);
      for(const u of cap?[0]:[-.45,0,.45]){
        const v=cap?0:.05;
        sources.push([p.x+u*c+v*s,p.y-(cap?.964:.207)*p.sy,p.z-u*s+v*c,cap?.145:stock?.071:.042,cap?1.47:stock?.52:.32]);
      }
    }
    if(/^in\.(table|bar|stool|liquor\d*|pendant)$/.test(p.piece)){
      const part=interior[p.piece]?.mesh?.();
      if(part)shadow.add(placedMesh(part,p));
    }
  }
  if(stock)includeStock(b,shadow,stock,end);
  const hemisphere=stock?floorDome:dome,source=stock?spotDisk:lampDisk;
  // Put the same total flux into a softer skirt and a narrower centre.
  // t is cos² from the optical axis. Integral over t in [0,1] stays .58.
  // Use the very same spread when evaluating the first diffuse return.
  // The recessed dining shade is darker at glancing angles.
  // Integral from 0 to 1 stays at .5 for the pendants.
  const beam=(t:number)=>stock ? .15+.22*t+2.56*t**7 : 2*t*t*t;
  const query=localRays(shadow,0);
  if(!query)return;
  const P=b.pos,N=b.nor,W=right-left,tx=(c[0]-a[0])/W,tz=(c[2]-a[2])/W;
  const S=at(left,near+1,0),outX=a[0]-S[0],outZ=a[2]-S[2];
  const ax=a[0]-b.ox,az=a[2]-b.oz,ay=a[1];
  // Estimate one diffuse return from the surfaces the room lamps reach.
  // Cache only *secondary* irradiance in coarse patches. A chair leg or
  // plate still casts its shadow in the original, full resolution mesh.
  const patches=new Map<number,number>();
  // Blockers are two-sided, radiant surfaces are not. A ray that starts
  // under a thin steel foot may hit the back of its illuminated top.
  // Test the actual face, since the rim normal is smooth across the lip.
  const normals=new Float32Array(shadow.idx.length);
  for(let j=0;j<shadow.idx.length;j+=3){
    const p=shadow.pos,a=shadow.idx[j]*3,b=shadow.idx[j+1]*3,c=shadow.idx[j+2]*3;
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
    const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u,length=Math.hypot(X,Y,Z);
    if(length>1e-10){normals[j]=X/length;normals[j+1]=Y/length;normals[j+2]=Z/length;}
  }
  function reflected(x:number,y:number,z:number,v:number,rx:number,ry:number,rz:number) {
    const p=shadow.idx[v]*4;
    const nx=normals[v],ny=normals[v+1],nz=normals[v+2];
    if(ny<-.7||nx*rx+ny*ry+nz*rz>=0)return 0;
    // The hybrid specular pass handles metal reflections. Only transport
    // the non-metal fraction as diffuse light, outside the patch cache.
    const diffuse=shadow.surf[p+3]===layer.metal?1-shadow.paint[p+3]/255:1;
    const face=(Math.round(nx)+1)*9+(Math.round(ny)+1)*3+Math.round(nz)+1;
    const u=Math.round(9*(x-ax)),w=Math.round(9*(z-az)),row=Math.round(9*(y-ay));
    const L=shadow.surf[p]*.26+shadow.surf[p+1]*.64+shadow.surf[p+2]*.1;
    const key=((((u+512)*1024+w+512)*256+row)*27+face)*256+Math.round(L);
    const cached=patches.get(key);
    if(cached!==undefined)return cached*diffuse;
    let light=0;
    for(const [cx,cy,cz,,power] of sources) {
      const dx=cx-x,dy=cy-y,dz=cz-z;
      if(dy<=.01)continue;
      const rr=dx*dx+dy*dy+dz*dz,nd=nx*dx+ny*dy+nz*dz;
      if(nd<=0)continue;
      const value=power*nd*dy*beam(dy*dy/rr)/(rr*rr);
      if(value<.006)continue;
      const d=Math.sqrt(rr);
      if(query!(x+nx*.002,y+ny*.002,z+nz*.002,dx/d,dy/d,dz/d,d-.004)>=d-.004)light+=value;
    }
    // The sample direction already follows a cosine-weighted hemisphere.
    const value=Math.min(light,1.42)*(L/255)**2.2;
    patches.set(key,value);
    return value*diffuse;
  }
  const flood=new Float32Array(end-first);
  const reachAll=Math.min(13,Math.hypot(W,rear-near,h)+.06);
  for(let i=first;i<end;i++){
    if(b.surf[i*4+3]!==DINING)continue;
    const nx=N[3*i],ny=N[3*i+1],nz=N[3*i+2];
    // Keep a sample just inside a corner even on an oblique street.
    const X=P[3*i]-ax,Z=P[3*i+2]-az;
    const u=Math.min(W-.004,Math.max(.004,X*tx+Z*tz));
    const z0=Math.min(rear-near-.004,Math.max(0,-X*outX-Z*outZ));
    const object=!!stock&&i>=stock.vertex,offset=object?.0018:0;
    // Only an upward lining at the actual floor height can carry a
    // board direction. Keep the finish and room flags in paint.a.
    // The floor shader derives roughness from the grain and the joints.
    if(!object && ny>.99 && Math.abs(P[3*i+1]-ay)<.01){
      const face=b.paint[4*i+3]%64;
      if(face===layer.concrete || face===layer.concreteWorn || face===layer.wood){
        b.paint[4*i+3]|=128;
        b.paint[4*i]=Math.round(Math.atan2(-tz,tx)*256/Math.PI)&255;
      }
    }
    const x=ax+u*tx-z0*outX+nx*offset,z=az+u*tz-z0*outZ+nz*offset;
    const y=Math.min(ay+h-.004,Math.max(ay+.004,P[3*i+1]))+ny*offset;
    const footprint=!stock&&ny>.99&&Math.abs(y-ay)<.01?.012:0;
    let direct=0;
    for(const [cx,cy,cz,r,power] of sources) {
      const dx=cx-x,dy=cy-y,dz=cz-z;
      if(dy<=0)continue;
      const rr=dx*dx+dy*dy+dz*dz,nd=nx*dx+ny*dy+nz*dz;
      if(nd<=0)continue;
      // A downward luminous disk recessed in a shade. The cosine law
      // and inverse square distance give the soft boundary of the pool.
      const t=dy*dy/rr,w=power*nd*dy*beam(t)/(rr*rr);
      if(w<(stock?.003:.0013))continue;
      let visible=0;
      for(let index=0;index<source.length;index++){
        const [j,k]=source[index];
        const a=footprint*footDisk[index][0],b=footprint*footDisk[index][1];
        const ux=a*tx+b*outX,uz=a*tz+b*outZ;
        const X=dx+r*(j*tx+k*outX)-ux,Z=dz+r*(j*tz+k*outZ)-uz;
        const R=Math.sqrt(X*X+dy*dy+Z*Z),end=R-.002;
        if(query(x+ux,y,z+uz,X/R,dy/R,Z/R,end,true)>=end)visible++;
      }
      direct+=w*(visible/source.length);
    }
    const span=Math.hypot(nx,nz),tx1=span<.001?tx:nz/span,tz1=span<.001?tz:-nx/span;
    const ux=ny*tz1,uy=nz*tx1-nx*tz1,uz=-ny*tx1;
    // Vary the direction of the local sky samples from one floor
    // point to its neighbour. Fixed directions imprint the same image
    // of a bright reflector repeatedly across a metre of floor.
    const phase=(.06711056*Math.round(u*52)+.00583715*Math.round(z0*52))%1;
    const turn=footprint ? 6.2831853*((52.982*phase)%1) : 0;
    const ct=Math.cos(turn),st=Math.sin(turn);
    let shade=0,sky=0,scatter=0;
    for(const [x1,x2,l] of hemisphere){
      const j=x1*ct-x2*st,k=x1*st+x2*ct;
      const dx=j*tx1+k*ux+nx*l,dy=k*uy+ny*l,dz=j*tz1+k*uz+nz*l;
      const dot=dx*outX+dz*outZ;
      const dist=dot>.0001?z0/dot:Infinity;
      const v=y-ay+dist*dy,s=u+dist*(tx*dx+tz*dz);
      const sees=dist<8&&s>0&&s<W&&v>.08&&v<h-.37;
      const hit=query(x,y,z,dx,dy,dz,reachAll),face=query.face();
      if(face>=0)scatter+=reflected(x+hit*dx,y+hit*dy,z+hit*dz,face,dx,dy,dz);
      shade+=Math.max(0,1-hit/.87);
      if(sees&&hit>=dist)sky+=1;
    }
    b.paint[i*4+1]=Math.round(255*sky/hemisphere.length);
    // A rack of overlapping spotlights can exceed one. A hard clip
    // flattens the bright part of the floor into a uniform slab.
    const exposure=direct*gain;
    b.uv[i*2]=Math.sqrt(stock ? exposure/(1+.54*exposure) : 1-Math.exp(-1.1*exposure));
    b.uv[i*2+1]=Math.max(0,1-shade/hemisphere.length);
    flood[i-first]=gain*scatter/hemisphere.length;
  }
  // Smooth the slowly varying return along each panel, never across
  // unrelated surfaces. Direct penumbras and ambient contact stay intact.
  const pairs:number[]=[];
  for(let t=b.idx.length-3;t>=0;t-=3){
    const a=b.idx[t],c=b.idx[t+1],e=b.idx[t+2];
    if(a<first&&c<first&&e<first)break;
    if(Math.min(a,c,e)<first||Math.max(a,c,e)>=end||b.surf[a*4+3]!==DINING)continue;
    pairs.push(a-first,c-first,c-first,e-first,e-first,a-first);
  }
  const count=new Float32Array(flood.length),sum=new Float32Array(flood.length);
  for(let pass=0;pass<3;pass++){
    sum.fill(0);count.fill(0);
    for(let i=0;i<pairs.length;i+=2){
      const a=pairs[i],c=pairs[i+1];
      sum[a]+=flood[c];count[a]++;sum[c]+=flood[a];count[c]++;
    }
    for(let i=0;i<sum.length;i++)flood[i]=(sum[i]+flood[i]*3)/(count[i]+3);
  }
  for(let i=first;i<end;i++)if(b.surf[i*4+3]===DINING){
    b.paint[4*i+2]=Math.round(255*Math.sqrt(Math.min(1,flood[i-first]*4)));
  }
}
