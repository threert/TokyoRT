import { EMISSIVE,INDOOR,layer } from "../layers.ts";
import { type Builder,look,type Look } from "./build.ts";
import { counter } from "./counter.ts";
import { type Plane,write } from "./text.ts";
import type { CafeKind } from "./cafe-plan.ts";

const walnut=look(0x5a3624,layer.wood,.49), oak=look(0xb98049,layer.wood,.62);
const table=look(0x885134,layer.wood,.41), steel=look(0xbbbbb1,layer.metal,.26,.68),brass=look(0xbc965b,layer.metal,.39,.63);
const black=look(0x222221,INDOOR,.52), charcoal=look(0x343532,INDOOR,.67), cream=look(0xf1e2c8,INDOOR,.68);
const paper=look(0xe8dcc3,INDOOR,.77),china=look(0xfff2d8,INDOOR,.31);
const green=look(0x28574b,INDOOR,.72),plum=look(0x7b3232,INDOOR,.57);
const milk=look(0xffeace,EMISSIVE,.36,.82),gold=look(0xffcb76,EMISSIVE,.44,1.12);
const brew=look(0x502718,INDOOR,.28),foam=look(0xb27a52,INDOOR,.49);
const ceramic=look(0x45645b,INDOOR,.35),grain=look(0xc89866,INDOOR,.69);
const glaze=look(0x442720,INDOOR,.38),berry=look(0xb3291b,INDOOR,.49);

export function cafeFittings(b:Builder,p:Plane,kind:CafeKind,h:number) {
  const {pt,panel,round}=counter(b,p);
  const old=kind==="kissaten",wood=old?walnut:oak,top=old?table:oak;
  const cloth=old?plum:green,metal=old?brass:steel,light=old?gold:milk;
  // x along the wall, y from the floor, z negative behind the glass.
  function box(x:number,y:number,z:number,w:number,H:number,d:number,m:Look,e=0){
    if(w>.002&&H>.002&&d>.002)b.slab(p.o,p.tx,p.tz,x-w/2,x+w/2,y,y+H,z-d/2,z+d/2,m,{bevel:e});
  }
  function words(s:string,x:number,y:number,z:number,w:number,H:number,m:Look=cream,font=3){
    write(b,{...p,o:pt(0,0,z)},s,x,y,w,H,{font,look:m,raise:0});
  }
  function turned(x:number,y:number,z:number,r:number,H:number,m:Look,cap=r,n=8){
    const at=(k:number,r:number,off:number)=>pt(x+r*Math.cos(k*Math.PI*2/n),y+off,z+r*Math.sin(k*Math.PI*2/n));
    for(let i=0;i<n;i++){
      b.quad(at(i,r,0),at(i,cap,H),at(i+1,cap,H),at(i+1,r,0),m);
    }
    const ring=b.pos.length/3;
    for(let i=0;i<n;i++)b.vertex(...at(i,cap,H),0,1,0,m);
    for(let i=1;i<n-1;i++)b.tri(ring,ring+i+1,ring+i);
  }
  function pendant(x:number,z:number,y:number){
    y=Math.min(y,h-.29);
    if(y<1.62)return;
    turned(x,h-.036,z,.058,.036,black,.058,6);
    turned(x,y+.16,z,.009,h-y-.186,black,.009,5);
    turned(x,y+.14,z,.048,.059,metal);
    turned(x,y,z,old?.174:.146,.166,old?plum:charcoal,.047,10);
    turned(x,y-.018,z,old?.16:.136,.021,light,.136,10);
    turned(x,y-.052,z,.048,.055,light,.063,7);
  }
  function cup(x:number,y:number,z:number,style:number){
    const m=style===2?ceramic:china;
    if(style===1){
      turned(x,y,z,.037,.115,paper,.047);
      turned(x,y+.039,z,.042,.045,cloth,.046);
      turned(x,y+.115,z,.05,.012,black,.048);
      return;
    }
    turned(x,y,z,.078,.011,m,.091,10);
    turned(x,y+.01,z,.031,.065,m,.049,10);
    turned(x,y+.075,z,.044,.002,style===2?foam:brew,.044,10);
    // A porcelain ear, open at the centre, and a spoon on the saucer.
    box(x+.055,y+.03,z,.034,.008,.009,m);
    box(x+.059,y+.059,z,.026,.009,.009,m);
    box(x+.068,y+.032,z,.009,.03,.009,m);
    box(x-.059,y+.012,z+.005,.007,.004,.115,steel);
  }
  function cake(x:number,y:number,z:number,n:number){
    const white=n%3===0,spongy=n%3!==1;
    turned(x,y,z,.085,.012,cream,.091,8);
    if(!spongy){
      turned(x,y+.012,z,.057,.069,grain,.043);
      turned(x,y+.081,z,.045,.012,brew);
      turned(x,y+.093,z,.025,.021,china,.008,6);
    }else{
      for(let k=0;k<3;k++)box(x,y+.012+.025*k,z,.116,.019,.085,white?grain:brew);
      for(let k=0;k<3;k++)box(x,y+.031+.025*k,z,.116,.006,.086,white?china:glaze);
      if(white)turned(x,y+.087,z,.019,.033,berry,.009,6);
      else box(x+.018,y+.087,z,.035,.018,.015,glaze);
    }
  }
  function bag(x:number,y:number,z:number,j:number){
    const body=[paper,green,grain,plum][j%4];
    box(x,y,z,.112,.182,.076,body,.005);
    box(x,y+.182,z,.112,.027,.028,body);
    box(x,y+.206,z,.117,.013,.012,black);
    panel(x,y+.11,.072,.075,z+.04,j%2===0?cloth:paper);
    panel(x,y+.105,.047,.011,z+.043,j%2===0?cream:black);
    panel(x,y+.084,.034,.005,z+.043,j%2===0?cream:black);
  }
  return {b,p,h,old,pt,box,panel,round,words,turned,pendant,cup,cake,bag,
    black,charcoal,casework:old?walnut:charcoal,metal,wood,cloth,top,paper,cream,china,light,brass,steel,green,plum,brew,grain};
}

export type CafeFittings=ReturnType<typeof cafeFittings>;
