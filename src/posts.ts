// Thin obstacles on the footways. The metre-scale map alone either
// misses the pole or blocks a whole lane. Index the intersecting metres
// but only reject the actual occupied disc, including shoulder clearance.
import { marketLamps } from "./survey/lamps.ts";

type Post = {x:number;z:number;radius:number};
export class Posts {
  private byMetre=new Map<number,Post[]>();
  private nearby=new Map<number,Post[]>();
  private l=Infinity; private t=Infinity; private r=-Infinity; private b=-Infinity;
  constructor(records:readonly Post[]) {
    for (const p of records) {
      const {x,z,radius:d}=p;
      for (let i=Math.floor((x-3)/4);i<=Math.floor((x+3)/4);i++)
        for(let j=Math.floor((z-3)/4);j<=Math.floor((z+3)/4);j++) {
          const key=i*65536+j, bucket=this.nearby.get(key);
          if (bucket) bucket.push(p);else this.nearby.set(key,[p]);
        }
      this.l=Math.min(this.l,x-d);this.r=Math.max(this.r,x+d);
      this.t=Math.min(this.t,z-d);this.b=Math.max(this.b,z+d);
      for (let i=Math.floor(x-d);i<=Math.floor(x+d);i++)
        for (let j=Math.floor(z-d);j<=Math.floor(z+d);j++){
          const key=i*65536+j, bucket=this.byMetre.get(key);
          if (bucket) bucket.push(p);else this.byMetre.set(key,[p]);
        }
    }
  }
  around(x:number,z:number){
    return this.nearby.get(Math.floor(x/4)*65536+Math.floor(z/4));
  }
  occupied(x:number,z:number):boolean {
    if (x<this.l || x>this.r || z<this.t || z>this.b) return false;
    const candidates=this.byMetre.get(Math.floor(x)*65536+Math.floor(z));
    if (candidates) for(const p of candidates)
      if ((x-p.x)**2+(z-p.z)**2 < p.radius**2) return true;
    return false;
  }
}
/** Cost of crossing a post's radius along a continuous path. Testing two
 * or three isolated footsteps misses glancing approaches to small poles. */
export function postCost(posts:readonly Post[],x:number,z:number,dx:number,dz:number) {
  let penalty=0;
  for (const p of posts) {
    const u=p.x-x,v=p.z-z, along=u*dx+v*dz;
    if (along<=0 || along>=2.55) continue;
    const side=Math.abs(u*dz-v*dx), r=p.radius;
    if (side>=r+.28) continue;
    if (side<r+.035 && along<1.15) return Infinity;
    penalty+=(r+.28-side)*(2.55-along)*2.4;
  }
  return penalty;
}
// Cover the complete deck with discs and include room for the walker's
// body. A single circle around the handle would leave the far end exposed.
export function cartSpace(loads:Iterable<import("./street-format.ts").Delivery>){
  const row:Post[]=[];
  for(const [x,z,,turn,w,d] of loads){
    const c=Math.cos(turn),s=Math.sin(turn),n=Math.ceil(w/.22);
    const radius=Math.hypot(d*.5,w*.5/n)+.24;
    for(let i=0;i<n;i++){
      const u=w*((i+.5)/n-.5);
      row.push({x:x+u*c,z:z-u*s,radius});
    }
  }
  return row.length ? new Posts(row) : undefined;
}

export const streetPosts=new Posts(marketLamps.map(({x,z})=>({x,z,radius:.49})));
