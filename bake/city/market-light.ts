// Shopping street fittings. Four cast upper hemispheres on a cross-arm,
// a lit district marker facing each approach, and flags on short stays.
// Heights and radii are metres. All small print is on one common sheet.
import type { MarketLamp } from "../../src/survey/lamps.ts";
import { MARKET, panel, type Print } from "../market-labels.ts";
import { EMISSIVE, SIGN, layer } from "../layers.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import { Dice } from "./data.ts";

const brushed=look(0xb3ada2,layer.metal,.43,.53), steel=look(0x848588,layer.metal,.38,.64);
const aged=look(0x626263,layer.metal,.55,.51), seal=look(0x242729,layer.paint,.72);
const lens=look(0xf4f1de,EMISSIVE,.28,.82), white=look(0xe1e0d5,layer.paint,.48);
type Ring=[height:number,radius:number];
export function marketLight(b:Builder,lamp:MarketLamp,y:number) {
  const {x,z,nx,nz,height:h}=lamp, tx=nz,tz=-nx, O:V3=[x,y,z], d=new Dice(x,z,1043);
  const at=(u:number,v:number,r=0):V3=>[x+u*tx+nx*r,y+v,z+u*tz+nz*r];
  const sheet=b.programs?.[MARKET], art=sheet!==undefined && sheet>=0 && sheet<256 && Number.isInteger(sheet);
  const metal=d.chance(.65)?brushed:steel;
  function drum(u:number,r:number,shape:Ring[],material:Look,n=10) {
    const ring=([v,radius]:Ring,i:number)=>{
      const a=i*2*Math.PI/n;
      return at(u+radius*Math.sin(a),v,r+radius*Math.cos(a));
    };
    for (let j=1;j<shape.length;j++) for(let i=0;i<n;i++)
      b.quad(ring(shape[j-1],i),ring(shape[j-1],i+1),ring(shape[j],i+1),ring(shape[j],i),material);
  }
  const box=(a:number,c:number,l:number,t:number,r:number,q:number,m:Look,bevel=0)=>
    b.slab(O,tx,tz,a,c,l,t,r,q,m,{bevel});
  // Bolted foot, inspection door and glints on the retaining bands.
  drum(0,0,[[-.18,.185],[.075,.185],[.108,.152],[.14,.138]],aged,14);
  drum(0,0,[[.112,.14],[1.98,.14],[2.041,.12],[2.06,.111],[h-.3,.099]],metal,16);
  drum(0,0,[[.139,.143],[.173,.143],[.188,.14]],steel,16);
  for(let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    drum(.158*Math.cos(a),.158*Math.sin(a),[[.066,.012],[.099,.012],[.102,.003]],steel,6);
  }
  box(-.074,.074,.329,.779,.108,.144,aged,.006);
  box(-.066,.066,.338,.771,.141,.149,metal,.003);
  for(const v of [.361,.747]) box(-.009,.009,v-.007,v+.007,.149,.154,seal);
  for(const v of [.93,1.86,2.04,h-1.3])
    drum(0,0,[[v-.017,v>2?.127:.145],[v+.016,v>2?.127:.145]],steel,16);
  const wrap=(id:Print,angle:number,r:number,w:number,y0:number,y1:number,n:number)=>{
    if (!art) return;
    const a=(i:number,t:number)=>{
      const phi=angle+w/r*(i/n-.5);
      return at(r*Math.sin(phi),t,r*Math.cos(phi));
    };
    for(let i=0;i<n;i++)
      b.quad(a(i,y0),a(i+1,y0),a(i+1,y1),a(i,y1),look(0xedece3,SIGN,.64),sheet,panel(id,i/n,0,1/n,1));
  };
  const type=d.pick(["invite","safe","litter","square"] as const), tilt=d.range(-.17,.17);
  for (const a of [tilt,tilt+Math.PI]) wrap(type,a,.146,.294,.996,1.78,9);
  wrap("service",tilt-Math.PI*.5,.146,.162,.52,.605,5);
  if(lamp.camera) wrap("watch",tilt+Math.PI*.5,.146,.183,1.18,1.381,6);

  // A capsule with a metal rim. A centred inset panel leaves both
  // rounded ends clear. White enamel carries over the corners.
  const mid=h-.77;
  box(-.535,.535,mid-.208,mid+.208,-.19,.19,aged,.012);
  for(const s of [-1,1]) {
    const r=.208, cx=.534*s;
    const pt=(i:number,q:number,scale=1)=>at(cx+s*scale*r*Math.cos(i*Math.PI/10),
      mid+scale*r*Math.sin(i*Math.PI/10),q);
    for(let i=-5;i<5;i++) {
      const a=s>0?i:i+1,c=s>0?i+1:i;
      b.quad(pt(a,-.19),pt(c,-.19),pt(c,.19),pt(a,.19),aged);
      for (const k of [-1,1]) {
        const l=k>0?a:c,t=k>0?c:a;
        b.quad(pt(l,k*.19),pt(t,k*.19),pt(t,k*.195,.912),pt(l,k*.195,.912),metal);
        b.quad(pt(l,k*.195,.912),pt(t,k*.195,.912),pt(t,k*.195,.007),pt(l,k*.195,.007),white);
      }
    }
    const r0=mid-.184,r1=mid+.184,a=.54*s,q=.195*s;
    b.quad(at(-a,r0,q),at(a,r0,q),at(a,r1,q),at(-a,r1,q),white);
    if(art){
      const w=.622*s,v=.147,p=.2*s;
      b.quad(at(-w,mid-v,p),at(w,mid-v,p),at(w,mid+v,p),at(-w,mid+v,p),look(0xf5f3ed,SIGN,.42,.37),sheet,panel("district"));
    }
    // Small loudspeaker, short cable and the brackets used for service.
    box(s*.316-.098,s*.316+.098,mid-.393,mid-.202,-.128,.113,seal,.012);
    for(const v of [mid-.355,mid-.313,mid-.271])
      box(s*.316-.081,s*.316+.081,v-.006,v+.006,.113,.122,aged);
  }
  if(lamp.camera) {
    b.bar([at(0,mid-.129,.17),at(0,mid-.177,.375),at(0,mid-.304,.375)],.029,steel,6);
    drum(0,.375,[[mid-.428,.104],[mid-.36,.098],[mid-.31,.061],[mid-.297,.024]],white,10);
    drum(0,.375,[[mid-.517,.004],[mid-.5,.047],[mid-.464,.084],[mid-.425,.092]],look(0x242935,layer.metal,.23,.48),10);
    b.wire([at(.054,mid-.18,.125),at(.095,mid-.314,.224),at(.034,mid-.327,.356)],.008,seal,4);
  }
  drum(0,0,[[h-.582,.083],[h-.041,.066],[h+.044,.065],[h+.057,.004]],metal);
  for(const i of [-1,1])for(const j of [-1,1]){
    const u=.363*i,r=.334*j;
    b.bar([at(0,h-.19,0),at(u,h-.075,r)],.042,metal,6);
    drum(u,r,[[h-.224,.006],[h-.191,.117],[h-.109,.191],[h-.033,.216]],lens);
    drum(u,r,[[h-.042,.224],[h+.014,.224],[h+.023,.21],[h+.135,.159],[h+.193,.093],[h+.211,.009]],metal);
    drum(u,r,[[h-.049,.226],[h-.031,.226]],aged);
  }
  if (!art || !lamp.flags) return;
  const top=mid-.474, height=1.4;
  for(const s of [-1,1]) {
    if (lamp.flags!==2 && lamp.flags!==s) continue;
    const pic:Print=s>0?"mountain":"bridge",a=s===1?.154:-.904,c=a+.75;
    for (const v of [top+.018,top-height-.022]) {
      b.bar([at(0,v),at(.964*s,v)],.019,metal,6);
      drum(0,0,[[v-.05,.125],[v+.05,.125]],steel,12);
      for(const u of [a+.04,c-.04]) box(u-.014,u+.014,v-.038,v+.038,-.028,.028,white);
    }
    // The stays stretch both ends. Broad folds are restrained at the
    // corners, so neither side sticks out of the stay as one passes it.
    const wave=d.range(.021,.058),phase=d.range(0,Math.PI*2), cols=7,rows=5;
    const pt=(i:number,j:number,side:number)=>{
      const k=i/cols,v=j/rows;
      const amp=Math.sin(Math.PI*v),w=wave*Math.sin(k*7+v*2.7+phase)*amp;
      return at(a+.75*k+amp*.015*s,top-height*v,w+side*.0025);
    };
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)for(const side of [1,-1]){
      const l=side>0?i:i+1,t=side>0?i+1:i;
      b.quad(pt(l,j+1,side),pt(t,j+1,side),pt(t,j,side),pt(l,j,side),
        look(0xe9e7e0,SIGN,.85),sheet,panel(pic,(side>0?i:cols-1-i)/cols,j/rows,1/cols,1/rows));
    }
  }
}
