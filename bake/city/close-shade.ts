// Ambient contact at millimetre scale for small, fixed arrangements.
// The streaming ray shell intentionally drops things narrower than 12 cm.
// Sample only nearby blockers in the original mesh, while it is being
// made. Only the integrated lighting values go to the renderer.
type Triangles = { pos: ArrayLike<number>; idx: ArrayLike<number>; surf: ArrayLike<number> };
import { CASE_STRIP, EMISSIVE, GLASS } from "../layers.ts";

type Node = {min:number[];max:number[];from:number;to:number;axis:number;left?:Node;right?:Node};
/** A short-lived triangle tree in cell coordinates. Self-intersections
 * closer than 0.25 mm are below the precision of the lighting calculation. */
export function localRays(b:Triangles,first:number){
  const P=b.pos,S=b.surf,I=b.idx;
  const triangles:number[]=[],centres=new Float32Array(I.length-first);
  for(let t=first;t<I.length;t+=3){
    const v=I[t],w=I[t+1],u=I[t+2],layer=S[v*4+3];
    if(layer===GLASS||layer===EMISSIVE||layer===CASE_STRIP)continue;
    for(let k=0;k<3;k++)centres[t-first+k]=(P[v*3+k]+P[w*3+k]+P[u*3+k])/3;
    triangles.push(t);
  }
  if(!triangles.length)return undefined;
  function cut(from:number,to:number):Node{
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(let j=from;j<to;j++)for(let i=0;i<3;i++){
      const v=I[triangles[j]+i]*3;
      for(let k=0;k<3;k++){
        const a=P[v+k];
        min[k]=Math.min(min[k],a);max[k]=Math.max(max[k],a);
      }
    }
    const node:Node={from,to,min,max,axis:0};
    if(to-from<=8)return node;
    let axis=0;
    for(let i=1;i<3;i++)if(max[i]-min[i]>max[axis]-min[axis])axis=i;
    const pivot=(max[axis]+min[axis])*.5;
    let mid=from;
    for(let j=from;j<to;j++)if(centres[triangles[j]-first+axis]<pivot){
      const q=triangles[mid];triangles[mid++]=triangles[j];triangles[j]=q;
    }
    if(mid<=from||mid>=to)mid=(from+to)>>1;
    node.axis=axis;
    node.left=cut(from,mid);node.right=cut(mid,to);
    return node;
  }
  const tree=cut(0,triangles.length);
  // Visit the near side of a split first. Visibility-only queries to a
  // known light terminate on the first opaque triangle. For bounce and
  // ambient rays keep the nearest distance and the original face index.
  const inv=[0,0,0];
  let ox=0,oy=0,oz=0,dx=0,dy=0,dz=0,limit=0,face=-1,any=false;
  function trace(n:Node){
    const x0=(n.min[0]-ox)*inv[0],x1=(n.max[0]-ox)*inv[0];
    let lo=Math.max(0,Math.min(x0,x1)),hi=Math.min(limit,Math.max(x0,x1));
    if(lo>hi)return;
    const y0=(n.min[1]-oy)*inv[1],y1=(n.max[1]-oy)*inv[1];
    lo=Math.max(lo,Math.min(y0,y1));hi=Math.min(hi,Math.max(y0,y1));
    if(lo>hi)return;
    const z0=(n.min[2]-oz)*inv[2],z1=(n.max[2]-oz)*inv[2];
    if(Math.max(lo,Math.min(z0,z1))>Math.min(hi,Math.max(z0,z1)))return;
    if(n.left){
      const forward=inv[n.axis]>0;
      trace(forward?n.left:n.right!);
      if(face<0||!any)trace(forward?n.right!:n.left);
      return;
    }
    for(let i=n.from;i<n.to;i++){
      const j=triangles[i],a=I[j]*3,e=I[j+1]*3,h=I[j+2]*3;
      const ex=P[e]-P[a],ey=P[e+1]-P[a+1],ez=P[e+2]-P[a+2];
      const hx=P[h]-P[a],hy=P[h+1]-P[a+1],hz=P[h+2]-P[a+2];
      const x=dy*hz-dz*hy,y=dz*hx-dx*hz,z=dx*hy-dy*hx;
      const det=ex*x+ey*y+ez*z;
      if(Math.abs(det)<1e-12)continue;
      const X=ox-P[a],Y=oy-P[a+1],Z=oz-P[a+2];
      const u=(x*X+y*Y+z*Z)/det;
      if(u<0||u>1)continue;
      const A=Y*ez-Z*ey,B=Z*ex-X*ez,C=X*ey-Y*ex;
      const v=(A*dx+B*dy+C*dz)/det;
      if(v<0||u+v>1)continue;
      const t=(A*hx+B*hy+C*hz)/det;
      if(t>.00025&&t<limit){limit=t;face=j;if(any)return;}
    }
  }
  function cast(x:number,y:number,z:number,u:number,v:number,w:number,distance:number,occlusionOnly=false){
    ox=x;oy=y;oz=z;any=occlusionOnly;
    dx=u;dy=v;dz=w;
    inv[0]=1/(dx||1e-14);inv[1]=1/(dy||1e-14);inv[2]=1/(dz||1e-14);
    limit=distance;face=-1;trace(tree);return limit;
  }
  // Index of the last ray's nearest triangle, for secondary diffuse transfer.
  cast.face=()=>face;
  return cast;
}
