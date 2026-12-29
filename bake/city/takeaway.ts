// A drinks counter. The opening gets a till and queue, the other
// windows a collection counter. It has no seating or liquor shelves.
import { cut,photo } from "../photos.ts";
import { EMISSIVE, INDOOR, SIGN, layer } from "../layers.ts";
import { look,type Builder,type Look } from "./build.ts";
import { windowBays,type SalesArea, type ShopWindow } from "./merchandise.ts";
import { frame } from "./shop-frame.ts";
import type { Plane } from "./text.ts";

const top=look(0x242927,INDOOR,0.47), pale=look(0xf3eedb,INDOOR,0.58);
const trim=look(0xc7c7bb,layer.metal,0.26,0.71), brass=look(0xd88e3b,layer.metal,0.37,0.58);
const wood=look(0x97633f,layer.wood,0.55), oak=look(0x71482f,layer.wood,0.64);
const green=look(0x174539,INDOOR,0.52), cream=look(0xe2d5be,INDOOR,0.76);
const white=look(0xfff4dc,EMISSIVE,0.39,0.58), lamp=look(0xffdeb0,EMISSIVE,0.38,1.34);
export const coffeeFinish={floor:look(0x80786b,layer.granite,0.61),side:look(0x654c39,layer.wood,0.61),back:green,top};

/** The menu is read before entering. Give a customer on the pavement
 * the nearest complete pane without narrowing the path to the till. */
export function menuStand(plan:SalesArea,passage?:ShopWindow["passage"]){
  if(!passage || plan.depth<1.45)return;
  const [l,r]=passage, pitch=r-l;
  for(const [a,c] of windowBays(plan,passage,0.115)){
    const side=c<l?-1:1;
    const x=side<0? Math.max(a+0.36,l-0.52*pitch) : Math.min(c-0.36,r+0.52*pitch);
    if(x>a+0.35 && x<c-0.35)return {x,side};
  }
}

function menuOnEasel(g:ReturnType<typeof frame>,u:number,side:number){
  const {at,box,rect,letters}=g, z=-0.475;
  const black=look(0x182b25,layer.paint,0.42),wash=look(0xf6eddc,INDOOR,0.56);
  box(u-0.298,u+0.298,0.011,0.048,z-0.303,z+0.115,black,0.009,"");
  for(const v of [-0.218,0.218])box(u+v-0.017,u+v+0.017,0.048,0.783,z-0.158,z-0.081,black);
  box(u-0.333,u+0.333,0.334,1.443,z-0.083,z,black,0.009,"");
  rect(u-0.309,u+0.309,0.358,1.419,z+0.006,wash);
  const ad=photo("cake");
  g.b.quad(at(u-0.277,0.695,z+0.012),at(u+0.277,0.695,z+0.012),at(u+0.277,1.322,z+0.012),
    at(u-0.277,1.322,z+0.012),look(0xffffff,SIGN,0.58,0.21),ad.layer,cut(ad,0.554/0.627));
  letters("COFFEE   &   SWEETS",u,1.37,z+0.014,0.53,0.046,green);
  letters("季節のケーキ",u,0.593,z+0.013,0.508,0.085,green,2);
  rect(u-0.272,u+0.272,0.424,0.513,z+0.011,black);
  letters("TAKE OUT",u,0.469,z+0.018,0.368,0.054,wash);
  letters(side<0?"→":"←",u-side*0.219,0.469,z+0.018,0.056,0.059,wash,2);
}

export function counterArea(plan: SalesArea, passage?: ShopWindow["passage"]) {
  const reach=plan.depth-0.94;
  if(reach<(passage?1.29:0.41)||plan.right-plan.left<2.54)return;
  const depth=Math.min(2.18,reach),left=plan.left+0.26,right=plan.right-0.26;
  return {depth,left,right};
}

export function takeaway(b:Builder,p:Plane,plan:SalesArea,h:number,passage?:ShopWindow["passage"]){
  const g=frame(b,p),{at,box,rect,letters}=g;
  const light=look(0x8aabb3,EMISSIVE,0.31,0.38);
  const wall=-plan.depth+0.124, centre=(plan.left+plan.right)/2;
  const atHeight=Math.min(h-0.87,2.39), span=plan.right-plan.left;
  const area=counterArea(plan,passage);
  const can=(u:number,y:number,z:number,r:number,H:number,m:Look)=>{
    const k=b.pos.length/3;
    b.bar([at(u,y,z),at(u,y+H,z)],r,m,10);
    // Viewed from above: close the cylinder just beneath its rim.
    if(b.pos.length/3===k+20){
      const first=b.pos.length/3;
      for(let j=0;j<10;j++){
        const [x,v,a]=at(u+r*Math.cos(j*Math.PI/5),y+H,z-r*Math.sin(j*Math.PI/5));
        b.vertex(x,v,a,0,1,0,m);
      }
      for(let j=1;j<9;j++)b.tri(first,first+j,first+j+1);
    }
  };
  const cup=(u:number,z:number,n:number)=>{
    const y=0.988,H=0.122+0.009*(n-1);
    can(u,y,z,0.041,H,pale);
    can(u,y+0.033,z,0.042,0.054,n>1?cream:green);
    for(let i=0;i<n;i++)can(u,y+H-i*0.009,z,0.045,0.006,cream);
    if(n===1)can(u,y+H+0.006,z,0.042,0.009,top);
  };
  const menu=(x:number,n:number,w:number)=>{
    const y=atHeight,z=wall+0.007;
    box(x-w/2,x+w/2,y-0.46,y+0.46,z-0.081,z,top,0.008);
    rect(x-w/2+0.025,x+w/2-0.025,y-0.427,y+0.427,z+0.007,green);
    if(n!==1){
      const item=photo(n===0?"iced":"latte");
      const w0=w-0.068;
      b.quad(at(x-w0/2,y-0.241,z+0.011),at(x+w0/2,y-0.241,z+0.011),
        at(x+w0/2,y+0.418,z+0.011),at(x-w0/2,y+0.418,z+0.011),
        look(0xffffff,SIGN,0.4,0.47),item.layer,cut(item,w0/0.659));
      letters(n===0?"COLD BREW":"CAFE LATTE",x,y-0.334,z+0.013,w*0.84,0.091,white);
    }else{
      letters("COFFEE",x,y+0.309,z+0.017,w*0.79,0.133,white);
      for(const [i,t] of ["Drip","Espresso","Latte","Mocha","Tea"].entries()){
        const v=y+0.115-i*0.113;
        letters(t,x-w*0.235,v,z+0.016,w*0.36,0.067,white);
        letters(["390","425","495","540","470"][i],x+w*0.28,v,z+0.016,w*0.21,0.061,white);
        rect(x-w*0.41,x+w*0.41,v-0.056,v-0.049,z+0.01,brass);
      }
    }
  };
  b.inside(()=>{
    const stand=menuStand(plan,passage);
    if(stand && h>=1.82)menuOnEasel(g,stand.x,stand.side);
    if(h>2.66 && span>0.82){
      const count=span>2.95?3:1, w=Math.min(1.29,(span-0.25)/count);
      for(let i=0;i<count;i++)menu(centre+(i-(count-1)/2)*w,count===3?i:2,w-0.035);
    }
    if(!area)return;
    const {depth,left:a,right:c}=area,z=-depth,w=c-a;
    box(a+0.061,c-0.061,0.015,0.094,z-0.62,z-0.105,top);
    box(a,c,0.094,0.934,z-0.65,z-0.065,wood);
    for(let u=a+0.048;u<c-0.02;u+=0.089)box(u,u+0.022,0.094,0.93,z-0.065,z-0.049,oak);
    box(a-0.02,c+0.02,0.934,0.988,z-0.691,z+0.007,cream,0.008);
    rect(a+0.043,c-0.043,0.881,0.902,z-0.038,lamp);
    const cash=a+Math.min(1.54,w*0.25),machine=c-Math.min(1.23,w*0.26);
    // Customer screen, contactless reader and a cup waiting for pickup.
    if(passage){
      box(cash-0.117,cash+0.117,0.988,1.028,z-0.412,z-0.155,top);
      box(cash-0.027,cash+0.027,1.025,1.21,z-0.314,z-0.256,trim);
      box(cash-0.218,cash+0.218,1.116,1.39,z-0.278,z-0.213,top,0.008);
      rect(cash-0.192,cash+0.192,1.143,1.369,z-0.209,light);
      rect(cash-0.166,cash-0.071,1.155,1.357,z-0.204,green);
      box(cash+0.303,cash+0.462,0.99,1.113,z-0.28,z-0.048,top,0.015);
      rect(cash+0.335,cash+0.439,1.04,1.082,z-0.043,light);
    }
    if(w>3.75){
      box(machine-0.391,machine+0.391,0.988,1.082,z-0.58,z-0.123,top);
      box(machine-0.375,machine+0.375,1.082,1.49,z-0.60,z-0.174,trim,0.012);
      rect(machine-0.34,machine+0.34,1.194,1.428,z-0.165,green);
      box(machine-0.402,machine+0.402,1.483,1.519,z-0.61,z-0.122,top);
      for(const j of [-1,1]){
        const u=machine+j*0.179;
        can(u,1.519,z-0.46,0.095,0.132,oak);
        can(u,1.651,z-0.46,0.103,0.028,top);
        cup(machine+j*0.546,z-0.24,6);
      }
    }
    cup(centre,z-0.18,1);
    if(w>4)cup(centre+0.162,z-0.26,1);
    // A hanging order point follows the service counter.
    if(h<2.62)return;
    const Y=Math.min(2.55,h-0.19);
    for(const j of [-0.56,0.56])b.bar([at(cash+j,Y,z-0.12),at(cash+j,h,z-0.12)],0.009,trim,4);
    box(cash-0.69,cash+0.69,Y-0.269,Y,z-0.19,z-0.094,top);
    letters(passage?"ORDER":"PICK UP",cash,Y-0.131,z-0.084,1.081,0.128,white);
    if(w>3.75)for(let j=0;j<3;j++){
      const u=c-w*(0.115+j*0.135);
      can(u,2.42,z-0.12,0.009,h-2.42,top);
      can(u,2.238,z-0.12,0.088,0.182,brass);
      can(u,2.22,z-0.12,0.084,0.017,lamp);
    }
  });
}
