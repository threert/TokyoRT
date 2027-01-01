// Narrow returns are display cases. A backed print needs about 5 cm,
// a pump bottle and its shelf need 20 cm. Neither needs a fictional door.
import { cut, photo } from "../photos.ts";
import { SIGN, INDOOR, EMISSIVE, layer } from "../layers.ts";
import { look, type Builder, type Look } from "./build.ts";
import { counter, caseBlack, aluminium, lacquer } from "./counter.ts";
import type { SalesArea } from "./merchandise.ts";
import { casePanels,type WindowPanes,type Service } from "./studio-plan.ts";
import { write, type Plane } from "./text.ts";

const sand=look(0xd2c6b9,INDOOR,.61),mount=look(0xf7f3ea,INDOOR,.57);
const grey=look(0x3f434b,INDOOR,.61),navy=look(0x233641,INDOOR,.57);
const oak=look(0x956b4e,layer.wood,.44),brass=look(0xb79865,layer.metal,.31,.57);
const lit=look(0xfff1d7,EMISSIVE,.3,.81);
const lens=look(0x112233,layer.metal,.12,.53);
const photos=["nightcity","torii","cherry","balloon","alps","fuji","maple","tulips","dog","skyline",
  "wave","kitten","palms","bamboo","kinkaku","desert","clouds","cat","plane","turtle","roses","freeway"];

function framed(b:Builder,p:Plane,x:number,y:number,z:number,w:number,h:number,id:string,rail:Look,power=.094){
  if(w<.155 || h<.155)return;
  const {pt,box,panel}=counter(b,p), image=photo(id);
  box(x-w/2,x+w/2,y-h/2,y+h/2,z,z+.034,rail,.005);
  const border=Math.min(.017,w*.044,h*.044);
  panel(x,y,w-2*border,h-2*border,z+.037,mount);
  const l=x-w*.413,r=x+w*.413,t=y+h*.413,a=y-h*.385;
  b.quad(pt(l,a,z+.04),pt(r,a,z+.04),pt(r,t,z+.04),pt(l,t,z+.04),
    look(0xffffff,SIGN,.56,power),image.layer,cut(image,(r-l)/(t-a)));
}

/** Prints on the wall opposite the work bays. Put the first one beyond
 * the sliding door and angle nothing by hand toward the observer. */
export function sidePrints(b:Builder,p:Plane,area:SalesArea,h:number,kind:Service,lane:[number,number],alternate:boolean){
  if(area.right-area.left<2.36 || area.depth<2.84 || h<2.14)return;
  const {pt}=counter(b,p),left=lane[0]-area.left < area.right-lane[1], s=left ? 1 : -1;
  const wall:Plane={o:pt(left?area.left+.009:area.right-.009,0,0),
    tx:-p.nx*s,tz:-p.nz*s,nx:p.tx*s,nz:p.tz*s};
  const ids=kind==="photo"?photos:kind==="nails"?["roses","tulips","cherry"]:["bamboo","maple","alps"];
  const n=Math.min(kind==="photo"?4:3,Math.floor((area.depth-1.69)/.84));
  for(let j=0;j<n;j++){
    const wide=kind==="photo" || j===1;
    framed(b,wall,(1.57+j*.88)*s,1.52,.002,wide?.715:.504,wide?.501:.716,
      ids[(j+(alternate?1:0))%ids.length],kind==="photo"?caseBlack:oak,.065);
  }
}

export function studioCase(b:Builder,p:Plane,area:SalesArea,h:number,kind:"hair"|"photo",alternate:boolean,
  bottle:(x:number,y:number,z:number,k:number,large:boolean)=>void,windows?:WindowPanes){
  const {pt,box,panel,round}=counter(b,p), hair=kind==="hair";
  const {left,right,depth}=area,w=right-left-.09,a=left+.045,c=right-.045,mid=(a+c)/2;
  if(w<.37 || depth<.62)return;
  const z=-depth+.031, top=Math.min(h-.113,2.17),ground=.664;
  const wall=hair?(alternate?navy:grey):(alternate?grey:navy);
  const surround=hair?oak:caseBlack;
  const letters=(text:string,x:number,y:number,Z:number,W:number,H:number,tint:Look)=>{
    write(b,{...p,o:pt(0,0,Z)},text,x,y,W,H,{font:3,look:tint,raise:.002});
  };
  // Shadow gap under the counter, individual cabinet fronts and cove lighting.
  box(a,c,.014,top,z,z+.034,wall);
  box(a+.036,c-.036,.012,.118,z+.031,z+.175,caseBlack);
  const doors=Math.max(1,Math.round(w/.68));
  for(let j=0;j<doors;j++){
    const l=a+j*w/doors, r=a+(j+1)*w/doors;
    box(l+.003,r-.003,.097,ground,z+.03,z+.208,surround,.004);
    box(l+.055,r-.055,ground-.068,ground-.051,z+.208,z+.221,hair?brass:aluminium);
  }
  box(a,c,ground,ground+.036,z+.03,z+.292,hair?sand:lacquer,.005);
  box(a,c,top-.081,top,z+.038,z+.274,surround,.006);
  box(a+.024,c-.024,top-.094,top-.074,z+.221,z+.263,lit);
  for(const side of [a,c-.032])box(side,side+.032,ground,top,z+.035,z+.251,surround);
  const {bays,title}=casePanels(area,windows), count=bays.length;
  let index=(alternate?9:0)+Math.round(w*7);
  const nextPrint=()=>photos[index++%photos.length];
  for(let j=0;j<count;j++){
    const {x,width:W}=bays[j], k=j+Number(alternate);
    if(j===title){
      const L=Math.min(1.01,W*.90);
      letters(hair?"HAIR":"PHOTO",x,1.64,z+.042,L,.157,lit);
      letters(hair?"CUT   カット":"STUDIO   写真",x,1.435,z+.043,L,.061,mount);
      box(x-L*.5,x+L*.5,1.519,1.53,z+.039,z+.048,hair?brass:aluminium);
      // Camera display. A low pedestal, prism, zoom barrel and shutter release.
      if(!hair && W>.4){
        box(x-.158,x+.158,.7,.807,z+.044,z+.271,aluminium,.006);
        const y=.89;
        box(x-.123,x+.125,.807,.956,z+.06,z+.153,caseBlack,.009);
        box(x-.08,x+.038,.95,.981,z+.069,z+.136,caseBlack,.005);
        box(x+.061,x+.099,.956,.966,z+.08,z+.117,aluminium);
        round(x-.022,y,z+.153,z+.225,.074,.065,grey,aluminium,12);
        round(x-.022,y,z+.225,z+.246,.06,.057,caseBlack,lens,12);
      }else if(hair && W>.37){
        for(let i=-1;i<=1;i++)bottle(x+i*.109,.70,z+.171,i+k+2,true);
      }
      continue;
    }
    if(!hair){
      const W0=Math.min(.77,W-.023);
      framed(b,p,x,1.605,z+.042,W0,.595,nextPrint(),oak,.157);
      const w0=Math.min(.37,(W0-.035)/2);
      for(const s of [-1,1]){
        framed(b,p,x+s*(w0*.5+.017),1.047,z+.043,w0,.347,nextPrint(),aluminium,.132);
      }
    }else if(j===0||j===count-1){
      framed(b,p,x,1.398,z+.047,Math.min(.82,W-.043),.922,alternate===(j===0)?"roses":"bamboo",brass,.143);
    }else{
      const n=Math.min(7,Math.floor((W-.091)/.12));
      for(let row=0;row<3;row++){
        const y=.727+row*.388;
        box(x-W*.5,x+W*.5,y-.028,y,z+.031,z+.251,oak,.005);
        box(x-W*.47,x+W*.47,y-.03,y-.026,z+.174,z+.223,lit);
        for(let t=0;t<n;t++)if((k+t*3+row*4)%17!==0)bottle(x+(t-(n-1)*.5)*.116,y,z+.16,k+row+(t>>1),true);
      }
    }
  }
}
