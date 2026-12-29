import { INDOOR,layer } from "../layers.ts";
import { type Builder,look } from "./build.ts";
import type { Plane } from "./text.ts";
import { diningWall } from "./dining-wall.ts";
import type { SalesArea,ShopWindow } from "./merchandise.ts";
import { cafeFittings,type CafeFittings } from "./cafe-fittings.ts";
import type { CafeLayout,CafeUnit } from "./cafe-plan.ts";
import { tablePair,windowCounter } from "./cafe-seats.ts";

export type Menu="diner"|"burgers"|"sushi"|"curry"|"grill";
const scarlet=look(0xa33120,INDOOR,.51),rice=look(0xf5ecda,INDOOR,.72);
const fish=look(0xe9724f,INDOOR,.48),seaweed=look(0x21362b,INDOOR,.54);
const glass=look(0xa2c3bc,INDOOR,.29),navy=look(0x1e354c,INDOOR,.67);
const mustard=look(0xe7aa43,INDOOR,.61),leaf=look(0x87aa54,INDOOR,.62);
const roux=look(0x955127,INDOOR,.34),scallion=look(0x68823a,INDOOR,.6);
const cedar=look(0xb7834b,layer.wood,.53),lacquer=look(0x482921,INDOOR,.39);

function serve(f:CafeFittings,kind:Menu,x:number,y:number,z:number,k:number,show=false){
  const {box,turned,brew,china,cream,metal,black}=f;
  if(kind==="burgers"){
    box(x,y,z,.36,.018,.233,scarlet,.005);
    box(x,y+.018,z,.348,.003,.22,cream);
    const u=x+.114;
    turned(u,y+.021,z,.033,.122,china,.044);
    turned(u,y+.075,z,.038,.039,scarlet,.043);
    turned(u,y+.143,z,.048,.011,cream);
    turned(u,y+.152,z,.004,.072,scarlet,.004,5);
    const c=x-.094;
    turned(c,y+.021,z,.048,.027,mustard,.062);
    turned(c,y+.048,z,.068,.011,leaf);
    turned(c,y+.059,z,.06,.024,brew);
    turned(c,y+.083,z,.064,.013,fish);
    turned(c,y+.096,z,.062,.024,mustard,.044);
    turned(c,y+.12,z,.044,.007,cedar,.024);
    box(x+.02,y+.021,z-.018,.068,.073,.049,scarlet);
    for(let i=0;i<5;i++)box(x-.004+i*.012,y+.094,z-(i%2)*.013,.009,.038+.007*(i%3),.009,mustard);
    return;
  }
  box(x,y,z,.38,.017,.238,lacquer,.004);
  box(x,y+.017,z,.365,.004,.22,cedar);
  if(kind==="sushi"){
    box(x-.038,y+.021,z-.004,.243,.021,.14,f.charcoal,.003);
    for(let i=0;i<3;i++){
      const u=x-.038+(i-1)*.068;
      box(u,y+.042,z,.039,.026,.083,rice,.005);
      box(u,y+.068,z,.049,.016,.097,[fish,mustard,seaweed][(i+k)%3],.004);
      if((i+k)%3===1)box(u,y+.084,z,.051,.004,.018,seaweed);
    }
    turned(x+.132,y+.021,z,.033,.084,f.green,.041);
  }else{
    if(kind==="curry"||kind==="grill"){
      // Rice by the side of the roux. A metal spoon and red pickles.
      // The griddle instead gets a pancake, sauce and spring onions.
      const c=x-.051,back=z-.013,iron=kind==="grill";
      turned(c,y+.021,back,.083,.023,iron?black:china,.106,12);
      if(iron){
        turned(c,y+.044,back,.083,.023,cedar,.08,10);
        turned(c,y+.067,back,.08,.005,brew,.079,10);
        for(let i=-2;i<=2;i++)box(c,y+.072,back+.026*i,.139-i*i*.009,.004,.006,cream);
        for(let j=0;j<6;j++)box(c+.042*Math.cos(j*2.72),y+.076,back+.035*Math.sin(j*2.72),.012,.005,.009,scallion);
      }else{
        turned(c,y+.044,back,.094,.006,roux,.093,12);
        turned(c-.029,y+.05,back,.061,.02,rice,.053,10);
        for(let j=0;j<4;j++)box(c+.044+(j%2)*.015,y+.05,back-.041+.027*j,.026,.013,.019,k%2?mustard:brew,.002);
        box(c-.029,y+.07,back,.026,.005,.018,scarlet);
        box(c,y+.021,z+.102,.162,.006,.009,metal);
        turned(c-.083,y+.022,z+.102,.015,.008,metal);
      }
      turned(x+.119,y+.021,z,.037,.096,glass,.041);
      return;
    }
    // A bowl and a small lacquer cup, sauce and a tea glass.
    turned(x-.071,y+.021,z-.014,.041,.075,show?navy:china,.092,10);
    turned(x-.071,y+.096,z-.014,.083,.013,rice,.061,10);
    for(let j=0;j<3;j++)box(x-.071,y+.109,z-.04+j*.027,.098,.012,.021,[brew,leaf,mustard][(k+j)%3]);
    turned(x+.102,y+.021,z+.015,.029,.059,black,.056);
    turned(x+.102,y+.08,z+.015,.056,.008,scarlet);
    turned(x+.122,y+.021,z-.073,.027,.078,glass,.033);
  }
  for(let j=0;j<2;j++)box(x,y+.022,z+.091+.011*j,.225,.005,.005,cream);
  box(x+.012,y+.021,z+.097,.039,.009,.023,metal);
}

function caseOfMeals(f:CafeFittings,kind:Menu,u:CafeUnit,seed:number){
  const {box,metal,light,cream,black}=f;
  const x=u.x,w=u.width,z=-u.depth,d=u.length,front=z+d*.5;
  box(x,.014,z,w-.014,.622,d-.015,kind==="burgers"?scarlet:cedar);
  box(x,.636,z-d*.5+.016,w-.04,.981,.031,black);
  for(let sign of [-1,1])box(x+(w*.5-.022)*sign,.611,z,.041,1.012,d,metal);
  box(x,1.58,z,w,.049,d,metal);
  for(let row=0;row<2;row++){
    const y=.634+row*.483;
    box(x,y,z,w-.035,.024,d-.008,kind==="sushi"?cedar:f.casework);
    box(x,y+.418,front-.047,w-.091,.015,.067,light);
    if(row)box(x,y-.061,z,w-.054,.061,d-.012,black);
    else box(x,y+.914,z,w-.056,.05,d-.012,black);
    const n=Math.max(1,Math.min(4,Math.floor((w-.074)/.439)));
    for(let i=0;i<n;i++){
      const at=x+((i+.5)/n-.5)*(w-.064);
      if(d>=.253)serve(f,kind,at,y+.024,z+.019,i+row+seed,true);
      else f.cup(at,y+.024,z,1);
      box(at,y-.052,front,.133,.069,.014,cream);
      f.panel(at,y-.031,.089,.008,front+.01,black);
      f.panel(at,y-.05,.053,.005,front+.01,scarlet);
    }
  }
}

function counterOfMeals(f:CafeFittings,kind:Menu,u:CafeUnit){
  const {box,panel,turned,black,metal,light,cream}=f;
  const x=u.x,w=u.width,z=-u.depth;
  const fast=kind==="burgers";
  box(x,0,z,w-.064,.91,.58,fast?scarlet:lacquer,.006);
  box(x,.885,z,w,.071,.62,fast?cream:cedar,.012);
  box(x,.103,z+.29,w-.061,.018,.013,metal);
  box(x,.856,z+.287,w-.052,.014,.024,light);
  const ux=x+w/2-.28;
  box(ux,.956,z,.285,.022,.13,black);
  box(ux,.978,z,.047,.159,.048,metal);
  box(ux,1.055,z+.013,.331,.183,.06,black,.005);
  panel(ux,1.149,.271,.136,z+.046,glass);
  panel(ux,1.156,.196,.016,z+.049,cream);
  const n=Math.min(4,Math.floor((w-.65)/.383));
  for(let i=0;i<n;i++){
    const a=x-w/2+.246+i*.368;
    if(fast){
      turned(a,.956,z,.051,.113,cream,.061);
      for(let r=0;r<5;r++)turned(a,1.059+r*.019,z,.062,.013,cream);
      if(!i)box(a-.121,.956,z,.056,.135,.071,scarlet);
    }else{
      box(a,.956,z,.186,.011,.135,black);
      turned(a+.041,.967,z,.032,.118,lacquer);
      turned(a+.041,1.084,z,.028,.023,scarlet);
      turned(a-.042,.966,z,.034,.116,black);
      for(let j=-2;j<=2;j++)box(a-.042+j*.011,1.081,z,.007,.153-(j%2)*.018,.007,cedar);
    }
  }
}

function menu(f:CafeFittings,area:SalesArea,kind:Menu){
  const {box,panel,words,cream,black,light}=f;
  const w=area.right-area.left,x=(area.right+area.left)/2,z=-area.depth+.043;
  if(w<.7||area.depth<1.14)return;
  const h=Math.min(1.811,f.h-.505),fast=kind==="burgers";
  const N=Math.min(5,Math.max(1,Math.floor((w-.091)/.59))),pitch=Math.min(.69,(w-.113)/N);
  const tint=fast?scarlet:kind==="sushi"?navy:kind==="curry"?f.green:kind==="grill"?lacquer:cedar;
  for(let i=0;i<N;i++){
    const u=x+(i-(N-1)*.5)*pitch,W=pitch-.024;
    box(u,h-.359,z,W,.718,.052,black);
    panel(u,h,W-.033,.682,z+.028,i%2===0?tint:cream);
    const text=i%2===0?light:black;
    if(fast){
      const v=h+.048;
      for(const [j,c]of [mustard,leaf,lacquer,fish,mustard].entries()){
        const wid=[.272,.325,.305,.302,.257][j];
        panel(u,v+(j-2)*.056,wid,.058,z+.032+j*.001,c);
      }
      words(["ORDER","SET","TAKE OUT"][i%3],u,h-.219,z+.043,W*.81,.079,text);
    }else{
      const word=kind==="sushi"?["にぎり","巻物","お茶","本日","鮨"][i]:
        kind==="curry"?["カレー","カツ","辛口","ご飯","大盛"][i]:
        kind==="grill"?["お好み焼","鉄板焼","焼そば","豚玉","海老"][i]:
        ["お品書き","おすすめ","ご飯","一品","御膳"][i];
      words(word,u,h+.051,z+.037,W*.805,.127,text);
      panel(u,h-.104,W*.68,.011,z+.037,text);
      panel(u,h-.18,W*.39,.009,z+.037,text);
    }
  }
}

/** The door and the through aisle use the same separations as the cafés.
 * Plated meals only appear as window models or on selected tables. */
export function diningRoom(b:Builder,p:Plane,area:SalesArea,window:ShopWindow,h:number,kind:Menu,layout:CafeLayout){
  const f=cafeFittings(b,p,kind==="burgers"?"coffee":"kissaten",h);
  if(kind==="burgers"){ f.cloth=scarlet; f.casework=blackShelf; }
  else if(kind==="sushi")f.cloth=navy;
  else if(kind==="curry"){ f.cloth=f.green; f.casework=f.green; }
  const seed=Math.abs(Math.trunc(p.o[0]*11.42+p.o[2]*29.34+area.left*141.2));
  const meal=(x:number,y:number,z:number,k:number)=>{
    if(kind!=="curry"&&kind!=="grill"&&k%3===0)f.cup(x+.038,y,z,1);
    else serve(f,kind,x,y,z,k);
  };
  b.inside(()=>{
    menu(f,area,kind);
    for(const [i,u]of layout.units.entries()){
      const k=i+seed;
      if(u.kind==="case")caseOfMeals(f,kind,u,k);
      if(u.kind==="rail")windowCounter(f,u,k,window.panes,meal);
      if(u.kind==="booth")tablePair(f,u,k,meal);
      if(u.kind==="service")counterOfMeals(f,kind,u);
    }
    diningWall(b,p,area,window,h,layout,kind,seed);
  });
}
const blackShelf=look(0x332721,INDOOR,.51);
