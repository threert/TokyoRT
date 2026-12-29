// The rear wall and the low display on the window side of a drugstore.
// The aisle is continuous from the sliding panels to the back of the room.
import { EMISSIVE, INDOOR, SHEETS, layer } from "../layers.ts";
import { packAt, pictured, priced } from "../kit/interior.ts";
import { LIST, ofKind } from "../packs.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import { Dice } from "./data.ts";
import { careHeader, windowBays, type SalesArea, type ShopWindow } from "./merchandise.ts";
import type { Plane } from "./text.ts";

const wash = ofKind("wash"), hair=wash.filter(i=>/シャンプー/.test(LIST[i].name));
const daily = [...ofKind("tissue"), ...wash.filter(i=>!/シャンプー|ボディ/.test(LIST[i].name))];
const warm = look(0xc8c5bd,INDOOR,0.6), steel = look(0x92928f,layer.metal,0.42,0.31);
const back = look(0x696963,INDOOR,0.82), shadow=look(0x484749,INDOOR,0.91);
const prices=pictured(SHEETS.prices,0,0.7), lamp=look(0xfff7e7,EMISSIVE,0.51,0.19);
const trim=[0x992450,0x165763,0x345b8a], milk=look(0xdad7d1,layer.paint,0.39);
const gold=look(0xa47b53,layer.metal,0.33,0.55);
const cosmetic=[0xab6561,0xad9794,0xd7bcb5,0x405162,0xe2ddcf,0xdac390,0x804657,0x428291];

/** Adjacent bays share one department header. In particular, a run of four
 * units is not numbered 01, 02, 03, 01. Narrow rooms keep a shorter range. */
export function departments(width: number) {
  const count=Math.min(9,Math.max(0,Math.round((width-0.13)/1.10)));
  const span=(width-0.13)/Math.max(1,count);
  if (span<0.695) return [];
  return Array.from({length:Math.min(3,count)},(_,i)=>{
    const first=Math.floor(i*count/Math.min(3,count));
    const last=Math.floor((i+1)*count/Math.min(3,count));
    return { index:i, first, last, span, start:0.065+first*span, end:0.065+last*span };
  });
}

export function pharmacy(b: Builder,p: Plane,area: SalesArea,h: number,window: ShopWindow) {
  if (area.depth<0.98 || h<2.15) return;
  const {o,tx,tz,nx,nz}=p,{left,right,depth}=area;
  const groups=departments(right-left), rand=new Dice(o[0]+left*tx,o[2]+left*tz,707);
  const pt=(x: number,y: number,z: number):V3=>[o[0]+x*tx+z*nx,o[1]+y,o[2]+x*tz+z*nz];
  const box=(l: number,r: number,a: number,t: number,z: number,Z: number,m: Look,skip="bd") =>
    b.slab(o,tx,tz,l,r,a,t,z,Z,m,{bevel:0,skip});
  const face=(l: number,r: number,a: number,t: number,z: number,m: Look,uv?: [number,number,number,number]) =>
    b.quad(pt(l,a,z),pt(r,a,z),pt(r,t,z),pt(l,t,z),m,m.cavity,uv);
  const shelf=(a: number,c: number,v: number,z: number,d: number,dept: number,row: number) => {
    const accent=look(trim[dept],INDOOR,0.56), isSmall=dept===0, isHair=dept===1;
    const n=Math.max(2,Math.floor((c-a)/(isSmall?0.095:isHair?0.132:0.162)));
    const step=(c-a)/n;
    box(a,c,v-0.024,v,z-d,z,warm,"b");
    face(a,c,v-0.043,v-0.014,z+0.004,accent);
    if (row>0 && row%2===0) face(a,c,v-0.012,v-0.004,z+0.006,lamp);
    const batch=Math.max(2,Math.round(n/(isSmall ? 4:3)));
    let product=0, tall=0, paint=milk, lid=gold;
    for(let j=0;j<n;j++){
      const x=a+step*(j+0.5);
      if(j%batch===0){
        product=rand.pick(isHair?hair:daily);
        tall=rand.range(0.128,0.189);
        paint=look(rand.pick(cosmetic),layer.paint,0.32);
        lid=rand.chance(0.45)?gold:rand.chance(0.5)?milk:shadow;
        const tag=rand.chance(0.13) && j+2<=n && row>0;
        const cx=tag?x+step*0.38:x, w=tag?0.128:0.067;
        face(cx-w/2,cx+w/2,v-(tag?0.095:0.04),v-0.008,z+0.009,prices,priced(rand,tag));
      }
      if ((j>0 && rand.chance(0.10)) || (j===n-1 && rand.chance(0.11))) continue;
      const front=z-rand.range(0.023,0.055)-(rand.chance(0.085)?0.079:0);
      const w=step*(isSmall?0.763:0.925), l=x-w/2, r=x+w/2;
      if(isSmall){
        // Small runs of matching skincare flasks and cartons. Empty space
        // above each row keeps the profile readable from oblique angles.
        const cap=(j+row)%7!==0, top=v+tall, body=top-(cap?0.037:0);
        box(l,r,v,body,front-0.069,front,paint);
        if(cap)box(l+w*0.15,r-w*0.15,body,top,front-0.056,front-0.013,lid);
        face(l+w*0.085,r-w*0.085,v+0.028,body-0.019,front+0.002,milk);
        face(l+w*0.186,r-w*0.186,body-0.045,body-0.035,front+0.003,paint);
      }else{
        const {uv,m}=packAt(product), poly=LIST[product], pack=poly.kind==="wash";
        const t=v+(pack?0.225:0.162)*rand.range(0.94,1.01), edge=look(parseInt(poly.deep.slice(1),16),layer.paint,0.55);
        box(l,r,v,t,front-(pack?0.065:0.10),front,edge,"bfd");
        face(l,r,v,t,front,m,uv);
      }
    }
  };
  const z=0.418-depth;
  // Inset the rear panel and keep the feet and the merchandise in contact.
  for(const {index,first,last,span,start,end} of groups) {
    const u=left+start, w=end-start;
    careHeader(b,p,u+w/2,depth,h,index,w-0.012);
    b.inside(()=>{
      for(let k=0;k<last-first;k++) {
        const l=u+k*span+0.004, r=l+span-0.008;
        face(l,r,0.05,2.099,z-0.384,back);
        box(l,r,0.008,0.119,z-0.385,z-0.035,shadow);
        for(const t of [l,r-0.016]) box(t,t+0.016,0.08,2.1,z-0.387,z+0.002,warm);
        box(l,r,2.063,2.10,z-0.387,z+0.012,steel,"b");
        face(l+0.02,r-0.02,2.05,2.063,z+0.007,lamp);
        const rows=index===0?8:index===1?6:7;
        for(let i=0;i<rows;i++)shelf(l+0.02,r-0.02,0.143+1.91*i/rows,z,0.384,index,i);
      }
    });
  }
  // A two-shelf tester cabinet stands behind fixed glass. Keep the path
  // aligned with the sliding leaves, and leave a real aisle behind it.
  if (depth<2.55 || !groups.length) return;
  for(const [l,r] of windowBays(area,window.passage,0.215)) {
    const w=Math.min(1.34,r-l-0.16);
    if(w<0.75)continue;
    const x=window.passage && window.passage[1]<=l ? l+w/2+0.055 : r-w/2-0.055;
    const a=x-w/2,c=x+w/2;
    b.inside(()=>{
      box(a+0.033,c-0.033,0.006,0.09,-0.927,-0.507,shadow);
      box(a,c,0.09,0.725,-0.97,-0.48,warm);
      face(a+0.023,c-0.023,0.565,0.695,-0.477,look(0x76364b,INDOOR,0.36));
      for(const u of [a+0.018,c-0.032]) box(u,u+0.014,0.13,0.534,-0.48,-0.472,steel);
      face(x-0.004,x+0.004,0.09,0.544,-0.476,back);
      for(const u of [x-0.055,x+0.055])box(u-0.021,u+0.021,0.434,0.448,-0.48,-0.458,steel);
      shelf(a-0.02,c+0.02,0.749,-0.461,0.524,0,0);
      box(a+0.021,c-0.021,0.745,0.871,-0.952,-0.721,warm);
      shelf(a+0.021,c-0.021,0.895,-0.699,0.266,0,1);
    });
  }
}
