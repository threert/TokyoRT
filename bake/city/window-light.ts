import type { Builder } from "./build.ts";
import { DINING_GLASS } from "../../src/glazing.ts";

type Pane={x:number;z:number;y:number;c:number;s:number;width:number;h:number;warm:boolean};
type Lip={x:number;z:number;top:number;c:number;s:number;half:number};
type Tread=Lip & {first:number;end:number};
const treads=new WeakMap<Builder,Tread[]>();
// Each leading edge hides a strip of the opening from the next step.
// Keep the grid in cell space, just like the neighbouring glass.
export function recordTread(b:Builder,t:Tread){
  const list=treads.get(b)??[];
  list.push(t);
  treads.set(b,list);
}

const bin=(x:number,z:number)=>Math.floor(x/4)*65536+Math.floor(z/4);
const ramp=(n:number)=>Math.min(1,Math.max(0,n));
/** An opening seen from a receiver on the pavement. Integrate the cosine
 * terms over the lower panes. The sill cuts off light right at the wall.
 * Cases intercept rays, even if their rack is too thin for the far mesh. */
export function windowLight(b:Builder){
  const panes=new Map<number,Pane[]>();
  for(const q of b.placed){
    if(q.piece!=="glass.pane"||q.sy<1.57||q.sy>3.34||q.sx>3.4)continue;
    const p={x:q.x,z:q.z,y:q.y,c:Math.cos(q.turn),s:Math.sin(q.turn),width:q.sx,h:q.sy,warm:q.tint===DINING_GLASS};
    const extent=3.5+p.width/2;
    for(let x=Math.floor((q.x-extent)/4);x<=Math.floor((q.x+extent)/4);x++)
      for(let z=Math.floor((q.z-extent)/4);z<=Math.floor((q.z+extent)/4);z++){
        const k=x*65536+z,list=panes.get(k)??[];
        list.push(p);panes.set(k,list);
      }
  }
  const lips=treads.get(b)??[];
  const screens:Lip[]=b.cases.map(([x,z,y,a])=>({x,z,top:y+1.61,c:Math.cos(a),s:Math.sin(a),half:.54}));
  screens.push(...lips);
  function blocked(x:number,y:number,z:number,dx:number,dy:number,dz:number){
    for(const p of screens){
      if(y>=p.top-.0001)continue;
      const u=(p.x-x)*p.s+(p.z-z)*p.c,den=dx*p.s+dz*p.c;
      if(Math.abs(den)<.0001)continue;
      const t=u/den;
      if(t<0||t>1||y+t*dy>p.top)continue;
      if(Math.abs((x+t*dx-p.x)*p.c-(z+t*dz-p.z)*p.s)<p.half)return true;
    }
    return false;
  }
  function incident(x:number,y:number,z:number,stone=false){
    let apron=0,flux=0;
    for(const p of panes.get(bin(x,z))??[]){
      const dx=x-p.x,dz=z-p.z,v=p.y-y;
      if(v-p.h/2>1.04||v-p.h/2<-.27)continue;
      const d=dx*p.s+dz*p.c,u=dx*p.c-dz*p.s,side=Math.abs(u)-p.width/2;
      if(d<.08||d>3.45||side>2.16)continue;
      // The private return beneath a window, inside the public kerb.
      apron=Math.max(apron,ramp((.99-d)/.34)*ramp((.49-side)/.32)*ramp((d-.08)/.2));
      if(d<=.25)continue;
      let visible=0;
      // Sample a close opening more densely. Its nearest strip can
      // contribute more than half the illumination of a tread.
      const nx=stone?13:5,ny=stone?12:4;
      for(let k=0;k<nx;k++){
        const a=((k+.5)/nx-.5)*p.width,U=a-u;
        for(let j=0;j<ny;j++){
          const h=v+((j+.5)/ny-.5)*p.h;
          if(h<.02 || (d-.245)*h/d<v-.49*p.h)continue;
          const rr=d*d+U*U+h*h;
          if(blocked(x,y,z,p.c*a-dx,h,-p.s*a-dz))continue;
          visible+=d*h/(rr*rr);
        }
      }
      const weight=ramp((3.45-d)/1.48)*ramp((2.16-side)/1.22);
      flux+=visible*weight*p.width*p.h*(p.warm?1:.72)/(nx*ny*Math.PI);
    }
    return {apron,flux:Math.min(1,flux)};
  }
  return incident;
}

export function lightTreads(b:Builder,incident:ReturnType<typeof windowLight>){
  // Store only the incident fraction. Time of day and stone finish
  // remain live. Leave risers, undersides and existing UVs alone.
  for(const {first,end} of treads.get(b)??[])for(let i=first;i<end;i++){
    const k=3*i,j=2*i;
    if(b.nor[k+1]<.99||b.uv[j]||b.uv[j+1])continue;
    const light=incident(b.pos[k],b.pos[k+1],b.pos[k+2],true);
    b.uv[j+1]=-2-Math.sqrt(light.flux);
  }
}
