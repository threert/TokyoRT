// The exhibition extends from the window cases into the hall. A show
// has one visual identity at three distances: fascia, posters and stock.
import type { Exhibition } from "../../src/survey/elevations.ts";
import { EMISSIVE, INDOOR, SIGN, layer } from "../layers.ts";
import { cut, photo } from "../photos.ts";
import { look, type Builder } from "./build.ts";
import { windowBays, type SalesArea, type ShopWindow } from "./merchandise.ts";
import { frame } from "./shop-frame.ts";
import type { Plane } from "./text.ts";

type Frame = ReturnType<typeof frame>;
const paper = look(0xf3ead7,INDOOR,0.71), dark = look(0x181f23,INDOOR,0.73);
const rail = look(0x292e32,layer.metal,0.46,0.56), leaf = look(0xb49866,layer.metal,0.44,0.38);
const lamp = look(0xffefd4,EMISSIVE,0.38,1.15);
export const museumFinish = (s: Exhibition) => ({
  floor: look(0x827d70,layer.granite,0.55), top: dark, side: look(s.ink,INDOOR,0.86),
  back: look(0x373536,INDOOR,0.79)
});

/** A print keeps its aspect even when the frame needs cropping. Origin
 * at the centre. Use the same plates as the banners in the public realm. */
function print(g: Frame,id: string,u:number,v:number,w:number,h:number,z:number,power:number) {
  const subject=photo(id);
  if(!subject || w<0.025 || h<0.025)return;
  const { b,at }=g,l=u-w/2,r=u+w/2;
  b.quad(at(l,v-h/2,z),at(r,v-h/2,z),at(r,v+h/2,z),at(l,v+h/2,z),
    look(0xffffff,SIGN,0.51,power),subject.layer,cut(subject,w/h));
}

// Actual clear interval, shared by lettering, exhibition cases and mats.
export function showCases(plan: SalesArea,passage: ShopWindow["passage"]) {
  if(plan.depth<1.2)return [];
  const guide=guideBay(plan,passage);
  return windowBays(plan,passage,0.16).flatMap(([l,r])=>{
    if(guide && l<guide[1] && r>guide[0]){
      if(passage && r<=passage[0]) r=guide[0]-0.06;
      else l=guide[1]+0.06;
    }
    if(r-l<0.81)return [];
    const w=Math.min(2.84,r-l-0.055),u=(l+r)/2;
    return [{l:u-w/2,r:u+w/2}];
  });
}

function books(g:Frame, s:Exhibition, left:number,right:number,phase:number) {
  const {box,rect,letters} = g;
  const base=look(s.ink,INDOOR,0.48), edge=look(s.accent,INDOOR,0.42);
  const width=right-left, depth=-0.48;
  // The recess at the foot and continuous brass rail are visible at
  // shin height. Every card sits on the return, behind its retaining lip.
  box(left+0.064,right-0.064,0.012,0.13,depth-0.46,depth-0.073,dark);
  box(left,right,0.13,0.71,depth-0.54,depth,base,0.006);
  box(left-0.01,right+0.01,0.71,0.756,depth-0.549,depth+0.012,paper,0.005);
  box(left,right,0.665,0.673,depth,depth+0.008,leaf);
  rect(left+0.059,left+0.124,0.22,0.61,depth+0.006,edge);
  letters("MUSEUM SHOP",(left+right)/2+0.04,0.445,depth+0.012,width-0.255,0.105,paper);
  for(let row=0;row<2;row++){
    const y=0.757+row*0.188,z=depth-0.12-row*0.217,n=Math.floor((width-0.07)/(row?0.23:0.179));
    box(left+0.038,right-0.038,0.756,y+0.043,z-0.116,z+0.078,base);
    box(left+0.029,right-0.029,y+0.037,y+0.062,z+0.05,z+0.082,leaf);
    for(let j=0;j<n;j++){
      const id=s.prints[(j+phase+row*2)%s.prints.length],cover=photo(id);
      if(!cover)continue;
      const u=left+0.04+(j+0.5)*(width-0.08)/n;
      const w=(width-0.08)/n*0.84,H=Math.min(row?0.3:0.192,w/cover.aspect+0.047);
      box(u-w/2,u+w/2,y+0.043,y+0.043+H,z-0.038,z+0.036,paper,0.002);
      print(g,id,u,y+0.049+H/2,w-0.017,H-0.033,z+0.039,0.20);
      rect(u-w/2+0.013,u+w*.19,y+0.052,y+0.058,z+0.042,base);
      if(j%3===0)rect(u-0.049,u+0.049,y+0.038,y+0.063,z+0.085,paper);
    }
  }
}

function panel(g:Frame,s:Exhibition,a:number,c:number,top:number,z:number,order:number,hero:boolean) {
  const {box,rect,letters}=g;
  const w=c-a,u=(a+c)/2,H=Math.min(2.74,top-0.37),middle=0.43+H/2;
  if(w<0.55||H<1.52)return;
  const base=look(s.ink,INDOOR,0.68),accent=look(s.accent,INDOOR,0.61);
  box(a,c,0.33,H+0.33,z-0.048,z,hero?base:paper,0.004);
  if(hero){
    const high=0.33+H;
    const l=a+0.05*w,r=c-0.05*w,t=high-0.59,low=Math.max(0.63,t-(r-l)*0.74);
    print(g,s.prints[0],u,(low+t)/2,r-l,t-low,z+0.006,0.33);
    rect(l,l+0.013,high-0.48,high-0.095,z+0.008,accent);
    letters(s.title,a+w*0.33,high-0.284,z+0.012,w*0.48,0.316,paper,2);
    letters(s.subtitle,a+w*0.77,high-0.307,z+0.012,w*0.32,0.125,paper,3);
    rect(r-0.15,r,low+0.052,low+0.202,z+0.009,accent);
    letters(s.hall+"   /   1F",u,low-0.126,z+0.011,w-0.15,0.087,paper);
  } else {
    const h=Math.min(H-0.31,w*1.40);
    print(g,s.prints[order%3],u,middle+0.032,w-0.10,h,z+0.007,0.27);
    rect(a+0.045,a+0.138,0.38,0.425,z+0.006,accent);
    rect(a+0.157,a+w*0.60,0.39,0.396,z+0.006,dark);
  }
}

/** Give the smallest return to the directory. Keep the frame clear of
 * the first mullion and the entire case clear of the directory base. */
export function guideBay(plan:SalesArea, passage:ShopWindow["passage"]) {
  if(!passage || plan.depth<1.2)return;
  const [l,r]=passage, pitch=r-l;
  const panels = [[plan.left+0.07,l-0.168],[r+0.168,plan.right-0.059]];
  const sides = panels.sort(([a,c],[d,e])=>(c-a)-(e-d))
    .map(([x,y]):[number,number]=> y<=l ? [Math.max(x,l-pitch+0.07),y] : [x,Math.min(y,r+pitch-0.07)])
    .filter(([a,c])=>c-a>=0.56);
  return sides[0];
}

/** A narrow column at the side of a door. */
function directory(g:Frame,s:Exhibition,a:number,c:number,z:number) {
  const {box,rect,letters}=g,w=Math.min(0.74,c-a-0.04),u=(a+c)/2;
  if(w<0.46)return;
  const lit=look(0xedf1ed,EMISSIVE,0.45,0.48),red=look(s.accent,INDOOR,0.55);
  const l=u-w/2,r=u+w/2;
  box(l+0.047,r-0.047,0.016,0.224,z-0.137,z-0.035,dark);
  box(l,r,0.224,2.168,z-0.16,z,rail,0.009);
  rect(l+0.018,r-0.018,0.25,2.144,z+0.006,dark);
  letters("フロア案内",u,2.016,z+0.011,w-0.079,0.086,lit,2);
  letters("FLOOR GUIDE",u,1.912,z+0.011,w-0.08,0.043,lit);
  for(const [j,[floor,name]] of [["6F","BOOKS"],["4F","LOUNGE"],["3F","CAFE"],["2F","COFFEE"],["1F",s.hall]].entries()) {
    const Y=1.739-0.25*j;
    if(j===4)rect(l+0.025,r-0.025,Y-0.112,Y+0.116,z+0.01,red);
    rect(l+0.052,r-0.052,Y+0.114,Y+0.119,z+0.012,lit);
    letters(floor,l+w*0.216,Y,z+0.017,w*0.25,0.105,lit);
    letters(name,l+w*0.634,Y,z+0.018,w*0.51,0.07,lit);
  }
  rect(l+0.064,r-0.064,0.412,0.433,z+0.012,red);
}

export function exhibitionHall(b:Builder,p:Plane,plan:SalesArea,h:number,s:Exhibition,passage?:[number,number]) {
  const g=frame(b,p),{box,letters}=g;
  const z=-plan.depth+0.089,a=plan.left+0.055,c=plan.right-0.055;
  const pieces=windowBays(plan,passage,0.021);
  if(c-a<0.5||h<2.42)return;
  b.inside(()=>{
    for(const [i,[l,r]] of pieces.entries()){
      const n=Math.max(1,Math.floor((r-l)/2.35)),pitch=(r-l)/n;
      for(let j=0;j<n;j++)panel(g,s,l+j*pitch+0.032,l+(j+1)*pitch-0.032,h,z,i+j+1,j===0&&pitch>1.63);
    }
    const guide=guideBay(plan,passage);
    if(passage) {
      const [l,r]=passage,X=(l+r)/2;
      // Matte dark reveal opposite the bright door. The circulation
      // continues sideways along the wall beyond the entrance mat.
      box(l+0.038,r-0.038,0.082,2.389,z-0.067,z-0.007,look(s.ink,INDOOR,0.75));
      box(l,r,2.39,2.689,z-0.079,z+0.085,rail);
      letters(s.hall+"    1F",X,2.54,z+0.093,r-l-0.166,0.126,lamp);
      // The rear return tells a visitor which way to turn. Keep a
      // clear landing in front of the panel, with no freestanding leg.
      if(r-l>1.18 && plan.depth>=1.7) {
        const width=Math.min(0.85,r-l-0.28),x=X+0.09;
        const inside=look(0xf3ddba,EMISSIVE,0.45,0.33);
        box(x-width/2,x+width/2,1.17,1.922,z-0.006,z+0.032,rail);
        box(x-width/2+0.026,x+width/2-0.026,1.206,1.882,z+0.032,z+0.039,dark);
        letters(s.title,x,1.69,z+0.05,width-0.13,0.13,inside,2);
        letters("EXHIBITION",x-0.062,1.435,z+0.05,width-0.25,0.075,inside);
        const right=plan.right-r>=l-plan.left;
        letters(right?"→":"←",x+width*0.346,1.435,z+0.05,0.116,0.106,inside,2);
        box(l+0.07,r-0.07,0.093,0.108,z-0.002,z+0.033,inside);
      }
      for(const q of [l+0.05,r-0.05])box(q-0.016,q+0.016,0.075,2.394,z-0.02,z+0.037,leaf);
      if(guide)directory(g,s,...guide,-0.385);
    }
    for(const [i,{l,r}] of showCases(plan,passage).entries()){
      books(g,s,l,r,i);
    }
    // A continuous track with articulated downlights, behind the lintel.
    const track=Math.max(z+0.21,-1.07);
    box(a,c,h-0.154,h-0.107,track-0.034,track+0.034,rail);
    for(let u=a+0.36;u<c-0.14;u+=0.88){
      box(u-0.021,u+0.021,h-0.246,h-0.15,track-0.022,track+0.022,rail);
      box(u-0.063,u+0.063,h-0.38,h-0.236,track-0.064,track+0.064,rail);
      box(u-0.051,u+0.051,h-0.394,h-0.38,track-0.051,track+0.051,lamp);
    }
  });
}
