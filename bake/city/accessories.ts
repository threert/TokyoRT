// A shop window with jewellery or glasses. The aperture of a frame,
// the curve of the chain and its pendant stay legible in silhouette.
import { INDOOR,EMISSIVE,layer } from "../layers.ts";
import { type Builder,look,type Look } from "./build.ts";
import { type Plane,write } from "./text.ts";
import { counter } from "./counter.ts";
import { contact } from "./display-light.ts";
import { windowBays,type SalesArea,type ShopWindow } from "./merchandise.ts";

const gold=look(0xe4bf70,layer.metal,.21,.76), steel=look(0xc6c6c1,layer.metal,.24,.71);
const velvet=look(0x142e2b,INDOOR,.82),warm=look(0xb76751,INDOOR,.76),china=look(0xe5d8be,INDOOR,.69);
const jet=look(0x242023,INDOOR,.38),paper=look(0xede8da,INDOOR,.75);
const brown=look(0x583727,layer.wood,.37),violet=look(0x482c44,INDOOR,.68);
const glow=look(0xfff8e2,EMISSIVE,.32,.84);
const gems=[0x24b4a8,0xcc384b,0xeab066,0x71a5d3].map(c=>look(c,layer.metal,.17,.44));
type Models=ReturnType<typeof counter>;
type Style="jewels"|"optics";

// A bust is made from six rings of different elliptical sections.
// Chains lie against the chest in front of the seam.
function bust(b:Builder,c:Models,x:number,y:number,z:number,k:number,s:number,m:Look) {
  const {pt,round}=c;
  const rings=[[0,.073,.069],[.027,.083,.073],[.15,.126,.076],[.213,.118,.068],[.253,.053,.053],[.322,.046,.046]];
  const at=(i:number,j:number)=>{
    const [v,w,d]=rings[i],a=j*Math.PI/6;
    return pt(x+w*s*Math.sin(a),y+v*s,z+d*s*Math.cos(a));
  };
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<12;j++)
    b.quad(at(i,j),at(i,j+1),at(i+1,j+1),at(i+1,j),m);
  const cap=b.pos.length/3;
  for(let j=0;j<12;j++)b.vertex(...at(5,j),0,1,0,m);
  for(let j=1;j<11;j++)b.tri(cap,cap+j,cap+j+1);
  const metal=k%3===0?steel:gold;
  const chain=(i:number,dy:number)=>{
    const t=i/8,h=.105+.15*t*t+dy,dx=.047*t;
    const j=rings.findIndex(u=>u[0]>h),[v0,w0,d0]=rings[j-1],[v,w,d]=rings[j];
    const f=(h-v0)/(v-v0),radius=w0+f*(w-w0);
    const Z=(d0+f*(d-d0))*Math.sqrt(1-(dx/radius)**2)+.003;
    return pt(x+dx*s,y+h*s,z+Z*s);
  };
  for(let i=-8;i<8;i++)b.quad(chain(i,0),chain(i+1,0),chain(i+1,.006),chain(i,.006),metal);
  // A drop and a fine setting catch two distinct highlights.
  const a=y+.093*s;
  round(x,a,z+.075*s,z+.083*s,.016*s,.014*s,metal,metal,8);
  round(x,a,z+.082*s,z+.087*s,.011*s,.007*s,metal,gems[k%4],6);
  if(k%3===1)for(const j of [-1,1])round(x+j*.028*s,a+.046*s,z+.071*s,z+.078*s,.006*s,.005*s,metal,china,6);
}

function glasses(b:Builder,c:Models,x:number,y:number,z:number,k:number,scale=1){
  const {pt,box}=c;
  const m=[jet,brown,steel,violet][k%4];
  const W=scale*(k%3===0?.024:.028),H=scale*(k%3===0?.024:.018);
  for(const e of [-1,1]){
    const x0=x+e*scale*.034;
    const at=(i:number,r:number)=>pt(x0+Math.cos(i*Math.PI/6)*W*r,y+Math.sin(i*Math.PI/6)*H*r,z);
    for(let i=0;i<12;i++)
      b.quad(at(i,1),at(i+1,1),at(i+1,.826),at(i,.826),m);
    const tip=x0+e*(W-.001);
    if(scale===1)box(tip-.0026,tip+.0026,y+.002,y+.009,z-.113,z+.002,m);
  }
  box(x-.015*scale,x+.015*scale,y+.001,y+.006*scale,z-.004,z+.001,m);
}

const satin=look(0xb89663,layer.metal,.42,.59), midnight=look(0x102b2e,INDOOR,.82);
const linen=look(0xc2ac89,INDOOR,.83),dove=look(0xb7b4ae,INDOOR,.71);
const smoked=look(0x233b39,layer.paint,.47);
const led=look(0xffe8bf,EMISSIVE,.38,.61);

/** A ribbon of metal surrounding a contrasting textile arch. */
function niche(b:Builder,c:Models,x:number,z:number,base:number,h:number,w:number,mat:Look){
  const {pt,box}=c,top=base+h;
  const r=Math.min(h*.4,w*.45),rx=w*.5;
  box(x-rx,x+rx,base,top-r,z-.01,z,mat);
  const point=(i:number,k:number)=>pt(x+(rx+k)*Math.cos(i*Math.PI/18),
    top-r+(r+k)*Math.sin(i*Math.PI/18),z);
  const a=pt(0,0,0),d=pt(0,0,1);
  const pin=(q:typeof a)=>b.vertex(...q,d[0]-a[0],0,d[2]-a[2],mat);
  const mid=pin(pt(x,top-r,z)),end=Array.from({length:19},(_,j)=>pin(point(j,0)));
  for(let j=0;j<18;j++){
    b.tri(mid,end[j],end[j+1]);
    b.quad(point(j,0),point(j,.013),point(j+1,.013),point(j+1,0),satin);
  }
  for(const u of [x-rx,x+rx])box(u-.006,u+.006,base,top-r,z-.002,z+.005,satin);
}

function hoop(b:Builder,c:Models,x:number,y:number,z:number,r:number,metal:Look,thick:number){
  const at=(i:number,w:number,d:number)=>c.pt(x+w*Math.cos(Math.PI*i/8),y+w*Math.sin(Math.PI*i/8),z+d);
  for(let i=0;i<16;i++){
    b.quad(at(i,r,0),at(i+1,r,0),at(i+1,r-thick,0),at(i,r-thick,0),metal);
    b.quad(at(i,r,-.008),at(i+1,r,-.008),at(i+1,r,0),at(i,r,0),metal);
  }
}

/** Rings on padded blocks and a bracelet on a narrow stand. The band
 * has a visible hole even where the window reflects the sky. */
function smallPieces(b:Builder,c:Models,u:number,Y:number,Z:number,w:number,k:number,mat:Look){
  const {box,round}=c;
  const h=Y+.038;
  const m=k%2?gold:steel;
  const top=mat===midnight||mat===velvet?china:midnight;
  box(u-w,u+w,Y,h,Z-.082,Z+.075,top,.005);
  if(k%3===0&&w>.073){
    box(u-.009,u+.009,h,h+.127,Z-.009,Z+.007,satin);
    box(u-.068,u+.068,h+.122,h+.133,Z-.008,Z+.009,satin);
    hoop(b,c,u,h+.081,Z+.01,.057,m,.007);
    for(let i=-2;i<=2;i++)
      round(u+i*.018,h+.083-Math.sqrt(.057**2-(i*.018)**2),Z+.009,Z+.016,.008,.006,m,gems[(k+i+6)%4],6);
  }else{
    const count=Math.min(3,Math.max(1,Math.floor(w/.043)));
    for(let j=0;j<count;j++){
      const x=u+(j-(count-1)/2)*.077;
      const y=h+(j%2===1?.075:.037);
      box(x-.031,x+.031,h,y,Z-.024,Z+.026,mat);
      hoop(b,c,x,y+.015,Z+.002,.021,m,.005);
      round(x,y+.037,Z,Z+.012,.011,.007,m,gems[(j+k)%4],7);
    }
  }
}
function jewels(b:Builder,c:Models,l:number,r:number,face:number,d:number,k:number,side:boolean,H:number){
  const {box,panel}=c;
  const span=r-l,x=(l+r)*.5,back=face-d;
  const n=Math.min(5,Math.max(1,Math.floor((span-.13)/.331))),pitch=(span-.097)/n;
  if(span>.55){
    const main=k%3!==0;
    const w=Math.min(main?.71:1.13,span-.121);
    niche(b,c,x,back+.031,.788,H-.926,w,k%2===0?linen:smoked);
    if(span>1.08){
      for(const s of [-1,1])for(let j=0;j<4;j++){
        const t=x+s*(span*.5-.064-j*.028);
        box(t-.004,t+.004,.78,H-.087,back+.017,back+.037,j===0?satin:smoked);
      }
    }
  }
  for(let i=0;i<n;i++){
    const u=x+(i-(n-1)*.5)*pitch, hero=i===Math.floor(n/2);
    const pair=n>=3&&(k%3===0?i===0||i===n-1:false);
    const tall=n<3?hero:k%3===0?pair:hero;
    const set=tall||n===1;
    const Y=tall?1.11+.029*(k%3):.848+((k+i)%3)*.071;
    const x0=Math.min(pitch*.42,.152),Z=face-Math.min(.192,d*.49);
    const mat=set?(k%2===0?midnight:china):i%2===1?dove:linen;
    const plinth=set&&k%2===0?smoked:mat;
    box(u-x0,u+x0,.769,.803,Z-.115,Z+.098,jet,.004);
    box(u-x0+.008,u+x0-.008,.802,Y-.011,Z-.11,Z+.092,plinth,.004);
    box(u-x0,u+x0,Y-.011,Y,Z-.112,Z+.094,satin);
    if(set)bust(b,c,u,Y,Z,i+k,(pair?.97:1.26),mat);
    else smallPieces(b,c,u,Y,Z,x0-.009,k+i,mat);
    if(!side&&d>.33){
      const t=u+(i%2===0?1:-1)*.033;
      box(t-.044,t+.044,.77,.818,face-.071,face-.025,jet);
      panel(t,.797,.071,.027,face-.023,china);
      panel(t,.802,.051,.004,face-.019,frameInk);
      panel(t,.792,.033,.003,face-.019,frameInk);
    }
    if(set){
      box(u-.065,u+.065,H-.079,H-.047,Z+.019,Z+.089,jet);
      box(u-.038,u+.038,H-.084,H-.078,Z+.03,Z+.077,led);
    }
  }
  for(const at of [l+.049,r-.049])box(at-.006,at+.006,.77,H-.065,back+.014,back+.063,led);
  for(const h of [.087,.118,.62])
    box(l+.055,r-.055,h,h+.009,face-.02,face-.006,h<.1?jet:satin);
}
const frameInk=look(0x44352a,INDOOR,.66);

function consultation(b:Builder,p:Plane,area:SalesArea,h:number,passage?:[number,number]){
  const {left,right,depth:D}=area,W=right-left;
  if(D<2.2||W<1.55)return;
  // A series of wall reveals, kept clear of the door reveal and rear showcase.
  for(const side of [-1,1]){
    const x=side===-1?left+.018:right-.018,t=side===-1?1:-1;
    const {o,tx,tz,nx,nz}=p;
    const wall={o:[o[0]+tx*x,o[1],o[2]+tz*x] as [number,number,number],
      tx:-nx*t,tz:-nz*t,nx:tx*t,nz:tz*t};
    const c=counter(b,wall),a=.96,end=D-.64;
    const count=Math.min(4,Math.max(1,Math.floor((end-a)/1.06)));
    for(let j=0;j<count;j++){
      const u=t*(a+(end-a)*(j+.5)/count),w=Math.min(1.2,(end-a)/count-.046);
      if(w<.52)continue;
      c.box(u-w/2,u+w/2,.123,h-.117,.001,.028,j%2?linen:smoked);
      for(let s of [-1,1]){
        const x=u+w*.475*s;
        c.box(x-.007,x+.007,.129,h-.121,.025,.041,satin);
      }
      const y=Math.min(1.62,h-.59);
      niche(b,c,u,.052,y-.5,.994,Math.min(w-.127,.692),j%2?velvet:china);
      if(j%2===0){
        hoop(b,c,u,y,.065,.186,satin,.011);
        c.round(u,y-.171,.059,.09,.042,.024,gold,gems[(j+2)%4],8);
      }else{
        for(let e of [-1,1])hoop(b,c,u+e*.089,y,.065,.073,gold,.009);
      }
      c.box(u-w*.36,u+w*.36,h-.17,h-.142,.029,.065,led);
    }
  }
  if(D<3.83||W<2.48)return;
  const {box,panel}=counter(b,p);
  const mid=(left+right)*.5;
  const side=passage&&(passage[0]+passage[1])*.5>mid?-1:1;
  const x=mid+side*(W*.5-.676),z=-D+1.61;
  // Walnut consultation desk with a lit writing pad and two stools.
  box(x-.458,x+.458,.018,.735,z-.24,z+.24,brown,.008);
  box(x-.492,x+.492,.729,.775,z-.267,z+.267,linen,.009);
  box(x-.4,x+.4,.108,.68,z+.234,z+.25,velvet);
  box(x-.19,x+.19,.775,.784,z-.127,z+.124,smoked);
  box(x-.088,x+.072,.784,.796,z-.066,z+.054,paper);
  panel(x,.71,.86,.013,z+.253,satin);
  for(const s of [-1,1]){
    const a=x+.087*s,d=z+s*.568;
    box(a-.162,a+.162,0,.399,d-.161,d+.161,smoked,.013);
    box(a-.19,a+.19,.397,.48,d-.187,d+.187,linen,.022);
    box(a-.151,a+.151,.039,.06,d+.158,d+.169,satin);
  }
}

export function accessoryShop(b:Builder,p:Plane,area:SalesArea,h:number,window:ShopWindow,kind:Style){
  const c=counter(b,p),{pt,box,panel}=c,optical=kind==="optics";
  const {left,right,depth}=area,w=right-left,mid=(left+right)/2;
  const seed=Math.abs(Math.trunc(p.o[0]*41.51+p.o[2]*18.16+left*3.72));
  const fabric=optical?paper:velvet,metal=optical?steel:satin;
  const frame=optical?jet:brown;
  const display=(l:number,r:number,face:number,d:number,k:number,side:boolean)=>{
    const x=(l+r)/2,span=r-l,H=Math.min(h-.18,optical?1.68:1.83),back=face-d;
    box(l+.027,r-.027,.011,.749,back+.013,face-.042,frame);
    box(l,r,.709,.769,back,face,metal,.004);
    box(l+.037,r-.037,.125,.691,face-.047,face-.013,fabric);
    box(l,r,H-.056,H,back,face,frame,.004);
    box(l+.02,r-.02,H-.064,H-.055,face-.101,face-.037,glow);
    box(l+.007,r-.007,.762,H-.051,back,back+.015,side?china:fabric);
    for(const a of [l+.014,r-.014]){
      box(a-.014,a+.014,.733,H-.045,back,face,metal);
      panel(a,1.13,.009,.69,face+.001,frame);
    }
    if(optical){
      const count=Math.min(6,Math.max(1,Math.floor((span-.108)/.21)));
      for(let j=0;j<(side?3:4);j++){
        const y=.815+j*.186;
        box(l+.02,r-.02,y,y+.014,back+.013,face-.019,frame);
        box(l+.04,r-.04,y-.006,y,face-.057,face-.032,glow);
        for(let i=0;i<count;i++){
          const u=x+((i+.5)/count-.5)*(span-.09);
          box(u-.017,u+.017,y+.014,y+.062,face-.096,face-.068,steel);
          glasses(b,c,u,y+.068,face-.051,k+i+j*3);
        }
      }
    }else{
      jewels(b,c,l,r,face,d,k,side,H);
    }
  };
  const begin=b.pos.length;
  b.inside(()=>{
    if(!optical)consultation(b,p,area,h,window.passage);
    const deep=depth>1.71;
    if(deep&&w>.6){
      const z=-depth+.071;
      box(left+.01,right-.01,.009,h-.047,z-.061,z,fabric);
      for(let s of [-1,1])for(let i=0;i<2;i++){
        const x=mid+s*(w/2-.061-i*.035);
        box(x-.008,x+.008,.038,h-.05,z,z+.022,i?glow:metal);
      }
      if(w>1.16&&h>2.31){
        const Y=h-.23;
        if(optical)glasses(b,c,mid,Y,z+.012,0,5);
        else write(b,{...p,o:pt(0,0,z+.01)},"JEWELLERY",mid,Y,Math.min(w-.38,1.5),.15,{font:3,look:metal,raise:0});
      }
      if(depth>2.42&&w>1)display(mid-Math.min(1.12,w*.41),mid+Math.min(1.12,w*.41),z+.4,.391,seed+2,true);
    }
    const d=Math.min(.48,depth-.391);
    if(d<.272)return;
    const panes=windowBays(area,window.passage,.116);
    for(const [j,[l,r]]of panes.entries()){
      const count=Math.min(3,Math.max(1,Math.ceil((r-l)/2.34)));
      for(let i=0;i<count;i++){
        const u=l+(i+.5)*(r-l)/count,s=Math.min((r-l)/count*.5-.018,1.21);
        display(u-s,u+s,-.332,d,seed+i+3*j,false);
      }
    }
  });
  contact(b,begin,p,area);
}
