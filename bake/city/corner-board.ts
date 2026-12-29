// A sign following two wall chords. Both the enamel and the typeset
// lettering use the same unrolled distance along the face of the box.
import { EMISSIVE, layer } from "../layers.ts";
import type { Lettering } from "../../src/survey/elevations.ts";
import { Builder, look, type Look, type V3 } from "./build.ts";
import { write, type Plane } from "./text.ts";

export function cornerProfile(radius: number, degrees: number, depth: number) {
  if (!(radius>depth && depth>0 && degrees>0 && degrees<155)) throw new Error("Invalid fascia bend");
  const arc=degrees*Math.PI/180, last=(radius-depth)*Math.tan(arc/2), first=last-arc*radius;
  const point=(s: number, offset=0) => {
    const u=Math.max(first,Math.min(s,last)), angle=(last-u)/radius;
    const tx=Math.cos(angle), tz=Math.sin(angle);
    return {x:last-(radius+offset)*tz+(s-u)*tx, z:depth-radius+(radius+offset)*tx+(s-u)*tz,tx,tz};
  };
  return {first,last,point};
}

type XY = [number,number];
/** Split long letter strokes at each vertical joint. Merely moving their
 * vertices onto the curve would send the middle of a stroke into the box. */
function clip(poly: XY[],u: number,right: boolean) {
  const clipped: XY[]=[];
  for(let i=0;i<poly.length;i++) {
    const a=poly[i], b=poly[(i+1)%poly.length];
    const inside=right?a[0]>=u:a[0]<=u, next=right?b[0]>=u:b[0]<=u;
    if(inside)clipped.push(a);
    if(inside!==next && a[0]!==u && b[0]!==u)
      clipped.push([u,a[1]+(b[1]-a[1])*(u-a[0])/(b[0]-a[0])]);
  }
  return clipped;
}

export function cornerBoard(b: Builder,p: Plane,s: Lettering) {
  const bend=s.wrap;
  if (!bend) return;
  const [x,y]=s.at,[W,H]=s.size,depth=s.depth??0.35;
  const profile=cornerProfile(bend.radius,bend.degrees,depth);
  const a=x-W/2,c=x+W/2,lo=y-H/2,hi=y+H/2;
  const {o,tx,tz,nx,nz}=p;
  const at=(u: number,v: number,w=0): V3=>{
    const q=profile.point(u,w);
    return [o[0]+tx*q.x+nx*q.z,o[1]+v,o[2]+tz*q.x+nz*q.z];
  };
  const ink=look(s.ink,EMISSIVE,0.46,0.105), face=look(s.panel??0xe6e8e6,EMISSIVE,0.55,0.068);
  const edge=look(s.ink,layer.metal,0.37,0.36), rail=look(0x5f6568,layer.metal,0.45,0.57);
  const steps=Math.max(4,Math.ceil((profile.last-profile.first)/0.082));
  const lines=Array.from({length:steps+1},(_,i)=>profile.first+(profile.last-profile.first)*i/steps);
  const breaks=(a: number,c: number)=>[a,...lines.filter(u=>u>a+1e-6 && u<c-1e-6),c];
  const box=(a: number,c: number,l: number,h: number,t: number,d: number,m: Look,side: Look)=>{
    const us=breaks(a,c);
    for(let i=1;i<us.length;i++){
      const u=us[i-1],v=us[i];
      b.quad(at(u,l,d),at(v,l,d),at(v,h,d),at(u,h,d),m);
      b.quad(at(u,h,d),at(v,h,d),at(v,h,t),at(u,h,t),side);
      b.quad(at(u,l,t),at(v,l,t),at(v,l,d),at(u,l,d),side);
      b.quad(at(v,l,t),at(u,l,t),at(u,h,t),at(v,h,t),side);
    }
    b.quad(at(a,l,t),at(a,l,d),at(a,h,d),at(a,h,t),side);
    b.quad(at(c,l,d),at(c,l,t),at(c,h,t),at(c,h,d),side);
  };
  const thickness=Math.min(depth*0.91,0.265);
  box(a,c,lo,hi,-thickness,0,face,rail);
  for(const v of [lo,hi])box(a-0.026,c+0.026,v-0.034,v+0.034,-thickness-0.018,0.015,edge,edge);
  for(const u of [a,c])box(u-0.03,u+0.03,lo,hi,-thickness,0.013,edge,edge);

  const flat=new Builder(0,0), straight: Plane={o:[0,0,0],tx:1,tz:0,nx:0,nz:1};
  const accent=bend.trim===undefined?ink:look(bend.trim,EMISSIVE,0.51,0.086);
  if(bend.trim!==undefined){
    const q=W*0.272;
    for(const v of [lo+H*0.158,hi-H*0.093])box(x-q,x+q,v-H*0.014,v+H*0.014,0.001,0.008,accent,accent);
    for(const u of [x-q,x+q])box(u-0.022,u+0.022,lo+H*0.158,hi-H*0.093,0.001,0.008,accent,accent);
  }
  write(flat,straight,s.text,x,y+(bend.subline?H*0.043:0),W*0.907,bend.trim===undefined?H*0.686:H*0.593,{font:s.font??2,look:ink,raise:0,fit:true});
  if(bend.subline)
    write(flat,straight,bend.subline,c-0.151*W,lo+0.10*H,W*0.245,H*0.074,{font:3,look:ink,raise:0});
  const get=(i: number): XY=>[flat.pos[i*3],flat.pos[i*3+1]];
  const print=(poly: XY[])=>{
    if(poly.length<3)return;
    const vs=poly.map(([u,v])=>{
      const q=profile.point(u);
      return b.vertex(...at(u,v,0.009),nx*q.tx-tx*q.tz,0,nz*q.tx-tz*q.tz,ink);
    });
    for(let k=2;k<vs.length;k++)b.tri(vs[0],vs[k-1],vs[k]);
  };
  for(let i=0;i<flat.idx.length;i+=3){
    let poly=flat.idx.slice(i,i+3).map(get);
    const x=poly.map(t=>t[0]),mn=Math.min(...x),mx=Math.max(...x);
    for(const u of lines)if(u>mn+1e-6 && u<mx-1e-6){
      print(clip(poly,u,false));poly=clip(poly,u,true);
    }
    print(poly);
  }

  // Galvanised brackets behind the box and an open service ledge above.
  const pitch=W/Math.max(2,Math.ceil(W/0.93));
  for(let i=0;i<=Math.round(W/pitch);i++){
    const u=a+0.03+i*(W-0.06)/Math.round(W/pitch);
    for(const h of [lo+0.12,hi-0.11])
      b.beam(at(u,h,-depth-0.025),at(u,h,-thickness+0.015),0.08,0.065,rail);
    b.beam(at(u,hi+0.135,-depth-0.03),at(u,hi+0.135,0.48),0.044,0.052,rail);
    b.beam(at(u,hi+0.135,0.48),at(u,hi+0.67,-depth),0.019,0.021,rail);
  }
  const us=breaks(a,c);
  for(let i=1;i<us.length;i++)for(let j=0;j<7;j++){
    const w=0.476-j*0.108;
    b.beam(at(us[i-1],hi+0.169,w),at(us[i],hi+0.169,w),j===0?0.042:0.015,0.021,rail);
  }
}
