import type {CafeUnit} from "./cafe-plan.ts";
import type {CafeFittings} from "./cafe-fittings.ts";
import {namePosition,type WindowPanes} from "./studio-plan.ts";

type TableSetting=(x:number,y:number,z:number,seed:number)=>void;
export function windowCounter(f:CafeFittings,u:CafeUnit,seed:number,panes?:WindowPanes,serve?:TableSetting) {
  const {box,turned,cup,metal,black,wood,cloth,top,cream,pendant}=f;
  const x=u.x,z=-u.depth+.392,w=u.width;
  box(x,.904,z,w,.054,.402,top,.009);
  box(x,.809,z-.06,w-.035,.096,.102,wood);
  for(const end of [-1,1]){
    box(x+end*(w*.5-.048),.03,z,.06,.874,.365,wood);
    box(x+end*(w*.5-.048),0,z,.062,.044,.367,black);
  }
  box(x,.236,z-.099,w-.052,.03,.031,metal);
  const pitch=w/u.seats;
  for(let i=0;i<u.seats;i++){
    const at=x+pitch*(i+.5-u.seats*.5),back=-u.depth-.226+Math.sin(i*4.4+seed)*.066;
    // A cast foot, a hoop for the heels and a padded rotating seat.
    turned(at,0,back,.207,.026,black,.181);
    turned(at,.024,back,.034,.577,metal,.025,6);
    turned(at,.592,back,.177,.055,cloth,.183,10);
    for(const e of [-1,1])box(at+.072*e,.235,back+.073,.014,.018,.159,metal);
    box(at,.235,back,.16,.018,.019,metal);
    box(at,.236,back+.147,.211,.017,.018,black);
    box(at,.78,z+.154,.133,.081,.064,black);
    for(const e of [-1,1])box(at+.03*e,.808,z+.188,.018,.015,.005,cream);
    if(serve){
      if((seed+i)%4===1)serve(at,.958,z,seed+i);
    }else if((seed+i)%3===1)cup(at-.097,.958,z,(i+seed)%2);
    if(i%2===0)pendant(at,z,1.86+.058*((i+seed)%3));
  }
  if(w>=1.13&&!serve){
    const sign=namePosition(x-w*.5+.06,x+w*.5-.06,.41,x+.16*w,panes);
    box(sign,.958,z+.135,.34,.19,.026,black,.003);
    f.words(f.old?"自家焙煎":"COFFEE",sign,1.074,z+.151,.297,.06,cream);
    f.words("OPEN",sign,1.005,z+.151,.163,.035,f.light);
  }
}

export function tablePair(f:CafeFittings,u:CafeUnit,seed:number,serve?:TableSetting) {
  const {box,turned,cup,metal,casework,black,wood,cloth,cream,top,pendant}=f;
  const x=u.x,z=-u.depth,w=u.width;
  const half=w/2;
  // Two low benches face each other, leaving the street side open.
  for(const s of [-1,1]){
    const at=x+s*(half-.252),edge=x+s*(half-.063);
    box(at,0,z,.364,.101,.736,black);
    box(at,.095,z,.406,.292,.772,casework,.008);
    box(at-s*.027,.38,z,.425,.088,.796,cloth,.016);
    box(edge,.236,z,.106,.652,.8,wood,.008);
    for(let k=-1;k<=1;k++)box(edge-s*.052,.47,z+k*.262,.092,.39,.258,cloth,.012);
    box(edge,.868,z,.128,.046,.817,top,.009);
    box(edge,.872,z+.408,.112,.014,.009,metal);
  }
  turned(x,0,z,.224,.035,black,.19,9);
  turned(x,.032,z,.044,.646,metal,.038);
  box(x,.671,z,.632,.046,.764,top,.012);
  box(x,.665,z+.373,.611,.014,.017,metal);
  box(x,.717,z-.286,.141,.119,.088,casework,.007);
  box(x,.834,z-.287,.105,.033,.019,cream);
  if(serve)serve(x,.717,z,seed);
  else if(seed%3!==1) {
    cup(x-.159,.717,z+.089,0);
    if(seed%4!==0)f.cake(x+.113,.717,z-.002,seed%3);
  }else{
    box(x,.717,z+.06,.234,.009,.276,cream);
    box(x,.726,z+.06,.226,.004,.27,cloth);
  }
  pendant(x,z,1.74+.051*(seed%3));
}
