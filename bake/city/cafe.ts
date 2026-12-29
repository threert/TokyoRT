import {INDOOR,layer} from "../layers.ts";
import {type Builder,look} from "./build.ts";
import type {Plane} from "./text.ts";
import type {SalesArea,ShopWindow} from "./merchandise.ts";
import {cafeFittings,type CafeFittings} from "./cafe-fittings.ts";
import type {CafeKind,CafeLayout,CafeUnit} from "./cafe-plan.ts";
import {cafeWalls} from "./cafe-walls.ts";
import {cakeCase} from "./cafe-display.ts";
import {tablePair,windowCounter} from "./cafe-seats.ts";

export function cafeFinish(kind:CafeKind){
  const old=kind==="kissaten";
  return {
    floor:look(old?0x926950:0xa29786,old?layer.wood:layer.granite,.56),
    side:look(old?0x906244:0xddd1bc,old?layer.wood:INDOOR,.71),
    back:look(old?0x584035:0x446157,INDOOR,.67),
    top:look(old?0x483431:0x565452,INDOOR,.72)
  };
}

function brewer(f:CafeFittings,x:number,y:number,z:number){
  const {box,round,panel,turned,metal,steel,black,cloth,light,china}=f;
  box(x,y,z,.536,.045,.354,steel,.008);
  box(x,y+.041,z-.111,.507,.332,.118,black,.009);
  for(let e of [-1,1]) {
    box(x+.239*e,y+.042,z,.055,.343,.316,cloth,.007);
    box(x+.103*e,y+.186,z+.034,.117,.038,.135,metal);
    turned(x+.103*e,y+.151,z+.04,.031,.048,black);
    box(x+.103*e,y+.181,z+.128,.024,.027,.144,black);
    turned(x+.103*e,y+.044,z+.046,.037,.077,china,.049);
  }
  box(x,y+.224,z,.545,.146,.35,metal,.013);
  panel(x,y+.302,.45,.083,z+.178,black);
  round(x,y+.302,z+.178,z+.194,.035,.034,steel,china,8);
  for(let s of [-1,1])for(let i=0;i<3;i++)
    panel(x+s*(.085+i*.049),y+.299,.025,.019,z+.183,i===1?light:steel);
  box(x,y+.37,z,.45,.023,.286,steel);
  for(let i=0;i<4;i++)turned(x+(i-1.5)*.098,y+.393,z,.043,.073,china,.034);
}

function till(f:CafeFittings,u:CafeUnit,seed:number){
  const {box,words,metal,panel,turned,black,casework,top,wood,light,cream,cloth,old}=f;
  const x=u.x,w=u.width,z=-u.depth,face=z+.307,offset=(seed%2?1:-1);
  box(x,0,z,w-.105,.128,.515,black);
  box(x,.119,z,w-.042,.78,.573,casework);
  box(x,.886,z,w,.068,.617,top,.007);
  const panels=Math.max(1,Math.round(w/.43));
  for(let i=0;i<panels;i++)
    box(x+(i+.5-panels/2)*(w-.095)/panels,.143,face-.014,(w-.095)/panels-.012,.704,.038,wood,.005);
  box(x,.857,face-.005,w-.073,.016,.021,light);
  const cash=x-offset*(w*.5-.36);
  box(cash,.954,z+.069,.272,.033,.19,black);
  box(cash,.987,z+.035,.04,.151,.037,metal);
  box(cash,1.083,z+.048,.316,.182,.061,black,.009);
  panel(cash,1.173,.26,.137,z+.08,cloth);
  panel(cash,1.166,.14,.024,z+.083,cream);
  const bar=x+offset*(w*.5-.405);
  brewer(f,bar,.954,z+.04);
  if(w>1.94){
    const g=bar-offset*.498;
    box(g,.954,z,.211,.224,.25,black,.007);
    turned(g,1.178,z,.059,.137,metal);
    turned(g,1.309,z,.057,.171,f.brew,.107,10);
    turned(g,1.48,z,.112,.021,black);
    box(g,1.177,z+.093,.07,.084,.119,metal);
  }
  for(let i=0;i<Math.min(4,Math.floor((w-1.68)/.22));i++){
    const a=cash+offset*(.362+i*.198);
    if(i%2===0)f.bag(a,.954,z+.101,seed+i);
    else {
      turned(a,.954,z,.042,.2,f.china,.052);
      for(let k=1;k<4;k++)turned(a,1.094+.016*k,z,.055,.007,metal);
    }
  }
  const width=Math.min(.82,w*.48),Y=Math.min(f.h-.39,2.16);
  const order=x-offset*Math.max(0,(w-width)*.5-.12);
  if(Y>1.88){
    for(const at of [-.38,.38])turned(order+at*width,Y+.117,z+.152,.009,f.h-Y-.118,metal,.009,5);
    box(order,Y-.132,z+.15,width,.272,.073,black);
    words(old?"お会計":"ORDER",order,Y,z+.194,width*.84,.114,light);
  }
  if(w>3.22)f.pendant(x+offset*(w*.5-.47),z-.075,2.06);
}

function specials(f:CafeFittings,area:SalesArea,deep:boolean,surveyed:boolean){
  const {box,panel,words,wood,black,light,cream,brass,old}=f;
  const x=(area.left+area.right)*.5,z=-area.depth+.039,span=area.right-area.left;
  const w=Math.min(span-.16,2.13),h=Math.min(1.851,f.h-.497);
  if(w<.68||h<1.14)return;
  const tint=old?black:f.green;
  box(x,h-.343,z,w,.684,.053,wood);
  panel(x,h,w-.047,.633,z+.03,tint);
  words(old?"喫茶メニュー":"HOUSE COFFEE",x,h+.183,z+.034,w*.81,.131,light);
  panel(x,h+.069,w-.143,.012,z+.035,brass);
  for(const [i,name]of (old?["ブレンド","ケーキセット"]:["AMERICANO","CAFE LATTE"]).entries()){
    words(name,x-w*.135,h-.034-i*.131,z+.037,w*.507,.092,cream);
    words(surveyed?(i?"ICED":"HOT"):old?(i?"880":"450"):(i?"520":"390"),x+w*.32,h-.034-i*.131,z+.038,w*.191,.089,cream);
  }
  if(!deep||span<2.94)return;
  for(let e of [-1,1]){
    const width=Math.min(1.23,(span-w)*.5-.12),u=x+e*(w/2+.047+width*.5);
    for(let row=0;row<2;row++){
      const y=h-.36+row*.335;
      box(u,y,z+.064,width,.035,.197,wood,.003);
      const n=Math.max(1,Math.min(5,Math.floor(width/.187)));
      for(let i=0;i<n;i++)f.bag(u+((i+.5)/n-.5)*width,y+.035,z+.082,i+row+3);
    }
  }
}

export function cafe(b:Builder,p:Plane,area:SalesArea,h:number,kind:CafeKind,layout:CafeLayout,window:ShopWindow){
  const f=cafeFittings(b,p,kind,h);
  const seed=Math.abs(Math.floor(p.o[0]*23.148+p.o[2]*91.483+area.left*29.37));
  b.inside(()=>{
    cafeWalls(f,area,seed);
    const deep=layout.units.some(u=>u.kind==="service");
    if(deep||!layout.units.length||area.depth>1.41)specials(f,area,deep,!!window.surveyed);
    const cases=layout.units.filter(u=>u.kind==="case");
    // Pick one display for the entire window, away from mullions.
    const principal=cases.sort((a,b)=>b.width-a.width || a.x-b.x)[0];
    for(const [k,u] of layout.units.entries()){
      const offset=seed+k*7;
      if(u.kind==="service")till(f,u,offset);
      if(u.kind==="rail")windowCounter(f,u,offset,window.panes);
      if(u.kind==="booth")tablePair(f,u,offset);
      if(u.kind==="case")cakeCase(f,u,offset,window.panes,u===principal,!!window.surveyed);
    }
  });
}
