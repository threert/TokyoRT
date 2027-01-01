// Distant roofs already have solid silhouettes at these coordinates. Dress
// those exact units so the plant room cannot shift when a tile changes LOD.
import type { Tower } from "./survey.ts";

type Point = [number, number, number];
type Buffers = {
  position:number[]; normal:number[]; uv:number[]; paint:number[]; surf:number[]; index:number[];
};
const METAL=1, FAN=9, GRILLE=10, SEAM=11;
const zinc=0xb6b9b6, edge=0x747e83, drain=0x424b50;
export function equipment(t:Tower,b:Buffers) {
  const lights=(t.beacons??[]).map(({light,foot})=>({
    x:light[3],y:foot,z:light[5],height:light[4]-foot,turn:0,width:.4,depth:.4,piece:"roof.beacon"
  }));
  const all=[...(t.plant??[]),...lights];
  for(const p of all) {
    const {x,y,z,turn,piece,height:h}=p,c=Math.cos(turn),s=Math.sin(turn);
    const w=p.width/2+.038,d=p.depth/2+.038;
    const put=(a:Point,u:Point,v:Point,colour:number,kind=METAL)=>{
      const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],m=Math.hypot(...n);
      const start=b.position.length/3;
      for(let i=0;i<4;i++){
        const l=+(i===1||i===2),r=+(i>1);
        const X=a[0]+l*u[0]+r*v[0],Y=a[1]+l*u[1]+r*v[1],Z=a[2]+l*u[2]+r*v[2];
        b.position.push(x-t.x+X*c+Z*s,y+Y,z-t.z+Z*c-X*s);
        b.normal.push((n[0]*c+n[2]*s)/m,n[1]/m,(n[2]*c-n[0]*s)/m);
        b.uv.push(l,r); b.surf.push(colour>>16,colour>>8&255,colour&255,kind);
        b.paint.push(t.family,t.seed,0,0);
      }
      b.index.push(start,start+1,start+2,start,start+2,start+3);
    };
    const cap=(x:number,z:number,w:number,d:number,H:number,tint:number,kind=METAL)=>
      put([x-w,H,z+d],[2*w,0,0],[0,0,-2*d],tint,kind);
    const casework=(x:number,z:number,w:number,d:number,Y:number,H:number,tint:number,kind=METAL)=>{
      put([x-w,Y,z+d],[2*w,0,0],[0,H-Y,0],tint,kind);
      put([x+w,Y,z-d],[-2*w,0,0],[0,H-Y,0],tint,kind);
      put([x+w,Y,z+d],[0,0,-2*d],[0,H-Y,0],tint,kind);
      put([x-w,Y,z-d],[0,0,2*d],[0,H-Y,0],tint,kind);
      cap(x,z,w,d,H,tint);
    };
    if(piece==="roof.beacon") {
      casework(0,0,w,d,-.17,.24,edge);
      casework(0,0,.067,.067,.22,h-.131,zinc);
      casework(0,0,.155,.155,h-.16,h-.093,drain);
      casework(0,0,.097,.097,h-.09,h+.091,0xb52a1b);
      casework(0,0,.128,.128,h+.088,h+.124,edge);
      continue;
    }
    if(piece==="roof.solar") {
      casework(0,0,w,d,h-.13,h+.03,edge);
      cap(0,0,w-.03,d-.03,h+.05,0x324459,SEAM);continue;
    }
    if(piece==="roof.vent"){
      casework(0,0,w+.048,d+.048,h-.18,h+.03,edge,GRILLE);
      cap(0,0,w,d,h+.05,drain); continue;
    }
    const fan=piece==="roof.condenser"||piece==="roof.tower",tank=piece==="roof.tank";
    casework(0,0,w+.05,d+.06,-.04,.143,drain);
    casework(0,0,w,d,.14,h+.02,tank?0xc5c6bd:zinc,fan?GRILLE:SEAM);
    casework(0,0,w+.025,d+.023,h-.102,h+.067,edge);
    cap(0,0,w,d,h+.078,zinc);
    if(fan) {
      const r=Math.min(w,d)*.9;
      cap(0,0,r,r,h+.097,drain,FAN);
      // End posts and rear refrigerant manifold. In a condenser bank the
      // pipe and its supports meet the adjacent machine at the same pitch.
      for(const side of [-1,1]) casework(side*(w-.039),0,.052,d+.017,.15,h-.092,zinc);
      if(piece==="roof.condenser") {
        const next=all.some(q=>q.piece===piece&&Math.abs(q.y-y)<.002&&Math.hypot(q.x-(x+c*1.35),q.z-(z-s*1.35))<.02);
        if(next)casework(.675,-d-.115,.674,.061,.212,.328,edge);
        casework(-.337,-d-.077,.065,.098,.071,.68,edge);
      }else{
        for(const side of [-1,1])casework(0,0,w+.031,d+.033,h*(.5+.17*side),h*(.5+.17*side)+.073,edge);
      }
    }else if(tank) {
      for(const side of [-1,1])casework(side*.64*w,0,.046,d+.031,.13,h+.091,edge);
      casework(.26,.28,.28,.28,h+.08,h+.173,edge);
    }else{
      cap(0,0,w-.075,d-.075,h+.091,0x939b9e,SEAM);
      put([-w*.9,h*.68,d+.02],[w*1.8,0,0],[0,.53,0],drain,GRILLE);
    }
  }
}
