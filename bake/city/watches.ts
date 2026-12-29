// Small items need their own scale. A dial is only 4 cm across; the
// much larger dial on the wall is a clock, not another watch for sale.
import { EMISSIVE, INDOOR, layer } from "../layers.ts";
import { look,type Builder,type Look } from "./build.ts";
import { aluminium,card,caseBlack,counter,lacquer } from "./counter.ts";
import { windowBays,type SalesArea,type ShopWindow } from "./merchandise.ts";
import { Dice } from "./data.ts";
import { write,type Plane } from "./text.ts";

const gold=look(0xdfb86c,layer.metal,.25,.72),steel=look(0xc8cacc,layer.metal,.24,.73);
const velvet=look(0x1e2826,INDOOR,.81), wool=look(0xc3b49a,INDOOR,.74), walnut=look(0x644633,layer.wood,.38);
const led=look(0xfff7dc,EMISSIVE,.36,.69),leather=look(0x543524,INDOOR,.62);
const pale=look(0xeee2c6,INDOOR,.44), dark=look(0x172120,INDOOR,.47);
type Bench=ReturnType<typeof counter>;

function wrist(bench:Bench,x:number,y:number,z:number,order:number,rim:Look,pad:Look){
  const {box,panel,round}=bench,band=order%3===0?leather:order%4===1?caseBlack:rim;
  // A strap wrapped over the pad and around a steel easel.
  box(x-.045,x+.045,y,y+.012,z-.113,z-.004,walnut);
  box(x-.011,x+.011,y+.01,y+.116,z-.086,z-.065,aluminium);
  box(x-.034,x+.034,y+.043,y+.182,z-.082,z-.026,pad,.009);
  box(x-.011,x+.011,y+.041,y+.184,z-.042,z-.021,band,.001);
  box(x-.011,x+.011,y+.181,y+.186,z-.072,z-.021,band);
  if(band===rim) for(const side of [-1,1])for(let j=0;j<4;j++){
    const y0=y+.112+side*(.031+j*.0108);
    panel(x,y0,.021,.0018,z-.020,caseBlack);
  }
  const r=order%3===0?.0195:.022;
  round(x,y+.112,z-.027,z-.012,r,r,rim,rim,11);
  round(x,y+.112,z-.012,z-.009,r*.85,r*.84,caseBlack,order%4?dark:pale,13,order%4?"dial":undefined);
  if(!(order%4)){
    panel(x-.005,y+.112,.01,.002,z-.007,caseBlack);
    panel(x,y+.118,.002,.013,z-.007,caseBlack);
  }
  box(x+r-.001,x+r+.004,y+.109,y+.115,z-.022,z-.014,rim);
  // Identification tag at the foot, without an invented price or maker.
  panel(x,y+.023,.061,.031,z+.003,card,"clock");
}

function cabinet(bench:Bench,l:number,r:number,z:number,h:number,d:Dice,show:boolean){
  const {box,panel}=bench,mid=(l+r)*.5, W=r-l;
  const rows=show?2:1, H=Math.min(1.47,h-.42);
  const a=show?z-.416:z-.247;
  box(l+.03,r-.03,.004,.117,a+.03,z-.075,caseBlack);
  box(l,r,.114,.726,a,z,velvet,.008);
  for(const y of [.141,.676,.714])panel(mid,y,W-.006,.009,z+.001,gold);
  const n=Math.max(1,Math.min(8,Math.floor((W-.055)/.147)));
  const pitch=(W-.055)/n;
  for(let k=0;k<rows;k++) {
    const y=.725+.242*k,w=z-.061-.166*k;
    box(l+.024,r-.024,.718,y,w-.156,w+.017,walnut);
    box(l+.02,r-.02,y,y+.034,w-.174,w+.022,k%2?velvet:wool);
    panel(mid,y+.009,W-.04,.004,w+.024,gold);
    for(let i=0;i<n;i++)wrist(bench,l+.0275+(i+.5)*pitch,y+.034,w,i+4*k+d.int(4),d.chance(.31)?gold:steel,d.chance(.41)?wool:velvet);
  }
  for(const x of [l+.009,r-.009])box(x-.009,x+.009,.72,H,z-.031,z-.012,gold);
  box(l,r,H-.034,H,a,z,gold,.003);
  box(l+.022,r-.022,H-.041,H-.034,z-.058,z-.041,led);
}

export function watchShop(b:Builder,p:Plane,area:SalesArea,h:number,window:ShopWindow){
  const bench=counter(b,p),{box,panel,round,pt}=bench;
  const {left,right,depth}=area,mid=(left+right)*.5, W=right-left;
  const d=new Dice(p.o[0],p.o[2],right,2431),z=-depth+.072;
  b.inside(()=>{
    if(depth>.94){
      box(left+.012,right-.012,.036,h-.045,z-.045,z,velvet);
      const R=Math.min(.32,W*.265,(h-1.44)*.36),y=Math.min(h-.39,1.89);
      if(R>.13){
        round(mid,y,z+.001,z+.072,R,R,gold,steel,32);
        round(mid,y,z+.073,z+.086,R-.018,R-.018,gold,caseBlack,32,"dial");
      }
      for(const s of [-1,1])for(const k of [0,1,2]){
        const x=mid+s*(W*.5-.103-.042*k);
        if(Math.abs(x-mid)<R+.062)continue;
        box(x-.009,x+.009,.061,h-.06,z,z+.012,k===1?led:gold);
      }
      if(W>1.9 && h>2.45){
        write(b,{...p,o:pt(0,0,z+.012)},"WATCHES",mid,h-.286,Math.min(W-.65,1.242),.142,{font:3,look:gold,raise:.003});
      }
      if(depth>1.8)cabinet(bench,left+.057,right-.057,z+.273,h,d,false);
    }
    if(depth>=1.15)for(const [a,c] of windowBays(area,window.passage,.13)){
      const w=Math.min(1.63,c-a),x=(a+c)/2;
      cabinet(bench,x-w*.5,x+w*.5,-.378,h,d,true);
      const span=Math.min(.416,w-.09),v=h-.59;
      if(span>.3 && v>1.79){
        for(const edge of [-1,1]){
          const u=x+edge*span*.38;
          box(u-.004,u+.004,v+.1,h,-.503,-.492,aluminium);
        }
        box(x-span/2,x+span/2,v-.111,v+.111,-.522,-.478,gold);
        panel(x,v,span-.012,.209,-.474,card,"appraisal");
      }
    }
  });
}
