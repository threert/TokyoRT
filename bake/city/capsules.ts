import { EMISSIVE, INDOOR, layer } from "../layers.ts";
import { toys } from "../display-cards.ts";
import { look, type Builder } from "./build.ts";
import { aluminium, card, caseBlack, counter, lacquer } from "./counter.ts";
import { Dice } from "./data.ts";
import { windowBays,type SalesArea,type ShopWindow } from "./merchandise.ts";
import { write,type Plane } from "./text.ts";

const candy=[0x159ccc,0x36c4c1,0xe882ad,0x7a52a1,0xeca431,0x50a051,0xcd4230];
const lip=look(0x9ed9eb,layer.paint,.16),dark=look(0x0b1118,INDOOR,.76);
const light=look(0xeaffff,EMISSIVE,.21,.41);
type Bank={x:number; face:number; pitch:number; count:number; levels:number; near:boolean; side:number};

/** Open a common aisle from the doorway to the rear of the shop. The
 * near machines have a deeper handle and their lowest controls project
 * 72 mm. The two rows are separated even in a shallow fitted shop. */
export function capsuleRows(area:SalesArea,h:number,passage?:[number,number],recess?:SalesArea){
  const {left,right,depth}=area;
  const rows:Bank[]=[];
  const add=(a:number,c:number,face:number,levels:number,near:boolean,side=0)=>{
    const count=Math.min(32,Math.floor((c-a)/.354));
    if(count<1)return;
    const pitch=Math.min((c-a)/count,.402);
    rows.push({x:(a+c-pitch*count)*.5,face,pitch,count,levels,near,side});
  };
  const levels=Math.floor((h-.23)/.682);
  if(levels<1 || depth<.82)return rows;
  if(depth>1.13){
    const endcap=recess ? .644 : 0;
    for(const [a,c] of windowBays(area,passage,.21))
      add(Math.max(a,left+.09+endcap),Math.min(c,right-.09-endcap),-.42,Math.min(levels,2),true);
  }
  const back=Math.min(levels,3);
  if(recess){
    const {left:L,right:R,depth:D}=recess;
    add(left+.09,L-.05,-depth+.46,back,false);
    add(R+.05,right-.09,-depth+.46,back,false);
    add(L+.10,R-.10,-D+.46,back,false);
    add(depth+.05,D-.55,L+.43,back,false,1);
    add(-D+.55,-depth-.05,-R+.43,back,false,-1);
  } else if(depth>=2.18 || depth<=1.13)add(left+.09,right-.09,-depth+.46,back,false);
  return rows;
}

export function capsuleShop(b:Builder,p:Plane,area:SalesArea,h:number,window:ShopWindow){
  const work=counter(b,p);
  const d=new Dice(p.o[0],p.o[2],area.left,192);
  b.inside(()=>{
    if(window.recess) services(b,p,area,window.recess,h);
    for(const bank of capsuleRows(area,h,window.passage,window.recess)){
      const {x,face:z,pitch,count,levels,near,side}=bank;
      const {box,panel,round,pt}=!side ? work : counter(b,{o:p.o,tx:-p.nx*side,tz:-p.nz*side,nx:p.tx*side,nz:p.tz*side});
      const end=x+pitch*count,H=.093+.682*levels, offset=d.int(toys.length);
      box(x,end,.017,.094,z-.376,z+.012,caseBlack);
      box(x+.008,end-.008,.094,H,z-.404,z-.134,dark);
      for(let i=0;i<count;i++){
        const u=x+(i+.5)*pitch,l=x+i*pitch+.003,r=x+(i+1)*pitch-.003;
        for(let j=0;j<levels;j++){
          const y=.094+j*.682;
          const index=(offset+i*3+j*5+Math.floor(i/3)+d.int(3))%toys.length;
          const colour=look(candy[near?(area.left+area.right>2*u?i<2?0:1:i<3?0:i<5?2:3):(i+3*j)%7],layer.paint,.32);
          // Two cast halves, a card inside the clear hopper, and its
          // retaining flange. There is no textured block in front of it.
          box(l,r,y,y+.298,z-.31,z,colour);
          box(l+.008,r-.008,y+.298,y+.649,z-.31,z-.078,lip);
          box(l,r,y+.646,y+.677,z-.344,z+.012,near?lacquer:colour);
          panel(u,y+.491,pitch-.058,.286,z-.071,card,toys[index]);
          box(l+.005,l+.019,y+.303,y+.643,z-.08,z+.007,aluminium);
          box(r-.019,r-.005,y+.303,y+.643,z-.08,z+.007,aluminium);
          panel(u,y+.196,.248,.15,z+.004,card,"control");
          panel(u,y+.069,.177,.079,z+.005,caseBlack,"bin");
          const k=u-.047;
          round(k,y+.196,z+.006,z+.035,.061,.053,aluminium,lacquer,near?10:6);
          if(near){
            const angle=d.pick([0,0,0,.08,-.12,.26,-.45,.88]),dx=.048*Math.cos(angle),dy=.048*Math.sin(angle);
            b.beam(pt(k-dx,y+.196-dy,z+.052),pt(k+dx,y+.196+dy,z+.052),.032,.033,lacquer,.003);
          } else box(k-.053,k+.053,y+.181,y+.21,z+.031,z+.069,lacquer);
          if(!near)continue;
          // A real coin slit and the steel return. The small capsules
          // in the channel are independent of the printed samples.
          box(u+.067,u+.093,y+.135,y+.247,z+.004,z+.015,aluminium);
          panel(u+.08,y+.209,.009,.052,z+.017,dark);
          panel(u+.08,y+.154,.020,.019,z+.017,tomato);
          box(u-.105,u+.105,y+.104,y+.119,z+.002,z+.029,lacquer);
          const balls=d.pick([3,4,5,5,5]);
          for(let k=0;k<balls;k++){
            const w=u+(k-(balls-1)*.5)*.059,v=y+.329+d.range(0,.008);
            const paint=look(d.pick(candy),layer.paint,.19);
            round(w,v,z-.039,z-.014,.029,.017,paint,k%3===0?paint:lacquer,6);
          }
          box(l+.015,r-.015,y+.298,y+.308,z-.094,z+.007,lip);
          panel(u,y+.622,pitch-.067,.006,z-.064,light);
          for(const foot of [l+.045,r-.045])if(!j)box(foot-.015,foot+.015,0,.029,z-.026,z-.002,aluminium);
        }
      }
      if(!near && h-H>.36 && side===0){
        for(let i=0;i<Math.max(1,Math.floor(count/4));i++){
          const X=x+(end-x)*(i+.5)/Math.max(1,Math.floor(count/4));
          const w=Math.min(.56,end-x-.02);
          box(X-w/2,X+w/2,H,H+.304,z-.17,z-.045,caseBlack);
          panel(X,H+.151,w,.29,z-.04,card,"machine");
        }
        box(x,end,H-.017,H+.016,z+.013,z+.026,light);
      }
    }
  });
}
const tomato=look(0xbd282f,layer.paint,.28);

/** Coin exchange and plastic return occupy outside ends of the window
 * banks. The raised cap and the portal behind the till break a long row
 * of similarly sized boxes without reducing the walking aisle. */
function services(b:Builder,p:Plane,area:SalesArea,rear:SalesArea,h:number) {
  const {box,round,pt,panel}=counter(b,p);
  const ink=look(0x243756,layer.paint,.28),edge=look(0x45becb,layer.paint,.32);
  const word=(x:number,v:number,z:number,w:number,H:number,text:string)=>
    write(b,{...p,o:pt(0,0,z)},text,x,v,w,H,{font:1,look:ink,raise:0});
  for (const [x,change] of [[area.left+.40,true],[area.right-.40,false]] as const){
    const top=change?1.56:1.21;
    box(x-.265,x+.265,0,.11,-.895,-.45,caseBlack);
    box(x-.286,x+.286,.1,top,-.935,-.428,lacquer,.012);
    box(x-.27,x+.27,top,top+.17,-.903,-.46,aluminium);
    panel(x,top+.084,.526,.152,-.452,light);
    word(x,top+.084,-.446,.45,.098,change?"両替機":"カプセル回収");
    panel(x,.174,.555,.042,-.422,edge);
    if(change){
      panel(x,1.18,.45,.49,-.42,ink);
      panel(x,1.347,.346,.092,-.417,ledGreen);
      box(x-.172,x+.172,1.13,1.247,-.409,-.367,aluminium);
      panel(x,1.18,.286,.034,-.362,caseBlack);
      for(const j of [-1,0,1]) round(x+.112*j,1.022,-.424,-.387,.033,.031,aluminium,j===1?tomato:lacquer);
      box(x-.173,x+.173,.683,.846,-.44,-.39,aluminium);
      panel(x,.767,.311,.112,-.383,caseBlack);
      box(x-.162,x+.162,.67,.704,-.39,-.34,ink);
      for(let i=0;i<6;i++)panel(x,.307+i*.026,.319,.009,-.424,aluminium);
    } else {
      for(const s of [-1,1])round(x+s*.128,.93,-.425,-.414,.092,.081,edge,caseBlack,14);
      for(let i=0;i<4;i++)round(x+.112*(i-1.5),.525+.05*Math.sin(i*3.7),-.422,-.408,.055,.047,edge,look(candy[i],layer.paint,.53));
    }
  }
  const {left,right,depth}=rear;
  for(const x of [left+.115,right-.115]){
    box(x-.054,x+.054,0,h-.03,-area.depth-.13,-area.depth+.12,caseBlack);
    panel(x,1.31,.052,1.41,-area.depth+.126,edge);
  }
  for(const z of [-area.depth-.67,-depth+.69]){
    box(left+.11,right-.11,h-.105,h-.035,z-.065,z+.065,caseBlack);
    box(left+.14,right-.14,h-.124,h-.105,z-.022,z+.022,light);
  }
}
const ledGreen=look(0x41cd72,EMISSIVE,.32,.39);
