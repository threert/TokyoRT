// Integrate the projected solid angle of each fluorescent strip over
// the actual shelf contents, once at generation. The returns stay in
// material space. The shader still computes skylight, specular and rain.
import { CASE_DECK, CASE_WAX } from "../layers.ts";
import type { Builder, Look, V3 } from "./build.ts";
import type { Plane } from "./text.ts";
import { localRays } from "./close-shade.ts";

export const stripHeights=[1.53,1.164,.822] as const;
/** A planar receiver subdivided only where the light changes quickly. */
export function receiver(b:Builder,a:V3,u:V3,v:V3,n:V3,W:number,H:number,m:Look){
  const start=b.pos.length/3;
  for(let j=0;j<=H;j++)for(let i=0;i<=W;i++){
    const k=b.vertex(a[0]+u[0]*i/W+v[0]*j/H,a[1]+u[1]*i/W+v[1]*j/H,
      a[2]+u[2]*i/W+v[2]*j/H,...n,m);
    if(k>=start+W+1&&i){
      b.tri(k-W-2,k-W-1,k);b.tri(k-W-2,k,k-1);
    }
  }
}

const samples=20;
const open=Array.from({length:24},(_,k)=>{
  const t=k*2.3999632297,r=Math.sqrt((k+.5)/24);
  return [r*Math.sin(t),r*Math.cos(t),Math.sqrt(1-r*r)];
});
/** Integrate cosine-weighted radiance. Distances, normals and rays
 * use the same cell space as the receiver geometry, even on an oblique
 * street. A plate screened by a shelf cannot see a tube above it. */
export function stripLight(b:Builder,p:Plane,fromIndex:number,fromVertex:number){
  const query=localRays(b,fromIndex);
  if(!query)return;
  const {pos:P,nor:N,uv}=b;
  const x0=p.o[0]-b.ox,z0=p.o[2]-b.oz,y0=p.o[1];
  const samplesAt=stripHeights.map(h=>[-.1,.1015].flatMap((d,k)=>
    Array.from({length:samples},(_,j)=>{
      const u=(j+.5)*.95/samples-.475;
      const z=d+(((j*7)%13)/12-.5)*(k?.021:.031);
      return [x0+u*p.tx+z*p.nx,y0+h-.0285,z0+u*p.tz+z*p.nz,
        .95*(k?.023:.037)/samples*(k?1:.55)];
    })));
  for(let i=fromVertex;i<P.length/3;i++){
    const layer=b.surf[i*4+3];
    if(layer<CASE_WAX||layer>CASE_DECK)continue;
    const X=N[3*i],Y=N[3*i+1],Z=N[3*i+2],n=Math.hypot(X,Y,Z);
    if(!(n>.05))continue;
    const nx=X/n,ny=Y/n,nz=Z/n;
    const x=P[3*i]+nx*.00048,y=P[3*i+1]+ny*.00048,z=P[3*i+2]+nz*.00048;
    const height=y-y0,shelf=height>1.176?0:height>.834?1:2;
    let power=0,mx=0,my=0,mz=0;
    for(const [cx,cy,cz,area] of samplesAt[shelf]){
      const dx=cx-x,dy=cy-y,dz=cz-z;
      if(dy<=.0001)continue;
      const cosine=nx*dx+ny*dy+nz*dz;
      if(cosine<=0)continue;
      const r2=dx*dx+dy*dy+dz*dz,r=Math.sqrt(r2);
      const end=r-.0006;
      if(query(x,y,z,dx/r,dy/r,dz/r,end,true)<end)continue;
      const value=area*dy*cosine/(r2*r2);
      power+=value;
      mx+=dx*value/r;my+=dy*value/r;mz+=dz*value/r;
    }
    // A cosine hemisphere measures sky access, with a limited range to
    // avoid double-counting the room seen by the live global illumination.
    const a=Math.hypot(nx,nz),tx=a>.001?nz/a:1,tz=a>.001?-nx/a:0;
    const ux=ny*tz,uy=nz*tx-nx*tz,uz=-ny*tx;
    let shade=0;
    for(const [t,u,v] of open){
      const r=query(x,y,z,t*tx+u*ux+nx*v,u*uy+ny*v,t*tz+u*uz+nz*v,.185);
      shade+=1-r/.185;
    }
    // Unit direction of the irradiance, stored in an upper hemisphere
    // octahedron. This permits a view-dependent glaze without runtime
    // strip lights or an additional texture lookup.
    const scale=Math.abs(mx)+my+Math.abs(mz)||1;
    b.paint[4*i+1]=Math.round(127.5*(1+mx/scale));
    b.paint[4*i+2]=Math.round(127.5*(1+mz/scale));
    // sqrt distribution preserves subtle gradients at the dark end.
    uv[i*2]=Math.sqrt(Math.min(1,power/Math.PI));
    uv[i*2+1]=Math.max(0,1-shade/open.length);
  }
}
