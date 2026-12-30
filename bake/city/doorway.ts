// A return at a corner can eat into the entrance of the next facade.
// Reserve the observed openings before the first tenant takes any depth.
// The opening is centred on the mullion grid, as it is when built.
import type { WallSurvey } from "../../src/elevations.ts";
import { shopPlan, type Rooms, type ShopPlan } from "./interior.ts";

type Point = [number, number];
type Section = Parameters<typeof shopPlan>[0];
type Test = (x:number, z:number)=>boolean;

/** A street-facing wall of the main volume can be behind an extra bay
 * of the very same building. A single raster edge or tiny recess at the
 * sill must not count as a blocked approach. */
export function occludedApproach(f:Section,centre:number,occupied:Test){
  const blocked=(t:number,d:number)=>occupied(
    f.x+f.tx*(centre+t)+f.nx*d, f.z+f.tz*(centre+t)+f.nz*d);
  return [-.41,0,.41].some(t=>blocked(t,.43)&&blocked(t,.76));
}

/** Two shop windows can meet at a corner before either tenant has a
 * room. Keep the first tenant's shelves out of the perpendicular display
 * case, including at the back of an oblique return. Only the room carved
 * into that corner is shortened. Doors and signs have separate owners. */
export function protectShopReturn(f:Section,p:ShopPlan,others:readonly (Section & {w:number})[]) {
  if (p.depth < 1.45) return p;
  let {left,right,depth}=p;
  for (const g of others) {
    if (g.w < 2.6) continue;
    const rate=-(f.tx*g.nx+f.tz*g.nz), tilt=f.nx*g.nx+f.nz*g.nz;
    if (Math.abs(rate)<.935) continue;
    const side=rate>0 ? left : right;
    const at=(d:number)=>{
      const x=f.x+f.tx*side-f.nx*d-g.x,z=f.z+f.tz*side-f.nz*d-g.z;
      return {u:x*g.tx+z*g.tz,d:-x*g.nx-z*g.nz};
    };
    const a=at(.27),b=at(depth);
    // Ignore a concave return, or a wall whose window ends before this room.
    if (a.d < -.02 || Math.min(a.u,b.u)>g.w-.18 || Math.max(a.u,b.u)<.18 || Math.min(a.d,b.d)>=.88) continue;
    // The first 70 cm are window space. Keep a 20 cm allowance for
    // the divider and the backs of any shelves along the return.
    const inset=(.9-a.d-Math.min(0,tilt*(depth-.27)))/rate;
    if (inset*rate<.005)continue;
    if(rate>0)left+=inset;else right+=inset;
  }
  if (left===p.left && right===p.right) return p;
  // A tiny bay cannot furnish both rooms. Keep its own shallow display.
  if (right-left<1.47) return {...p,depth:.7};
  return {left,right,depth};
}

export function shopBays(w: WallSurvey) {
  const shutter = w.shutterEnd && w.shutterEnd.width > 2.1 && w.shutterEnd.width < w.width-3
    ? w.shutterEnd : undefined;
  const span = w.width-(shutter?.width??0);
  const slots = Math.max(1,Math.round(span/8));
  const pad = Math.min(span*0.17,1.18), width = (span-2*pad)/slots;
  const bays = Array.from({length:slots},(_,i)=>{
    const a=pad+width*i, c=a+width;
    const count=Math.max(1,Math.round(width/1.79)), pitch=width/count;
    const index=w.door!==undefined && w.door>=a && w.door<c
      ? Math.min(count-1,Math.floor((w.door-a)/pitch)) : -1;
    const passage: Point|undefined = index<0 ? undefined : [a+index*pitch,a+(index+1)*pitch];
    return {a,c,count,pitch,index,passage};
  });
  return {shutter,span,pad,bays};
}

export function doorReservations(walls: Iterable<WallSurvey>) {
  const map = new Map<WallSurvey,Test>();
  for (const w of walls) {
    if (w.door===undefined) continue;
    const opening=w.entrance?.opening ?? shopBays(w).bays.find(p=>p.passage)?.passage;
    if(!opening)continue;
    const [l,r]=opening,[a,c]=w.from;
    map.set(w,(x,z)=>{
      const u=(x-a)*w.tx+(z-c)*w.tz, v=(x-a)*w.tz-(z-c)*w.tx;
      return u>=l-0.14 && u<=r+0.14 && v>0 && v<2.65;
    });
  }
  return (self: WallSurvey) => Array.from(map).filter(([w])=>w!==self).map(([,f])=>f);
}

/** Keep the whole glass bay when there is room. Where two measured doors
 * would compete for a corner, fit the deepest useful rectangle that still
 * opens onto the complete door. Leave a solid return against its neighbour.
 * Extra sampling is limited to the doorways on the observed elevations. */
export function entryRoom(f: Section, a: number, c: number, free: Test, rooms: Rooms, passage?: Point) {
  const initial=shopPlan(f,a,c,free,rooms);
  if(!initial || !rooms.length || !passage)return initial;
  const [left,right]=passage;
  const l=initial.left,r=initial.right;
  if(left<l-0.06 || right>r+0.06)return initial;
  // Include the two jambs even for a very wide pane in a small shop.
  const n=Math.ceil((r-l)/0.095), width=(r-l)/n;
  const blocked=(u:number,v:number)=>{
    const x=f.x+u*f.tx-v*f.nx,z=f.z+u*f.tz-v*f.nz;
    return !free(x,z) || rooms.some(test=>test(x,z));
  };
  let first=0,last=n,best:ShopPlan|undefined,score=0;
  for(let d=0.3;d<7.06;d+=0.10){
    let full=false;
    for(let i=first;i<=last;i++){
      const u=l+i*width;
      if(!blocked(u,d))continue;
      if(u<left-0.05)first=i+1;
      else if(u>right+0.05){last=i-1;break;}
      else { full=true;break; }
    }
    if(full || first>=last)break;
    const depth=Math.round((d-0.10)*10)/10;
    if(depth<0.7)continue;
    // A window return can be shallow. The door takes precedence over
    // another row of shelves once its approach is clear.
    const value=(last-first)*width*Math.min(depth,3.6)+(depth>=1.6?12:0);
    if(value>score){
      score=value;
      best={left:l+first*width,right:l+last*width,depth};
    }
  }
  if(!best || best.depth<1.6)return initial;
  if(initial.depth>=best.depth && best.left<=l+1e-5 && best.right>=r-1e-5)return initial;
  return best;
}

/** Where a signed shop turns the corner, try to keep the adjacent
 * tenant's original doorway. Keep the rest of its glass on a shallow
 * return instead of running a deep room through the next entrance. */
export function cornerPassage(f:Section,a:number,c:number,free:Test,rooms:Rooms,shallow:ShopPlan,width:number,left:boolean){
  if (shallow.depth>=1.45 || c-a<width+.84) return;
  for(const u of left?[a,c-width]:[c-width,a]){
    const p=entryRoom(f,a-.06,c+.06,free,rooms,[u,u+width]);
    if(!p || p.depth<1.6 || p.left>u+.05 || p.right<u+width-.05)continue;
    if((u===a ? p.left-a : c-p.right)>.07)continue;
    const wing=u===a?{...shallow,left:p.right+.035}:{...shallow,right:p.left-.035};
    if(wing.right-wing.left<.64)continue;
    // Only carve out a vestibule here. A full-depth back room can
    // still cut across the other doorway at the back of a diagonal.
    return {plan:{...p,depth:1.48},wing,at:u};
  }
}
