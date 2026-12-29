// A fitted window keeps an open aisle and a clear sightline to the
// clothes through the glazing. Wall units recede behind the display.
import { EMISSIVE,INDOOR,layer } from "../layers.ts";
import { look,type Builder,type Look } from "./build.ts";
import { counter,pedestal } from "./counter.ts";
import { Dice } from "./data.ts";
import { windowBays,type SalesArea,type ShopWindow } from "./merchandise.ts";
import { storeFinish } from "./portal.ts";
import { contact,rackRuns,showcases,standPlacement,shaded,type Showcase } from "./display-light.ts";
import { fedora,satchel,suit } from "./tailor.ts";
import type { Plane } from "./text.ts";

const linen=look(0xe5d6bf,INDOOR,.78), walnut=look(0x62412e,layer.wood,.53);
const charcoal=look(0x242427,INDOOR,.69), metal=look(0xc4a571,layer.metal,.42,.62);
const light=look(0xfff3d2,EMISSIVE,.48,.56), hide=look(0x9b552e,INDOOR,.38);
const colours=[0xc4aa86,0x3b3d47,0x7a3231,0x374a5c,0xcfc5ae,0x869080,0x4c332c,0x414339];
export function collection(name:string){
  const n=name.normalize("NFKC");
  if(/靴(?!下|磨き|修理|クリーニング)/.test(n))return "shoes";
  if(/帽子|ハット|HATS?\b/.test(n))return "hats";
  if(/きもの|着物|和服|呉服|浴衣/.test(n))return "wrap";
  if(/デニム|ジーンズ|JEANS|DENIM/.test(n))return "denim";
  if(/紳士|仕立|TAILOR|SUITS?\b/.test(n))return "tailor";
  if(/古着|VINTAGE/.test(n))return "vintage";
  return "coat";
}
type Line=ReturnType<typeof collection>;
export function collectionSeed(window:ShopWindow,seed:number,order:number){
  const finish=storeFinish(window.name,window.tenant);
  // Six coordinated looks. A repeated name across the next bay takes
  // a different silhouette even when two private draws happened to agree.
  return finish?(2+finish.variant*2+(window.order??0)*3+order)%6:seed+order;
}
function sample(line:Line,n:number):[Look,Look]{
  if(line==="denim")return [look(n%2?0x40516c:0x354968,INDOOR,.8),look(0x617493,INDOOR,.74)];
  if(line==="wrap")return [look([0x9c3f36,0x303d56,0x6f887c][n%3],INDOOR,.48),look(0xd5ad62,INDOOR,.39)];
  if(line==="tailor")return [look(n%2?0x30323a:0x384254,INDOOR,.68),look(0x525664,INDOOR,.41)];
  const pair=[[0xb38860,0x785138],[0x2b3038,0x474548],[0x9c4430,0x682d27],
    [0xe3d2ae,0xb3926b],[0x47584f,0x303e33],[0x523731,0x765548]][n%6];
  return [look(pair[0],INDOOR,.7),look(pair[1],INDOOR,.54)];
}
type Wall=ReturnType<typeof counter>;

// A wall-mounted rail. A hook meets the bar, and the fold hangs
// below the shoulder of the hanger. Readable from either end of it.
function rail(q:Wall,w:number,top:number,seed:number,line:Line) {
  const {box,panel}=q;
  const x=w*.5-.034,y=Math.min(1.758,top-.14),z=.294;
  for(const u of [-x,x]){
    box(u-.013,u+.013,y-.037,y+.095,.004,.051,walnut);
    box(u-.011,u+.011,y-.018,y+.006,.04,z+.011,metal);
  }
  box(-x,x,y-.012,y+.012,z-.012,z+.012,metal);
  box(-x,x,.032,.108,.076,.486,shaded(walnut,.68));
  box(-x,x,.103,.144,.058,.534,walnut);
  for(const u of [-x,x])box(u-.011,u+.011,.136,y-.015,z-.011,z+.011,metal);
  const count=Math.max(1,Math.floor((w-.14)/.103));
  const stride=(w-.14)/count;
  for(let j=0;j<count;j++){
    const u=(j+.5-count*.5)*stride,k=seed+Math.floor(j/3),c=line==="denim"?
      [0x334760,0x455977,0x222f3d][k%3]:colours[k%colours.length];
    const m=look(c,INDOOR,.78),t=y-.102,h=t-(line==="wrap"?1.258:.736+.16*(k%4));
    box(u-.006,u+.006,t-.026,y+.019,z-.022,z-.007,metal);
    box(u-.017,u+.017,t-.045,t-.003,z-.149,z+.149,walnut);
    const shift=.017*Math.sin(seed+.84*j);
    box(u-.033,u+.036,h,t-.036,z-.176+shift,z+.181+shift,m);
    box(u-.015,u+.025,h+.032,t-.111,z+.162+shift,z+.216+shift,m);
    if(j%4===1)panel(u,t-.196,.042,.074,z+.219+shift,linen);
  }
}

// Behind the window the fittings use wall space, leaving a route
// through the middle. The first metre of the shop stays unobstructed.
function wallUnit(b:Builder,p:Plane,w:number,h:number,line:Line,n:number,fancy:boolean) {
  const q=counter(b,p),{box,panel}=q;
  const a=-w*.5,c=w*.5,top=Math.min(h-.14,2.18);
  box(a,c,.03,top,.014,.047,walnut);
  box(a+.015,c-.015,.212,top-.053,.042,.054,linen);
  box(a,c,.045,.28,.038,.368,charcoal);
  box(a,c,.27,.301,.04,.381,walnut);
  box(a,c,top-.072,top,.032,.371,walnut);
  for(const x of [a+.017,c-.017])box(x-.015,x+.015,.273,top,.042,.359,metal);
  panel(0,top-.05,w-.108,.011,.372,metal);
  const count=Math.min(3,Math.max(1,Math.floor((w-.084)/.457)));
  const step=(w-.084)/count;
  for(let j=0;j<3;j++){
    const y=.34+j*(top-.51)/3;
    box(a+.031,c-.031,y-.038,y,.049,.374,walnut);
    box(a+.052,c-.052,y-.041,y-.032,.32,.342,light);
    for(let i=0;i<count;i++){
      const u=(i-(count-1)/2)*step,k=n+i+j*2;
      if(line==="hats"){
        fedora(b,pedestal(p,u,y,.239,.17),...sample(line,k),false);
      }else if(fancy&&j===2){
        satchel(b,pedestal(p,u,y,.212,.19),k%2?hide:charcoal,k%2?walnut:hide,false);
      }else{
        const left=u-.158,right=u+.158;
        const tone=line==="denim"?[0x788299,0x364461,0x252735]:colours;
        for(let r=0;r<3+k%3;r++){
          const f=(r+j+n)%tone.length;
          const shift=Math.sin(r*4.2+k)*.009,t=y+.054*r;
          box(left+shift,right+shift,t,t+.051,.104,.357+shift,look(tone[f],INDOOR,.75));
        }
      }
      panel(u-.11,y-.02,.095,.038,.375,linen);
    }
  }
}

function plinth(b:Builder,p:Plane,x:number,w:number,y:number,z:number,d:number,m:Look,rest:"bag"|"form"|"pole"="pole"){
  const {box,panel,pt}=counter(b,p);
  const a=x-w*.5,c=x+w*.5,back=z-d*.5,front=z+d*.5;
  box(a+.04,c-.04,.002,.073,back+.042,front-.042,charcoal);
  box(a,c,.056,y-.014,back,front,m,.006);
  box(a-.003,c+.003,y-.024,y-.007,back-.003,front+.003,metal,.004);
  box(a+.005,c-.005,y-.011,y-.002,back+.005,front-.005,walnut);
  // A fitted pad. A flat-bottom bag bears across a long strip while
  // the circular form bears around the rim of its foot.
  const n=rest==="pole"?4:8;
  const start=b.pos.length/3,base=shaded(linen,.915);
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const u=(i/n-.5)*(w-.014),v=(.5-j/n)*(d-.014);
    const r=rest==="bag"?Math.hypot(Math.max(0,Math.abs(u)-.109),v)*6.1:
      Math.hypot(u,v)*(rest==="pole"?8.5:3.74);
    const dim=1-.57*Math.pow(Math.max(0,1-r*r),2);
    b.vertex(...pt(x+u,y,z+v),0,1,0,shaded(base,dim));
    if(j&&i){const k=start+j*(n+1)+i;
      b.tri(k-n-2,k-n-1,k);b.tri(k-n-2,k,k-1);}
  }
  panel(x,.064,w-.027,.009,front+.001,light);
}
function windowItem(b:Builder,p:Plane,item:Showcase,depth:number,line:Line,seed:number,fancy:boolean){
  const {x,width:w,sign}=item;
  const [m,e]=sample(line,seed);
  const stand=seed%2?charcoal:linen;
  const z=-.618,turn=.147*sign;
  if(line==="hats"){
    const n=w>1.42?3:w>1.0?2:1;
    for(let j=0;j<n;j++){
      const u=x+(j-(n-1)/2)*.442,y=1.03+.248*((j+seed)%3);
      plinth(b,p,u,.388,y-.338,z,.406,j===1?linen:charcoal);
      const {box}=counter(b,p);
      box(u-.015,u+.015,y-.338,y-.02,z-.015,z+.015,metal);
      box(u-.116,u+.116,y-.029,y,z-.12,z+.12,walnut);
      fedora(b,pedestal(p,u,y,z,turn),...sample(line,seed+j));
    }
    return;
  }
  const {form:coat,bag}=standPlacement(item,fancy||line==="coat"||line==="vintage");
  const y=seed%2?.224:.167;
  plinth(b,p,coat,.644,y,z,.526,stand,"form");
  const cut=line==="denim"||line==="wrap"||line==="tailor"?line:"coat";
  suit(b,pedestal(p,coat,y,z,turn),m,e,cut,cut==="coat"&&seed%2===0);
  const {box,panel}=counter(b,p);
  if(bag!==undefined){
    const u=bag,s=.793+.156*(seed%3);
    plinth(b,p,u,.429,s,z+.067,.38,seed%2?linen:walnut,"bag");
    satchel(b,pedestal(p,u,s,z+.067,-turn),seed%2?hide:charcoal,seed%2?walnut:hide);
    panel(u,s-.078,.094,.047,z+.259,linen);
  }
  // Let the fabric cast a shadow on a partial, floor-mounted backdrop.
  // The neighbouring bay is open all the way to the rear rail.
  if(depth>2.32 && (fancy || line==="wrap") && w>.88) {
    const a=coat-.353,c=coat+.353;
    box(a,c,0,1.993,-1.059,-.988,seed%2?walnut:charcoal);
    const darkCloth=[1,4,5].includes(seed%6);
    const backing=darkCloth?linen:line==="wrap"?charcoal:seed%6===2?look(0xcbc0a6,INDOOR,.74):walnut;
    box(a+.019,c-.019,.08,1.962,-.992,-.978,backing);
    for(const u of [a+.042,c-.042])box(u-.008,u+.008,.08,1.95,-.978,-.963,metal);
    box(a+.057,c-.057,1.929,1.939,-.977,-.966,light);
  }
}

export function fashionShop(b:Builder,p:Plane,area:SalesArea,h:number,window:ShopWindow){
  const {left,right,depth}=area,w=right-left;
  if(depth<.63||h<2.04||w<.82)return;
  const line=collection(window.name);
  const fancy=!!storeFinish(window.name,window.tenant);
  const dice=new Dice(p.o[0],p.o[2],left,right,851);
  const seed=dice.int(180),begin=b.pos.length;
  b.inside(()=>{
    // One allocated display per pane where feasible, capped per shop.
    if(depth<.929){
      for(const [a,c] of windowBays(area,window.passage,.136)){
        const {box,panel}=counter(b,p),z=-depth+.025;
        box(a,c,.12,1.886,z,z+.029,walnut);
        for(let i=0;i<3;i++){
          const u=(a+c)*.5,y=.68+.41*i;
          box(a,c,y-.032,y,z+.022,z+.288,metal);
          for(let j=0;j<3;j++)box(u-.189,u+.176,y+.052*j,y+.052*j+.048,z+.043,z+.269,
            sample(line,seed+i+j)[0]);
          panel(u+.092,y-.011,.097,.04,z+.29,linen);
        }
      }
      return;
    }
    const displays=showcases(area,window);
    const order=displays.length;
    for(const item of displays)
      windowItem(b,p,item,depth,line,collectionSeed(window,seed,item.order),fancy);
    // A shallow window may only have space for the window item.
    if((depth<1.87&&window.passage)||(depth<1.67&&order>0))return;
    const z=-depth+.042;
    const shelf=line==="hats"||line==="denim"||line==="wrap";
    if(depth>=1.44||(!order&&depth>=.95)){
      const n=Math.max(1,Math.min(4,Math.ceil((w-.15)/1.963)));
      const dx=(w-.153)/n;
      for(let j=0;j<n;j++){
        const u=left+.076+(j+.5)*dx;
        const base=pedestal(p,u,0,z,0);
        if(shelf||(fancy&&j%2===0))
          wallUnit(b,base,Math.min(1.888,dx-.023),h,line,seed+j,fancy);
        else rail(counter(b,base),Math.min(1.84,dx-.023),h,seed+j,line);
      }
    }
    for(const {x,side,depth:d,span,order:i} of rackRuns(area)){
      const base=pedestal(p,x,0,-d,-side*Math.PI*.5);
      if(line==="hats" || (fancy && side<0 && i===0))wallUnit(b,base,span,h,line,seed+i,fancy);
      else rail(counter(b,base),span,h,seed+i,line);
    }
  });
  contact(b,begin,p,area);
}
