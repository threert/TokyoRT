// Equipment visible from the street. Stations stand on the floor, each
// task light has a support, and the work surface stays clear of the door.
import { EMISSIVE, INDOOR, layer } from "../layers.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import { counter, aluminium, caseBlack, lacquer } from "./counter.ts";
import { write, type Plane } from "./text.ts";
import type { SalesArea } from "./merchandise.ts";
import { studioPlan, type WindowPanes, type Service, type Station } from "./studio-plan.ts";
import { sidePrints, studioCase } from "./studio-window.ts";

const warm = look(0xffedd5, EMISSIVE, .36, .54), lamp = look(0xf7fbfe, EMISSIVE, .32, .57);
const brass = look(0xb69455,layer.metal,.28,.68), walnut = look(0x80563d,layer.wood,.51);
const oil = look(0x434441,layer.metal,.5,.55), steel = look(0xa8b0ad,layer.metal,.2,.81);
const blush = look(0xc39587, INDOOR, .68), wine = look(0x794141,INDOOR,.7), teal = look(0x345150,INDOOR,.61);
const glass = look(0xc3cbcb,layer.metal,.088,.97), oat = look(0xe0d0b9, INDOOR, .64);
const polish = [0xefc19e,0xc88774,0xcb717c,0xe78086,0xb4394d,0x7b263b,0xa9476b,0xd389a2,0xbea2bf,0x836481,0x594463,0x424466,0x597291,0x5e9084,0x697756,0xcda35a].map(v=>look(v,INDOOR,.24));
const shampoo = [0x8f4a2a,0xfcf1cd,0x34454e,0x3d5349,0x5c7d7a].map(v=>look(v,INDOOR,.34));

export function studio(b:Builder,p:Plane,room:SalesArea,height:number,kind:Service,passage:[number,number]|undefined,
  upholstery:number,alternate:boolean,colours:number[],windows?:WindowPanes) {
  const {pt, panel, round} = counter(b,p), plan = studioPlan(room,passage,kind,windows);
  const {left:l, right:r, depth:D} = room, span = r-l, mid = plan.mid, Z = -D+.046;
  const hair = kind==="hair", nails = kind==="nails", lampY = Math.min(2.12,height-.15);
  const fabric = look(upholstery, INDOOR, .64);
  const trim = nails ? (alternate ? wine : teal) : hair ? walnut : caseBlack;
  const title = hair ? "HAIR" : nails ? "NAIL" : "PHOTO";
  function box(x:number,y:number,z:number,w:number,h:number,d:number,m:Look,e=0){
    if(w>.001 && h>.001 && d>.001) b.slab(p.o,p.tx,p.tz,x-w/2,x+w/2,y,y+h,z-d/2,z+d/2,m,{bevel:e});
  }
  function spindle(x:number,y:number,z:number,h:number,radius:number,m:Look,top=radius,n=8){
    const ring=(k:number)=>pt(x+Math.cos(k*Math.PI*2/n)*top,y+h,z+Math.sin(k*Math.PI*2/n)*top);
    const lower=(i:number)=>pt(x+Math.cos(i*Math.PI*2/n)*radius,y,z+Math.sin(i*Math.PI*2/n)*radius);
    const cap = b.vertex(...pt(x,y+h,z),0,1,0,m);
    for(let k=0;k<n;k++){
      const a=ring(k), c=ring(k+1);
      b.quad(lower(k),a,c,lower(k+1),m);
      b.tri(cap,b.vertex(...c,0,1,0,m),b.vertex(...a,0,1,0,m));
    }
  }
  function label(x:number,y:number,z:number,w:number,h:number,text:string,m:Look){
    write(b,{...p,o:pt(0,0,z)},text,x,y,w,h,{font:3,look:m,raise:.002});
  }
  function bottle(x:number,y:number,z:number,j:number,large=false){
    const m=large?shampoo[j%shampoo.length]:polish[j%polish.length];
    if(large){
      spindle(x,y,z,.167,.038,m,.037,7);
      spindle(x,y+.167,z,.034,.036,m,.015,7);
      box(x,y+.199,z,.031,.04,.03,caseBlack);
      box(x+.013,y+.236,z,.057,.012,.016,caseBlack);
      panel(x,y+.096,.049,.057,z+.038,j%shampoo.length===1?teal:oat);
    } else {
      box(x,y,z,.043,.055,.039,m,.005);
      box(x,y+.054,z,.026,.044,.026,j%3?caseBlack:brass);
    }
  }
  // A swivelling chair, with separate cushion, back, lift and foot plate.
  function chair(x:number,z:number,side:number,heavy:boolean,cloth:Look){
    const W=heavy?.53:.414, seat=heavy?.49:.438, dz=heavy?.43:.354;
    spindle(x,.003,z,.043,heavy?.285:.204,steel,heavy?.232:.164,12);
    spindle(x,.046,z,seat-.05,heavy?.066:.035,steel);
    box(x,seat-.026,z,W-.055,.052,dz-.045,oil,.009);
    box(x,seat+.006,z,W,.093,dz,cloth,.028);
    box(x,seat+.078,z-side*(dz*.5-.009),W,.28+(heavy?.14:0),.089,cloth,.026);
    if(heavy){
      for(const s of [-1,1]){
        box(x+s*.286,seat+.03,z,.037,.195,.305,oil,.009);
        box(x+s*.286,seat+.215,z,.075,.046,.39,cloth,.014);
        box(x+s*.16,.18,z+side*.207,.024,.031,.445,steel);
        box(x+s*.16,.204,z,.027,.27,.024,steel);
      }
      box(x,.155,z+side*.482,.398,.04,.156,caseBlack,.009);
    }
  }
  function manicure({x,depth}:Station){
    const z=-depth;
    box(x,.71,z,1.16,.049,.56,lacquer,.009);
    box(x-.42,.016,z,.258,.695,.482,trim,.01);
    for(let j=0;j<3;j++){
      box(x-.42,.112+j*.19,z+.25,.246,.18,.022,alternate?oat:blush,.004);
      box(x-.42,.247+j*.19,z+.264,.085,.012,.012,brass);
    }
    for(const s of [-1,1]) box(x+.512,0,z+s*.207,.036,.715,.037,brass);
    box(x+.2,.635,z-.234,.659,.07,.028,trim);
    chair(x+.065,z+.617,-1,false,alternate?blush:fabric);
    chair(x+.065,z-.62,1,false,fabric);
    // The client's hand rest, an arched curing lamp and a colour tray.
    box(x+.04,.759,z+.108,.34,.058,.131,blush,.019);
    box(x-.407,.759,z,.205,.027,.179,caseBlack);
    for(const s of [-1,1])box(x-.407+s*.091,.781,z,.024,.079,.159,lacquer,.009);
    box(x-.407,.848,z,.205,.052,.171,lacquer,.016);
    box(x-.407,.842,z,.153,.007,.14,look(0xb1a6f2,EMISSIVE,.35,.13));
    box(x+.365,.759,z+.103,.316,.023,.139,trim,.005);
    for(let j=0;j<5;j++)bottle(x+.237+.063*j,.782,z+.1,j+3);
    // The elbow swivels around a brass clamp at the back edge.
    box(x+.386,.723,z-.242,.085,.075,.08,oil,.005);
    spindle(x+.386,.793,z-.242,.454,.013,brass);
    round(x+.386,1.22,z-.258,z-.221,.032,.032,oil,brass);
    box(x+.175,1.21,z-.24,.42,.023,.024,brass);
    box(x-.026,1.207,z-.146,.023,.023,.211,brass);
    box(x-.026,1.172,z-.04,.318,.041,.069,oil,.009);
    box(x-.026,1.169,z-.04,.287,.005,.059,lamp);
  }

  function vanity(x:number,z:number,wide:number){
    const w=Math.min(.84,wide-.09), top=Math.min(lampY-.055,2.01);
    if(w<.32 || top<1.21)return;
    box(x,.847,z+.033,w,top-.847,.062,trim,.014);
    panel(x,(.891+top-.034)/2,w-.071,top-.925,z+.067,glass);
    for(const s of [-1,1])box(x+s*(w/2-.025),.924,z+.071,.021,top-.987,.018,warm);
    box(x,.768,z+.14,Math.min(1.15,wide-.03),.079,.289,walnut,.009);
    for(let j=0;j<Math.min(3,Math.floor((w-.13)/.108));j++)bottle(x-w*.5+.083+.086*j,.847,z+.181,j+1,true);
    box(x,.083,z+.079,.45,.687,.154,trim,.008);
    box(x,.015,z+.071,.388,.07,.138,caseBlack);
  }
  function styling(s:Station){
    const x=s.x, z=-s.depth;
    vanity(x,Z,1.24);
    chair(x,z,-1,true,fabric);
    const tx=x+.473;
    for(const u of [-.112,.112]){
      box(tx+u,.032,z,.016,.715,.264,oil,.004);
      box(tx+u,.002,z,.035,.038,.181,caseBlack,.004);
    }
    for(let i=0;i<3;i++)box(tx,.16+.263*i,z,.26,.043,.3,caseBlack,.004);
    for(let i=0;i<3;i++)box(tx,.465+.032*i,z,.204,.031,.213,i===2?oat:lacquer,.007);
    bottle(tx-.052,.729,z,2,true);bottle(tx+.051,.729,z,0,true);
  }
  function portrait(x:number,depth:number){
    const z=-depth;
    spindle(x,.006,z,.046,.208,caseBlack,.16);
    spindle(x,.05,z,.43,.022,steel);
    spindle(x,.477,z,.067,.192,walnut,.183,12);
    for (const side of [-1,1]) {
      const u=x+side*.539,v=z+.43, y=side===1?1.48:1.24;
      spindle(u,.003,v,.034,.178,oil,.061);
      spindle(u,.033,v,y-.048,.016,caseBlack);
      box(u,.81,v,.057,.089,.053,oil,.009);
      box(u,y-.282,v,.356,.554,.137,caseBlack,.022);
      // Face the sitter. The street sees the housing and the rear controls.
      b.quad(pt(u+.154,y-.257,v-.07),pt(u-.154,y-.257,v-.07),pt(u-.154,y+.257,v-.07),pt(u+.154,y+.257,v-.07),lamp);
      box(u,y-.068,v+.072,.134,.14,.04,oil,.007);
      panel(u,y+.016,.061,.03,v+.094,teal);
      round(u,y-.034,v+.091,v+.101,.016,.016,steel,steel);
      for(const k of [-1,1])box(u+.157*k,y-.23,v+.072,.012,.454,.009,aluminium);
    }
  }
  function coloursOnWall(){
    const w=Math.min(span-.17,2.26);
    if(w<.54)return;
    box(mid,.026,Z+.079,w,lampY-.032,.149,trim,.009);
    box(mid,.62,Z+.16,w-.09,lampY-.67,.016,alternate?blush:oat);
    const count=Math.min(18,Math.floor((w-.19)/.095));
    for(let k=0;k<4;k++){
      const y=.775+.214*k;
      box(mid,y-.035,Z+.187,w-.114,.035,.124,lacquer);
      box(mid,y-.021,Z+.253,w-.11,.016,.01,brass);
      const tint=colours[k%Math.max(1,colours.length)]??k*3;
      for(let j=0;j<count;j++)if((j+3*k+tint)%19!==0)bottle(mid+(j-(count-1)/2)*Math.min(.115,(w-.2)/count),y,Z+.202,(j>>1)+tint+2*k);
    }
    if(lampY>1.82)label(mid,lampY-.203,Z+.177,w-.24,.143,"NAIL",trim);
  }
  function photoWall(){
    const x=plan.stations[0]?.x ?? mid, w=Math.min(2.37,2*(x-l)-.18,2*(r-x)-.18);
    if(w<.36)return;
    box(x,.01,Z+.014,w,lampY-.12,.032,alternate?oat:look(0x8ea6ac,INDOOR,.71));
    box(x,lampY-.132,Z+.065,w+.075,.094,.118,lacquer,.021);
    for(const s of [-1,1])box(x+s*(w*.5+.026),.014,Z+.067,.036,lampY-.087,.053,caseBlack);
  }
  function waitingArea(){
    if(!plan.waiting)return;
    const {x,side,first,seats,desk}=plan.waiting;
    const length=seats*.574, z=-first-(seats-1)*.287;
    // A low run of separate upholstered seats on a common wooden base.
    box(x,.003,z,.42,.086,length-.12,oil,.006);
    box(x,.087,z,.546,.241,length-.041,trim,.011);
    box(x-side*.247,.286,z,.055,.516,length-.035,walnut,.014);
    for(let i=0;i<seats;i++){
      const at=-first-.574*i;
      box(x+side*.026,.327,at,.524,.117,.562,fabric,.038);
      box(x-side*.193,.424,at,.113,.402,.562,fabric,.042);
      box(x+side*.283,.356,at,.016,.008,.507,alternate?oat:caseBlack,.002);
    }
    // Periodicals and a tissue box on the end table.
    const t=.525-first;
    box(x,.002,t,.368,.383,.343,walnut,.01);
    box(x,.38,t,.476,.041,.43,trim,.007);
    for(let i=0;i<3;i++){
      const X=x+side*(.066+i*.013), Z=t+i*.011, Y=.421+i*.017;
      box(X,Y,Z,.208,.015,.286,lacquer);
      box(X,Y+.015,Z,.209,.002,.287,[teal,wine,brass][i]);
      if(i===2)box(X,Y+.017,Z-.088,.174,.002,.037,lacquer);
    }
    box(x-side*.126,.421,t,.144,.093,.222,oat,.009);
    box(x-side*.126,.514,t,.023,.003,.155,caseBlack);
    box(x-side*.124,.517,t,.013,.036,.111,lacquer,.003);
    if(desk===undefined)return;
    // A small reception podium beside the entrance. Keep the payment
    // terminal within reach of the aisle and hide the operator's screen.
    const d=-2.01;
    box(desk,.002,d,.784,.083,.432,oil,.007);
    box(desk,.085,d,.887,.793,.483,trim,.014);
    box(desk,.872,d,.962,.064,.572,oat,.011);
    box(desk,.784,d+.245,.882,.016,.015,brass);
    box(desk,.423,d+.251,.591,.196,.025,lacquer,.012);
    label(desk,.516,d+.265,.429,.114,"受付",trim);
    const u=desk-side*.112;
    box(u,.936,d-.026,.242,.022,.155,steel,.006);
    box(u,.957,d-.054,.048,.188,.05,steel,.006);
    box(u,1.065,d-.082,.422,.25,.045,caseBlack,.015);
    box(u,1.093,d-.106,.392,.187,.009,glass,.003);
    box(u,1.16,d-.059,.098,.019,.003,oil);
    const v=desk+side*.303;
    box(v,.936,d+.138,.159,.067,.178,oil,.009);
    box(v,1.002,d+.109,.126,.009,.091,glass);
    box(v,.964,d+.227,.092,.008,.003,caseBlack);
    for(let i=0;i<3;i++)box(v+(.043*i-.043),1.002,d+.19,.031,.007,.022,i===2?teal:steel,.002);
  }
  function samples(x:number,w:number,floating:boolean) {
    // Keep the hanging card above eye-level clutter. A narrow
    // display rests on a plinth inside the glass, never in the road.
    const z=-.432, y=Math.min(lampY-.083,floating?1.66:1.28), width=Math.min(.74,w-.058);
    if(width<.34)return;
    if(floating){
      for(const s of [-1,1])box(x+s*.31*width,y+.22,z,.009,height-y-.220,.009,brass);
    }else{
      box(x,.008,z-.055,width-.042,.049,.27,trim,.009);
      for(const s of [-1,1])box(x+s*.355*width,.053,z-.037,.022,y-.22,.022,brass);
    }
    box(x,y-.216,z,width,.445,.057,trim,.008);
    panel(x,y-.064,width-.032,.254,z+.032,alternate?oat:lacquer);
    label(x,y+.132,z+.032,width-.098,.095,title,warm);
    if(nails){
      const pitch=(width-.09)/9;
      for(let j=0;j<3;j++)for(let i=0;i<9;i++){
        const k=((i>>1)+5*j+(alternate?0:3))%polish.length;
        box(x+(i-4)*pitch,y-.166+.077*j,z+.04,pitch*.67,.051,.016,polish[k],.005);
      }
    }else{
      const lines=hair?["CUT","カット"]:["STUDIO","写真"];
      for(let j=0;j<2;j++)label(x,y-.01-.104*j,z+.036,width-.104,.061,lines[j],trim);
    }
  }

  b.inside(() => {
    if(!plan.stations.length && kind!=="nails" && D<1.45){
      studioCase(b,p,room,height,kind,alternate,bottle,windows);
      return;
    }
    sidePrints(b,p,room,height,kind,plan.lane,alternate);
    if(nails)coloursOnWall();
    else if(kind==="photo" && plan.stations.length)photoWall();
    else if(kind==="photo")studioCase(b,p,room,height,kind,alternate,bottle);
    else if(!plan.stations.length)vanity(mid,Z,Math.min(span-.1,1.32));
    for(const station of plan.stations) {
      if(nails)manicure(station);
      else if(hair)styling(station);
      else portrait(station.x,station.depth);
    }
    waitingArea();
    if(plan.display)samples(plan.display.x,plan.display.width,plan.display.floating);
  });
}
