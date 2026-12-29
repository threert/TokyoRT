// A measured, recessed shop opening and its return. All distances are in
// the wall's local frame. The same parts kit serves surveyed and ordinary bays.
import { DISPLAY_GLASS } from "../../src/glazing.ts";
import type { WallSurvey } from "../../src/elevations.ts";
import type { Entrance, ShutterEnd } from "../../src/survey/elevations.ts";
import { EMISSIVE, INDOOR, SHEETS, layer } from "../layers.ts";
import { distinctCells, pictured } from "../kit/interior.ts";
import { look, type Builder, type Look } from "./build.ts";
import { Dice, type Building, type City } from "./data.ts";
import { within, type Facet } from "./mass.ts";
import { room, shopPlan, type Rooms, type Trade } from "./interior.ts";
import { doorDecals } from "./paper.ts";
import { floor } from "./street.ts";
import type { Plane } from "./text.ts";
import { frame } from "./shop-frame.ts";

const metal = look(0x797f83,layer.metal,0.37,0.62), aluminum = look(0xbfc0bc,layer.metal,0.41,0.46);
const black=look(0x272d33,layer.paint,0.59), glassFrame=look(0x47515c,layer.metal,0.32,0.55);
const porcelain=look(0xd2d3d0,layer.paint,0.63), shadow=look(0x656568,layer.paint,0.72);
const pale=look(0xe3e5e5,INDOOR,0.64),paper=look(0xe3dfd4,layer.paint,0.6);
const blue=look(0x173e68,layer.paint,0.54),light=look(0xfff4da,EMISSIVE,0.34,0.44);
const rubber=look(0x343538,layer.plaster,0.91), stone=look(0x777b7c,layer.granite,0.74);
type Frame=ReturnType<typeof frame>;

/** A lined awning. Opposing coplanar triangles can disappear when a
 * street mesh is simplified. Give the lining and the valance real depth. */
export function awningSkin(b: Builder,p: Plane,a: number,c: number,spec: Entrance["shade"]) {
  const {at}=frame(b,p),[height,depth,colour]=spec;
  const hem=height-0.169, upper=look(colour,layer.sheet,0.81);
  const [x,y,z]=at((a+c)/2,hem-0.155,0);
  b.canopies.push({x:x-b.ox,y,z:z-b.oz,turn:Math.atan2(-p.tz,p.tx),half:(c-a)/2,reach:depth});
  const lower={...upper,tint:upper.tint.map(x=>Math.round(x*0.78)) as typeof upper.tint};
  const n=Math.max(2,Math.ceil((c-a)/0.38)), segments=4;
  const pt=(i: number,j: number,under: boolean)=>{
    const v=j/segments;
    const sag=Math.sin(v*Math.PI)*(0.023+0.004*Math.sin(i*1.95));
    return at(a+(c-a)*i/n,hem+(height-hem)*v-sag-(under?0.018:0),depth+(0.188-depth)*v);
  };
  for(let i=0;i<n;i++){
    for(let j=0;j<segments;j++){
      const l=pt(i,j,false),r=pt(i+1,j,false),L=pt(i,j+1,false),R=pt(i+1,j+1,false);
      const m=pt(i,j,true),s=pt(i+1,j,true),M=pt(i,j+1,true),S=pt(i+1,j+1,true);
      b.quad(l,r,R,L,upper);
      b.quad(m,M,S,s,lower);
      if(i===0)b.quad(l,L,M,m,lower);
      if(i===n-1)b.quad(r,s,S,R,lower);
      if(j===0)b.quad(m,s,r,l,upper);
      if(j===segments-1)b.quad(M,L,R,S,lower);
    }
    const u=a+(c-a)*i/n,v=a+(c-a)*(i+1)/n;
    b.slab(p.o,p.tx,p.tz,u,v,hem-0.155,hem-0.018,depth-0.018,depth,upper,
      {bevel:0,skip:"t"+(i>0?"l":"")+(i<n-1?"r":"")});
  }
}

function shade(g: Frame,a: number,c: number,spec: Entrance["shade"],text?: string) {
  const {box,b,tube,letters}=g,[height,depth]=spec;
  const hem=height-0.169;
  const end=look(0x152f49,layer.sheet,0.72);
  box(a,c,height-0.055,height+0.073,0.079,0.269,aluminum,0.008);
  awningSkin(b,g.p,a,c,spec);
  tube([a,hem-0.013,depth-0.033],[c,hem-0.013,depth-0.033],0.048,glassFrame);
  tube([a,hem-0.158,depth],[c,hem-0.158,depth],0.013,end);
  if(text)letters(text,(a+c)/2,hem-0.081,depth+0.006,(c-a)*0.52,0.123,pale,2);
  const count=Math.max(1,Math.ceil((c-a)/1.66));
  for(let i=0;i<=count;i++) {
    const u=a+0.034+(c-a-0.068)*i/count;
    box(u-0.037,u+0.037,height-0.316,height,0.08,0.18,metal,0.004);
    tube([u,height-0.247,0.136],[u,hem-0.063,depth-0.065],0.025);
    tube([u,height-0.027,0.138],[u,hem-0.046,depth-0.065],0.022);
    if(i<count) {
      const x=u+(c-a)/count/2;
      box(x-0.139,x+0.139,hem-0.094,hem-0.038,0.235,0.372,black,0.009,"");
      box(x-0.118,x+0.118,hem-0.101,hem-0.093,0.25,0.35,light);
    }
  }
}

function cladding(g: Frame,l: number,r: number,low: number,high: number) {
  if (r-l<0.03 || high-low<0.05)return;
  g.box(l,r,low,high,-0.301,0.079,shadow);
  const start=Math.floor(low/0.204);
  for(let k=start;k*0.204<high;k++) {
    const v=Math.max(low,k*0.204+0.003), top=Math.min(high,(k+1)*0.204-0.003);
    if(top-v>0.008)g.box(l,r,v,top,0.078,0.093,porcelain,0.0025);
  }
}

function nameplate(g: Frame,a: number,c: number,y: number,label: string) {
  const {box,letters}=g;
  box(a,c,y,y+0.375,0.079,0.133,aluminum,0.008);
  box(a+0.021,c-0.021,y+0.021,y+0.35,0.133,0.141,pale,0.002);
  letters(label,(a+c)/2,y+0.19,0.146,(c-a)*0.73,0.241,blue,2);
  for(const x of [a+0.17,c-0.17])box(x-0.014,x+0.014,y+0.309,y+0.328,0.141,0.152,metal);
}

/** Front-facing paperbacks on four sloping wire shelves, in front of the
 * fixed pane. A shelf has an actual back, feet, pages and retaining rail. */
function magazineCart(g: Frame,city: City,l: number,r: number,d: Dice,issue: ReturnType<typeof distinctCells>) {
  const {at,box,tube,obstacle,p,b}=g;
  const w=Math.min(1.11,r-l);
  if (w<0.58)return false;
  const a=(l+r-w)/2,c=a+w,ground=(x: number,z: number)=>{
    const v=at(x,0,z);
    return floor(city,v[0],v[2])-p.o[1];
  };
  const bed=Math.max(...[a,c].flatMap(x=>[ground(x,0.13),ground(x,0.52)]))+0.073;
  for(const x of [a+0.042,c-0.042]) {
    for(const z of [0.13,0.52]){
      const groundY=ground(x,z);
      box(x-0.026,x+0.026,groundY,bed+0.017,z-0.035,z+0.035,black,0.009,"");
    }
    tube([x,bed+0.06,0.15],[x,bed+1.443,0.042],0.023,black);
    tube([x,bed+0.066,0.534],[x,bed+1.443,0.19],0.025);
  }
  box(a,c,bed,bed+0.11,0.08,0.59,glassFrame,0.009,"");
  box(a+0.02,c-0.02,bed+0.028,bed+0.083,0.587,0.596,metal);
  const n=Math.max(3,Math.round((w-0.07)/0.201)),pitch=(w-0.07)/n,cover=pictured(SHEETS.covers,0,0.49);
  for(let j=0;j<4;j++) {
    const v=bed+0.14+0.304*j,z=0.57-j*0.084;
    box(a,c,v-0.025,v,0.035,z,black,0.005,"");
    tube([a,v+0.06,z+0.009],[c,v+0.06,z+0.009],0.014,aluminum);
    for(let k=0;k<n;k++) {
      const left=a+0.041+k*pitch,right=left+pitch-0.012,h=d.range(0.235,0.292),front=z-d.range(0.012,0.042);
      const q=(x: number,t: number,o=0)=>at(x,v+h*t,front-t*0.06-o);
      const depth=d.range(0.028,0.087);
      b.quad(q(left,0),q(right,0),q(right,1),q(left,1),cover,cover.cavity,issue());
      b.quad(q(left,1),q(right,1),q(right,1,depth),q(left,1,depth),paper);
      b.quad(q(left,0,depth),q(left,0),q(left,1),q(left,1,depth),paper);
      b.quad(q(right,0),q(right,0,depth),q(right,1,depth),q(right,1),paper);
      if(k%2===0)tube([left-0.006,v,z],[left-0.006,v+0.099,z],0.009,metal);
    }
  }
  obstacle(a,c,0.067,0.62);
  return true;
}

function directory(g: Frame,u: number,v: number,w: number,d: Dice,issue: ReturnType<typeof distinctCells>) {
  const {box,letters,rect}=g;
  const l=u-w/2,r=u+w/2;
  box(l,r,v,v+1.32,0.092,0.154,metal,0.009);
  rect(l+0.014,r-0.014,v+0.02,v+1.301,0.157,pale);
  rect(l+0.022,r-0.022,v+1.117,v+1.296,0.161,blue);
  letters("店内のご案内",u,v+1.2,0.166,w-0.12,0.105,pale);
  const list=["文庫・新書","雑誌・コミック","文芸・実用書"];
  for(let i=0;i<3;i++){
    const top=v+1.071-i*0.346;
    rect(l+0.048,l+0.162,top-0.181,top,0.161,blue);
    letters(String(i+1),l+0.105,top-0.084,0.165,0.084,0.135,pale);
    letters(list[i],u+0.062,top-0.069,0.165,w-0.244,0.079);
    for(let k=0;k<5;k++)
      rect(l+0.193,l+0.193+(w-0.235)*d.range(0.56,1),top-0.149-k*0.025,top-0.14-k*0.025,0.164,metal);
    rect(l+0.042,r-0.042,top-0.305,top-0.298,0.165,blue);
  }
  const notice=pictured(SHEETS.covers);
  box(l+0.02,r-0.02,v-0.798,v-0.07,0.093,0.101,pale);
  rect(l+0.032,r-0.032,v-0.19,v-0.079,0.106,blue);
  letters("今月のおすすめ",u,v-0.132,0.11,w-0.114,0.07,pale);
  for(let k=0;k<2;k++) {
    const a=l+0.04+k*(w-0.064)/2;
    rect(a,a+(w-0.1)/2,v-0.766,v-0.205,0.105,notice,issue());
  }
}

function threshold(g: Frame,city: City,x: number,sill: number) {
  const {box,at,b,p}=g;
  box(x-1.012,x+1.012,sill-0.054,sill,-0.291,0.066,metal,0.004);
  for(const z of [-0.083,-0.052,0.01])
    box(x-0.967,x+0.967,sill,sill+0.003,z,z+0.008,black);
  const left=x-0.848,right=x+0.848,front=0.79;
  const edge=(u: number)=>{
    const q=at(u,0,front);
    return floor(city,q[0],q[2])-p.o[1]+0.018;
  };
  const low=edge(left),high=edge(right);
  const P=(u: number,z: number,v=0)=>{
    const y=low+(high-low)*(u-left)/(right-left);
    return at(u,sill+(y-sill)*z/front+v,z);
  };
  const band=(a: number,c: number,z: number,t: number,height: number,m: Look)=>
    b.quad(P(a,t,height),P(c,t,height),P(c,z,height),P(a,z,height),m);
  band(left,right,0.049,front,0.004,rubber);
  for(let i=0;i<34;i++){
    const a=left+0.028+i*0.048;
    band(a,a+0.031,0.072,front-0.021,0.007,look(0x444446,layer.plaster,0.88));
  }
  b.quad(P(left,front,-0.024),P(right,front,-0.024),P(right,front,0.004),P(left,front,0.004),black);
}

/** A real opening with two fixed panes. If the footprint cuts it off,
 * return to the narrow, standard bay before emitting any geometry. */
export function recessedEntry(b: Builder,city: City,q: Building,f: Facet,w: WallSurvey,p: Plane,
  spec: Entrance,top: number,rooms: Rooms,trade: Trade) {
  const [a,c]=spec.opening, x=w.door;
  if (x===undefined || a<0.54 || c>w.width-0.18 || x-a<1.4 || c-x<1.4)return false;
  const g=frame(b,p), {at,box,rect,tube}=g, start=b.placed.length;
  const paved=(u: number)=>{
    const q=at(u,0,0.32);
    return floor(city,q[0],q[2])-p.o[1];
  };
  const sill=Math.max(paved(x-0.89),paved(x),paved(x+0.89))+0.028;
  const height=Math.min(2.766,spec.shade[0]-sill-0.56),head=sill+height;
  if (height<2.28 || top-head<0.57)return false;
  const plan=shopPlan(f,a-0.04,c+0.04,(X,Z)=>within(q,X,Z),rooms);
  if (!plan || plan.depth<1.47 || plan.left>x-1 || plan.right<x+1) return false;
  const dice=new Dice(p.o[0],p.o[2],277), turn=Math.atan2(-p.tz,p.tx);
  const issue=distinctCells("covers",new Dice(p.o[0],p.o[2],126));
  const external=spec.display==="periodicals" && magazineCart(g,city,x+1.119,c-0.008,new Dice(p.o[0],p.o[2],125),issue);
  room(b,f,plan,p.o[1]+sill+0.01,Math.min(3.06,top-sill-0.03),trade,dice,rooms,0.81,
    {name:spec.name,passage:[x-1,x+1],externalDisplay:external});
  for(const [l,r] of [[a,plan.left],[plan.right,c]])if(r-l>0.01)
    box(l,r,sill,head,-0.37,-0.213,shadow);
  box(0,w.width,-0.71,sill-0.004,-0.33,0.077,stone,0.006);
  cladding(g,0,a,sill-0.014,top);
  cladding(g,c,w.width,sill-0.014,top);
  cladding(g,a,c,head,top);
  for(const u of [0.05,a-0.028,c+0.028,w.width-0.037])
    box(u-0.016,u+0.016,sill-0.03,top,0.09,0.114,aluminum,0.003);
  for(const u of [a,c])
    box(u-0.024,u+0.024,sill,head,-0.279,0.13,metal,0.004);
  box(a,c,head-0.006,head+0.041,-0.335,0.125,aluminum,0.005);
  const sy=height/2.7, put=(piece: string,u: number,y: number,z: number,options: Parameters<Builder["put"]>[5]) =>
    b.put(piece,...at(u,y,z),turn,options);
  put("door.auto",x,sill,-0.2,{sy,tint:0xb7b9b6});
  doorDecals(b,p,x,sill,-0.2,1,sy);
  for(const e of [-1,1]) put("glass.pane",x+e*0.475,sill+1.07*sy,-0.235,{sx:0.89,sy:2.02*sy,tint:DISPLAY_GLASS});
  put("glass.pane",x,sill+2.46*sy,-0.245,{sx:1.92,sy:0.36*sy,tint:DISPLAY_GLASS});
  for(const [l,r] of [[a,x-1],[x+1,c]]) {
    const u=(l+r)/2;
    put("shop.pane",u,sill,-0.2,{sx:(r-l)/1.6,sy,tint:0xb0b6b5});
    put("glass.pane",u,sill+1.47*sy,-0.245,{sx:r-l-0.063,sy:2.38*sy,tint:DISPLAY_GLASS});
    box(l,r,sill-0.024,sill+0.028,-0.286,0.104,metal,0.004);
    // A floor track, a stainless return and a clip for each paper notice.
    box(l,r,sill+2.132*sy,sill+2.168*sy,-0.245,-0.191,aluminum,0.003);
  }
  threshold(g,city,x,sill);
  if (spec.display==="periodicals") {
    const covers=pictured(SHEETS.covers,0.015,0.56);
    const d=new Dice(f.x,f.z,171);
    const n=Math.max(1,Math.round((x-1-a)/0.54));
    for(let i=0;i<n;i++){
      const u=a+(i+0.5)*(x-1-a)/n, width=(x-1-a)/n-0.075;
      rect(u-width/2,u+width/2,sill+1.27,sill+1.27+Math.min(0.688,width*1.47),-0.263,covers,issue());
      for(const e of [-1,1])tube([u+e*width*0.35,sill+1.27+Math.min(0.688,width*1.47),-0.261],
        [u+e*width*0.35,sill+2.129*sy,-0.261],0.005);
    }
    rect(a+0.052,x-1.049,sill+0.286,sill+1.041,-0.269,look(0xa3a299,layer.paint,0.61));
    const u=(c+x+1)/2, high=sill+2.12*sy;
    const half=Math.min(0.312,(c-x-1)*0.42);
    rect(u-half,u+half,high-0.034-half*2.705,high-0.034,-0.261,covers,issue());
    directory(g,a/2,sill+0.92,Math.min(0.88,a-0.19),d,issue);
    // The rail above the sliding doors, with its own narrow information strip.
    for(const e of [-1,1]){
      // The central infrared sensor projects 70 mm from the sliding door.
      const u=x+e*0.434;
      box(u-0.335,u+0.335,sill+2.149*sy,sill+2.25*sy,-0.178,-0.148,blue,0.003);
      g.letters(e<0?"いらっしゃいませ":"自動ドアにご注意",u,sill+2.199*sy,-0.144,0.615,0.059*sy,pale);
    }
  }
  nameplate(g,a,c,head+0.014,spec.name);
  shade(g,a-0.224,c+0.138,spec.shade,spec.roman);
  b.trace?.tag(b.placed,start,{tenant:{trade,name:spec.name,sign:"survey",front:"glazed"}});
  return true;
}

export function shutterReturn(b: Builder,city: City,p: Plane,width: number,s: ShutterEnd,top: number) {
  const g=frame(b,p),{box,at}=g, start=width-s.width, a=start+0.26,c=width-0.722;
  const ground=(u: number)=>{const x=at(u,0,0.1);return floor(city,x[0],x[2])-p.o[1];};
  const sill=Math.min(ground(a),ground(c))-0.076, head=Math.min(s.shade[0]-0.654,top-0.57);
  box(start,width,-0.68,sill,-0.29,0.081,stone);
  cladding(g,start,a,sill,top);
  cladding(g,c,width,sill,top);
  cladding(g,a,c,head,top);
  box(a,c,sill,head,-0.25,-0.157,black);
  // Coated, folded slats catch a thin highlight and cast a shadow into the seam.
  const n=Math.ceil((head-sill)/0.081), pitch=(head-sill)/n;
  const front=look(0xc1c4c3,layer.paint,0.48),lip=look(0x858987,layer.paint,0.38);
  for(let i=0;i<n;i++){
    const y=sill+i*pitch,t=y+pitch;
    b.quad(at(a,y,-0.097),at(c,y,-0.097),at(c,t-0.009,-0.083),at(a,t-0.009,-0.083),front);
    b.quad(at(a,t-0.009,-0.083),at(c,t-0.009,-0.083),at(c,t,-0.097),at(a,t,-0.097),lip);
  }
  for(const x of [a,c])box(x-0.057,x+0.057,sill,head,-0.171,0.11,aluminum,0.005);
  box(a,c,head-0.1,head+0.044,-0.159,0.128,metal);
  box(a,c,sill,sill+0.128,-0.105,-0.047,shadow);
  for(const x of [a+0.48,c-0.48])box(x-0.102,x+0.102,sill+0.149,sill+0.185,-0.089,-0.042,metal,0.005);
  // A framed notice on the pier. Do not pin anything to a moving slat.
  const mid=(width+c)/2+0.037;
  if(width-c>=0.68 && head-sill>=2.33){
    box(mid-0.27,mid+0.27,sill+1.08,sill+2.04,0.09,0.144,metal,0.005);
    g.rect(mid-0.257,mid+0.257,sill+1.093,sill+2.026,0.146,pale);
    const sheet=pictured(SHEETS.covers,0.03,0.58);
    const issue=distinctCells("covers",new Dice(p.o[0],p.o[2],302));
    g.rect(mid-0.229,mid+0.229,sill+1.291,sill+1.959,0.15,sheet,issue());
    g.letters("新刊 入荷しました",mid,sill+1.18,0.15,0.465,0.06);
    for(const u of [mid-0.239,mid+0.239])for(const y of [sill+1.115,sill+2.004])
      box(u-0.008,u+0.008,y-0.008,y+0.008,0.146,0.153,metal);
  }
  nameplate(g,a,c,head+0.052,s.name);
  shade(g,start+0.073,width-0.142,s.shade);
}
