// The single-leaf unit is shared with ordinary service doors. Keep the
// lock, hinges, lever, closer and original frame for the entrance survey.
// Change the joinery on the public face, in front of the steel leaf.
import { layer } from "../layers.ts";
import { look, type Builder, type V3 } from "./build.ts";
import type { SmallKitchen } from "./eatery.ts";
import type { Trade } from "./interior.ts";
import { paper } from "./paper.ts";
import { write, type Plane } from "./text.ts";

const bronze=look(0xb99252,layer.metal,.38,.53), dark=look(0x392c27,layer.paint,.69);
const steel=look(0x99988e,layer.metal,.52,.63), ivory=look(0xf5eacc,layer.paint,.67);
const brass=look(0x856d4e,layer.metal,.54,.48), buff=look(0xa18f72,layer.metal,.56,.39);
const pin=look(0x504a43,layer.metal,.72,.42);
const finishes = [0x784a35,0x4b3021,0x795333,0x583427];
const enamel = [0x325556,0x6d342e,0x34404a,0x503933];
// Keep the age of the joinery independent of the sign. The seed comes
// from the bay, so replacing a tenant does not renew the kick plate.
export const refit=(seed:number)=>Math.floor(seed/8)%3;
const lacquer=[0x743627,0x254743,0x763030,0x35465c,0x644035];
export function doorFinish(trade:Trade,coffee:boolean,seed:number,style?:SmallKitchen){
  const age=refit(seed);
  if(style==="curry")return age===0?(seed%2?0x76442a:0x583021):age===1?lacquer[Math.floor(seed/24)]:seed%2?0x1f4a41:0x253f36;
  if(style==="sushi")return age===0?0x876247:age===1?0x70513c:seed%2?0xa17a52:0x936b4c;
  if(style==="pub"||style==="standing")return age===2?0x5d4034:age===1?0x68402b:seed%2?0x412823:0x533728;
  if(style==="grill")return age===0?0x71372a:age===1?0x814832:0x813627;
  return (trade==="food"&&!coffee?finishes:enamel)[seed%4];
}
export function shopDoor(b:Builder,p:Plane,x:number,top:number,trade:Trade,coffee:boolean,seed:number,surveyed:boolean,style?:SmallKitchen) {
  const age=refit(seed);
  const sy=Math.min(1.15,top/2.12), rustic=trade==="food"&&!coffee&&(style!=="curry"||age===0);
  const pale=style==="sushi", standing=style==="standing";
  const wood=look(doorFinish(trade,coffee,seed,style),rustic?layer.wood:layer.paint,[.67,.57,.41][age]);
  const trim=style==="curry"?(rustic?look(0x995f36,layer.wood,.61):age===1?wood:look(0x426555,layer.paint,.43)):
    pale?look(0xc4976a,layer.wood,.56):standing?look(0x723827,layer.wood,.62):
    style==="pub"?look(0x5b3927,layer.wood,.51):rustic?look([0x92623b,0x76523b,0xa67747,0x734b31][seed%4],layer.wood,.54):wood;
  const hardware=trade==="salon" || seed%3===0 && !pale && !standing ? steel : bronze;
  const {o,tx,tz,nx,nz}=p;
  const pt=(u:number,v:number,d:number):V3=>[o[0]+(x+u)*tx+nx*d,o[1]+.04+v*sy,o[2]+(x+u)*tz+nz*d];
  const panel=(u:number,U:number,v:number,V:number,d:number,D:number,m:typeof wood,edge=.002)=>
    b.slab(o,tx,tz,x+u,x+U,.04+sy*v,.04+sy*V,d,D,m,{bevel:edge});
  // The edge of the frame sits at -.19 and the panel at -.21. Stay
  // inside the stop, leaving the cylinder at x=.35 and lever at y=1.03.
  for(const side of [-1,1]){
    const u=side*.463;
    panel(u-.026,u+.026,.023,2.12,-.204,-.164,wood,.006);
    const t=side*.258;
    panel(t-.019,t+.019,1.162,1.838,-.218,-.185,trim);
  }
  panel(-.442,.442,2.077,2.118,-.204,-.164,wood);
  for(const v of [1.178,1.821])panel(-.246,.246,v-.021,v+.021,-.219,-.185,trim);
  for(const v of [.231,.884])panel(-.338,.338,v-.021,v+.021,-.211,-.187,trim);
  panel(-.336,.336,.246,.869,-.212,-.204,rustic?dark:wood);
  for(const side of [-1,1])panel(side*.324-.014,side*.324+.014,.25,.868,-.211,-.187,trim);
  if(rustic){
    const count=pale?(age===2?13:11):standing?5:age===0?6:seed%2?9:7;
    for(let i=0;i<count;i++){
      const u=((i+.5)/count-.5)*.627;
      const a=pale?.011:standing?.029:age===0?.041:.019;
      panel(u-a,u+a,.25,.865,-.206,-.183,i%3===1?wood:trim);
    }
    if(standing){
      for(const v of [.38,.744,1.366,1.635])panel(-.32,.32,v-.011,v+.011,-.191,-.176,trim);
    }else if(style==="curry"){
      for(const v of [1.344,1.508,1.672])panel(-.242,.242,v-.013,v+.013,-.219,-.184,trim);
      panel(-.015,.015,1.195,1.804,-.221,-.188,trim);
    }else if(pale||seed%3!==2)for(const x of (pale?[-.144,-.048,.048,.144]:[-.12,0,.12]))panel(x-.009,x+.009,1.194,1.804,-.226,-.194,trim);
    if(!standing && !pale && style!=="curry" && seed%2===0)panel(-.242,.242,1.56,1.58,-.217,-.188,trim);
  } else {
    if(style==="curry"){
      for(const u of [-.153,.153]){
        panel(u-.133,u+.133,.273,.841,-.206,-.185,trim,.008);
        panel(u-.111,u+.111,.298,.816,-.194,-.179,wood,.006);
      }
      panel(-.242,.242,1.639,1.682,-.218,-.184,trim);
      for(const u of [-.077,.077])panel(u-.008,u+.008,1.68,1.807,-.221,-.189,trim);
      panel(-.132,.132,.742,.806,-.188,-.174,brass,.003);
      write(b,{...p,o:pt(0,0,-.171)},"カレー",0,.774*sy,.188,.047*sy,{font:6,look:ivory,raise:0});
    }else{
    panel(-.242,.242,1.563,1.589,-.212,-.188,trim);
    panel(-.014,.014,1.578,1.811,-.212,-.188,trim);
    panel(-.015,.015,.25,.867,-.205,-.187,trim);
    }
  }
  // Tapered traces of wear along the exposed stile and latch-side
  // moulding. Kept away from hardware, from the glazing and sign.
  if(age!==2){
    const bare=look(age===0?0xaa835e:0x956a53,layer.wood,.77);
    const mark=(u:number,h:number,w:number,H:number,z:number)=>{
      b.quad(pt(u,h,z),pt(u+w,h+H*.14,z),pt(u+w*.72,h+H,z),pt(u+.12*w,h+H*.84,z),bare);
    };
    const k=(seed%7)/7;
    for(let j=0;j<(age===0?6:3);j++){
      const h=.60+.58*Math.abs(Math.cos(seed+3.72*j));
      mark(.476-k*.003-.005*(j%3),h,.003+.001*(j%3),.012+.053*k,-.1626);
    }
    for(let j=0;j<(age===0?4:2);j++)
      mark(.22-k*.19-j*.042,.872+j*.003,.013+k*.023,.004,-.1858);
    if(age===0){
      for(const u of [-.461,.46])panel(u-.021,u+.021,.032,.105,-.165,-.161,brass,.001);
      panel(-.401,.401,.165,.173,-.209,-.197,trim,.001);
    }
  }
  // Low replaceable plate, countersunk at its corners. The polished
  // edge breaks up towards the hinge side.
  const low=.047,tall=age===2?.135:standing?.093:pale?.043:.064,high=low+tall;
  panel(-.381,.381,low,high,-.211,-.202,hardware===steel?steel:brass);
  for(const u of [-.362,.362])for(const v of [low+.011,high-.011])
    panel(u-.004,u+.004,v-.004,v+.004,-.203,-.2,pin,0);
  for(let j=0;j<[5,3,1][age];j++){
    const u=.169+.062*Math.sin(seed+2.47*j),v=low+.009+j*.006;
    panel(u-.077-j*.024,u+.088,v,v+.003,-.203,-.201,hardware===steel?pin:buff,0);
  }
  paper(b,(u,v)=>pt(u,v,-.205),"push",.345,1.364,.097,.086);
  if(trade!=="food" || surveyed || seed%3===2)return;
  // A reversible opening tag hangs from a single hook on the left stile.
  const u=-.346;
  panel(u-.012,u+.012,1.504,1.53,-.215,-.164,hardware);
  panel(u-.005,u+.005,1.46,1.516,-.179,-.176,ivory,0);
  panel(u-.055,u+.055,1.18,1.464,-.193,-.169,coffee?dark:ivory,.006);
  write(b,{...p,o:pt(0,0,-.166)},coffee?"OPEN":"営業中",u,1.322*sy,.084,.244*sy,
    {vertical:true,font:5,look:coffee?ivory:dark,raise:0});
}
