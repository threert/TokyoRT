// A freestanding, level case on four independently adjusted feet.
// Keep the ordinary kit part through walk clearance and parking. Only a
// surviving part with support under *all* its feet can be upgraded.
import { CASE_DECK, CASE_STRIP, CASE_WOOD, INDOOR, SIGN, layer } from "../layers.ts";
import { CASE_GLASS, dumplingShop } from "../../src/glazing.ts";
import { sampleSurface } from "../streets/footing.ts";
import { look, type Builder, type Placed } from "./build.ts";
import { frame } from "./shop-frame.ts";
import { stripLight,stripHeights,receiver } from "./strip-light.ts";
import { portion, selections } from "./machichuka.ts";
import type { Plane } from "./text.ts";

const pending=new WeakMap<Builder,Set<Placed>>();
export function requestCase(b:Builder,title:string){
  const p=b.placed.at(-1);
  if(p?.piece!=="shop.case"||!dumplingShop(title))return;
  const set=pending.get(b)??new Set<Placed>();
  set.add(p);pending.set(b,set);
}

const feet=[[-.461,-.119],[.461,-.119],[-.461,.119],[.461,.119]];
export function installCases(b:Builder,groundEnd:number){
  const set=pending.get(b);
  if(!set)return;
  pending.delete(b);
  const owners=b.placed.filter(p=>set.has(p));
  if(!owners.length)return;
  const stations=owners.flatMap((p,i)=>{
    const c=Math.cos(p.turn),s=Math.sin(p.turn);
    return feet.map(([x,z],j)=>({x:p.x+b.ox+x*c+z*s,z:p.z+b.oz+z*c-x*s,near:p.y,index:i*4+j}));
  });
  const heights:number[]=[];
  sampleSurface({pos:b.pos,idx:b.idx.slice(0,groundEnd),ox:b.ox,oz:b.oz},stations,heights);
  owners.forEach((q,i)=>{
    const h=feet.map((_,j)=>heights[i*4+j]);
    if(h.some(y=>!Number.isFinite(y)||Math.abs(y-q.y)>.19))return;
    const y=Math.max(...h),c=Math.cos(q.turn),s=Math.sin(q.turn);
    if(y-Math.min(...h)>.092)return;
    b.placed.splice(b.placed.indexOf(q),1);
    const from=b.idx.length,extra=b.placed.length;
    foodCase(b,{o:[q.x+b.ox,y,q.z+b.oz],tx:c,tz:-s,nx:s,nz:c},h.map(v=>v-y));
    b.trace?.inherit(q,b.placed,extra);
    b.smallShadows.push([from,b.idx.length]);
    b.cases.push([q.x,q.z,y,q.turn]);
  });
}

const ash=look(0x744027,layer.wood,.51),cherry=look(0x76341f,layer.wood,.4),
  black=look(0x1f1c1a,layer.paint,.49),iron=look(0x4c4640,layer.metal,.38,.55),
  gold=look(0xc09a58,layer.metal,.32,.61),steel=look(0xb4b5b0,layer.metal,.25,.63),
  ochre=look(0x58351e,layer.wood,.55),maroon=look(0x8b211b,layer.paint,.51),
  silk=look(0xffedc7,INDOOR,.55,.16),ink=look(0x2e2020,INDOOR,.51),
  crimson=look(0xb1291b,INDOOR,.51),bulb=look(0xffefd7,CASE_STRIP,.28,.84);

export function foodCase(b:Builder,p:Plane,level:number[]){
  const {at,box,tube,rect,letters}=frame(b,p);
  const first=b.idx.length,start=b.pos.length/3;
  for(const [i,[x,z]] of feet.entries()){
    const y=level[i];
    box(x-.029,x+.029,y-.002,y+.018,z-.026,z+.026,black,.004,"");
    box(x-.012,x+.012,y+.016,.072,z-.012,z+.012,steel,.003,"");
    box(x-.024,x+.024,.045,.073,z-.024,z+.024,iron,.002,"");
  }
  box(-.508,.508,.062,.123,-.158,.149,black,.007,"");
  box(-.539,.539,.108,.475,-.177,.156,ash,.008,"");
  box(-.532,.532,.112,.142,.156,.164,gold,.003);
  box(-.532,.532,.432,.477,.156,.174,cherry,.005);
  box(-.503,.503,.157,.418,.155,.165,black,.005);
  // Laminated photo strip and take-out offer, held inside the kickplate.
  const sheet=b.programs?.["photo.gyoza"];
  if(sheet!==undefined&&Number.isInteger(sheet)&&sheet>=0&&sheet<256){
    b.quad(at(-.486,.17,.167),at(-.135,.17,.167),at(-.135,.405,.167),at(-.486,.405,.167),
      look(0xffffff,SIGN,.46,.26),sheet,[.014,.014,.986,.986]);
  }else{
    rect(-.486,-.135,.17,.405,.167,maroon);
    letters("点心",-.31,.288,.17,.275,.107,silk,5);
  }
  rect(-.135,.484,.17,.405,.167,maroon);
  letters("お持ち帰り",.174,.325,.17,.49,.09,silk,5);
  letters("水餃子  5個   480円",.174,.22,.17,.445,.05,silk);
  for(const x of [-.519,.519]){
    box(x-.021,x+.021,.47,1.565,-.18,-.145,ash,.005,"");
    box(x-.02,x+.02,.47,1.565,.134,.179,cherry,.005,"");
    box(x-.008,x+.008,.47,1.565,.177,.181,gold,.001);
    for(const y of [.128,.45,.496,1.568])
      box(x-.005,x+.005,y-.005,y+.005,.16,.18,steel,.002);
  }
  box(-.507,.507,.467,1.541,-.177,-.148,ochre,.003,"f");
  // The wood back and lacquer shelves are planar. Split those faces to
  // carry the soft shadow gradients, retaining their original outline.
  receiver(b,at(-.507,.467,-.148),[p.tx*1.014,0,p.tz*1.014],[0,1.074,0],[p.nx,0,p.nz],42,56,
    look(0x664334,CASE_WOOD,.55));
  box(-.54,.54,1.53,1.611,-.18,.18,ash,.005,"");
  box(-.53,.53,1.54,1.601,.179,.182,maroon);
  letters("手包み餃子   ・   麺   ・   飯",0,1.571,.185,.785,.037,silk,5);
  for(const h of stripHeights){
    box(-.5,.5,h-.024,h,-.122,-.077,iron,.003,"");
    box(-.484,.484,h-.028,h-.023,-.118,-.081,bulb,0,"");
    box(-.503,.503,h-.023,h,.085,.122,gold,.002,"");
    box(-.478,.478,h-.027,h-.021,.09,.113,bulb,0,"");
  }
  b.inside(()=>{
    for(let j=0;j<3;j++){
      const h=1.183-.342*j;
      box(-.515,.515,h-.019,h,-.153,.149,black,.003,"");
      box(-.486,.486,h-.001,h+.003,-.134,.119,maroon,.001,"t");
      receiver(b,at(-.486,h+.003,.119),[p.tx*.972,0,p.tz*.972],[-p.nx*.253,0,-p.nz*.253],
        [0,1,0],60,16,look(0x642321,CASE_DECK,.34));
      box(-.503,.503,h-.019,h-.006,.147,.153,gold,.001,"");
      for(let i=0;i<3;i++){
        const x=(i-1)*.322,dish=j*3+i;
        const [name,cost]=selections[dish];
        // Angled display cradles. Lip does not intersect either the
        // shelf below the replica or the glazing in front of the tags.
        const tilt=[.542,.371,.228][j],y=h+.008+Math.sin(tilt)*.117;
        box(x-.076,x+.076,h+.003,h+.013,-.098,.057,iron,.004,"");
        for(const e of [-.036,.036]){
          tube([x+e,h,-.057],[x+e,y+Math.tan(tilt)*.04,-.056],.017,gold);
          const touch=y-Math.tan(tilt)*.061-.005;
          tube([x+e,y+Math.tan(tilt)*.064-.005,-.08],[x+e,touch,.045],.011,iron);
          tube([x+e,h+.009,.045],[x+e,touch,.045],.015,gold);
        }
        portion(b,p,x,y,-.016,dish,tilt);
        box(x-.12,x+.12,h-.013,h+.049,.127,.143,black,.003,"");
        rect(x-.115,x+.115,h-.009,h+.045,.145,silk);
        rect(x-.113,x-.102,h-.007,h+.043,.146,crimson);
        letters(name,x-.049,h+.02,.148,.094,.026,ink,3);
        letters(cost+"円",x+.055,h+.018,.148,.103,.031,crimson,1);
      }
    }
    for(const x of [-.481,.481]){
      for(let i=0;i<18;i++){
        const h=.553+i*.052;
        rect(x-.004,x+.004,h,h+.023,-.145,black);
      }
    }
  });
  stripLight(b,p,first,start);
  function pane(x:number,z:number,turn:number,w:number){
    const [X,Y,Z]=at(x,1.003,z);
    b.put("glass.pane",X,Y,Z,Math.atan2(p.nx,p.nz)+turn,{sx:w,sy:1.054,tint:CASE_GLASS});
  }
  pane(0,.166,0,1.007);
  // Clip-in handle, key cylinder and gasket around the fixed lights.
  for(const x of [-.495,.495])box(x-.004,x+.004,.48,1.53,.149,.169,black,.001);
  for(const y of [.612,.732])tube([.449,y,.164],[.449,y,.19],.014,iron);
  tube([.449,.602,.19],[.449,.742,.19],.015,steel);
  b.bar([at(.449,.553,.157),at(.449,.553,.179)],.015,steel,12);
  rect(.446,.452,.546,.56,.181,black);
  for(const s of [-1,1])pane(.514*s,-.005,s*Math.PI*.5,.293);
}
