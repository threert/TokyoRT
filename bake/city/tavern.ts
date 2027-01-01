import { INDOOR,layer } from "../layers.ts";
import { look,type Builder } from "./build.ts";
import type { Plane } from "./text.ts";
import { cafeFittings,type CafeFittings } from "./cafe-fittings.ts";
import type { CafeLayout,CafeUnit } from "./cafe-plan.ts";
import { tablePair,windowCounter } from "./cafe-seats.ts";
import { foodSlips } from "./food-slips.ts";
import { diningWall } from "./dining-wall.ts";
import type { SalesArea,ShopWindow } from "./merchandise.ts";

const lacquer=look(0x4f291e,layer.wood,.43),oak=look(0xb77845,layer.wood,.52);
const indigo=look(0x293754,INDOOR,.6),bottleGreen=look(0x1e4633,INDOOR,.32);
const ice=look(0xacb8ac,INDOOR,.31), amber=look(0xb16c28,INDOOR,.37);
const colours=[bottleGreen,look(0x643422,INDOOR,.31),indigo,look(0x322724,INDOOR,.29)];
const letters=["酒","麦","吟","米","純","焼酎"];

function sake(f:CafeFittings,x:number,y:number,z:number,i:number,lit=false){
  const {box,panel,turned}=f;
  const w= i%3===1?.044:.049, h=i%3===0?.205:.184;
  const gl=colours[i%4],m=[f.paper,indigo,f.cream,f.plum,f.grain][i%5];
  const ink=m===indigo||m===f.plum?f.cream:f.black;
  turned(x,y,z,w,h,gl,w,7);
  turned(x,y+h,z,w,.043,gl,.017,7);
  turned(x,y+h+.043,z,.017,.065,gl,.016,6);
  turned(x,y+h+.104,z,.019,.021,i%2?f.plum:f.metal,.019,6);
  box(x,y+.032,z+w-.007,w*1.44,.121,.018,m);
  const front=z+w+.004;
  panel(x,y+.133,w*1.08,.006,front,f.plum);
  if(lit)f.words(letters[i%6],x,y+.084,front+.002,w*1.11,.049,ink,5);
  else panel(x,y+.088,.012,.064,front,ink);
}

/** Serving boards only on the dining side of a counter. */
function glass(f:CafeFittings,x:number,y:number,z:number,i:number){
  const {box,turned,china}=f;
  const draught=i%3!==2;
  box(x,y,z,.087,.004,.089,f.paper);
  turned(x,y+.004,z,.031,.121,draught?amber:ice,.041);
  if(draught){
    turned(x,y+.125,z,.041,.022,china,.042);
    box(x+.064,y+.041,z,.009,.07,.016,ice);
    for(const h of [.038,.106])box(x+.05,y+h,z,.036,.009,.016,ice);
  }else turned(x,y+.122,z,.037,.007,f.cream);
}
function snack(f:CafeFittings,x:number,y:number,z:number,i:number){
  const {turned,box}=f;
  turned(x-.063,y,z,.052,.031,i%2?indigo:f.china,.084);
  turned(x-.063,y+.031,z,.073,.007,f.cream,.07);
  for(let j=-1;j<=1;j++)box(x-.063,y+.039,z+.029*j,.078,.017,.018,i%3===0?f.green:f.grain);
  glass(f,x+.105,y,z+.021,i);
  for(let j=0;j<2;j++)box(x-.033,y+.004,z+.103+.009*j,.207,.005,.005,oak);
}
function highRail(f:CafeFittings,u:CafeUnit,i:number){
  const {box}=f;
  const x=u.x,z=-u.depth+(u.kind==="rail"?.36:0),w=u.width;
  const length=Math.min(.41,u.length-.03);
  if(length<.13)return;
  box(x,1.003,z,w,.047,length,oak,.008);
  box(x,.886,z-.026,w-.04,.117,.072,lacquer);
  for(const end of [-1,1]){
    const at=x+end*(w*.5-.059);
    box(at,0,z,.057,1.004,length*.79,lacquer);
    box(at,.142,z+.045,.049,.031,.134,f.metal);
  }
  box(x,.147,z+.106,w-.1,.026,.026,f.metal,.006);
  const n=Math.max(1,Math.floor(w/.71));
  for(let j=0;j<n;j++){
    const at=x+w*((j+.5)/n-.5);
    if(length<.28||j%3===1)sake(f,at,1.05,z,i+j,true);
    else if((i+j)%2)snack(f,at,1.05,z,i+j);
    else glass(f,at,1.05,z,i+j);
    if(j%2===0)f.pendant(at,z,1.82+(i+j)%3*.064);
  }
}

function draught(f:CafeFittings,u:CafeUnit,seed:number){
  const {box,turned,steel}=f;
  const x=u.x,w=u.width,z=-u.depth;
  box(x,0,z,w-.053,1.015,.48,lacquer,.005);
  box(x,1.012,z,w,.057,.61,oak,.009);
  box(x,.151,z+.26,w-.129,.024,.023,f.metal,.005);
  const n=Math.ceil(w/.077);
  for(let j=1;j<n;j++)box(x+w*(j/n-.5),.052,z+.243,.019,.95,.015,oak);
  const a=x-w*.5+.235;
  box(a,1.069,z+.02,.326,.018,.221,steel);
  turned(a,1.087,z-.041,.058,.264,f.metal,.053);
  box(a,1.325,z-.04,.268,.064,.072,steel,.008);
  for(const d of [-1,1]){
    const at=a+d*.088;
    turned(at,1.26,z+.053,.015,.092,steel,.014);
    box(at,1.339,z+.016,.029,.032,.109,steel);
    turned(at,1.368,z-.03,.014,.123,d===1?f.plum:f.black,.022);
    turned(at,1.087,z+.052,.032,.126,ice,.039);
  }
  for(let j=0;j<Math.min(6,Math.floor((w-.54)/.17));j++)
    sake(f,x+w*.5-j*.17-.12,1.069,z-.075,j+seed,true);
}

/** Standing bars have a rail rather than a row of seats. Reuse the
 * shop's measured passage, counter aisle and contact patches. */
export function tavern(b:Builder,p:Plane,area:SalesArea,window:ShopWindow,h:number,layout:CafeLayout,standing:boolean){
  const f=cafeFittings(b,p,"kissaten",h);
  const seed=Math.abs(Math.floor(p.o[0]*19+p.o[2]*3+area.left*67));
  f.cloth=seed%2?indigo:f.plum;
  const w=area.right-area.left,mid=(area.left+area.right)*.5,z=-area.depth;
  b.inside(()=>{
    for(const [j,u] of layout.units.entries()){
      const i=j+seed;
      if(u.kind==="service")draught(f,u,i);
      else if(standing||u.kind==="case")highRail(f,u,i);
      else if(u.kind==="rail")windowCounter(f,u,i,window.panes,(x,y,z,k)=>snack(f,x,y,z,k));
      else tablePair(f,u,i,(x,y,z,k)=>snack(f,x,y,z,k));
    }
    if(area.depth<1.06)return;
    const shelf=h>=2.57?1.264:1.158;
    f.box(mid,shelf,z+.104,w-.126,.04,.184,lacquer);
    f.box(mid,shelf+.001,z+.197,w-.134,.019,.011,f.light);
    const n=Math.min(24,Math.floor((w-.23)/.144));
    for(let j=0;j<n;j++){
      if((seed+j*3)%7===0)continue;
      sake(f,mid+(j-(n-1)*.5)*Math.min(.174,(w-.21)/n),shelf+.04,z+.103,j+seed);
    }
    diningWall(b,p,area,window,h,layout,standing?"standing":"pub",seed);
  });
  if(!window.surveyed)
    foodSlips(b,window.name,h,w-.112,(u,v)=>f.pt(mid+u,v,z+.036));
}
