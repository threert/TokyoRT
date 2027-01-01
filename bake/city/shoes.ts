// Shoes sit side-on on single-depth shelves. A pair in the window is
// shown from two different angles, the back rows are sorted by colour.
import { EMISSIVE,INDOOR,layer } from "../layers.ts";
import { look,type Builder } from "./build.ts";
import { aluminium,card,caseBlack,counter,lacquer } from "./counter.ts";
import { windowBays,type SalesArea,type ShopWindow } from "./merchandise.ts";
import { sneaker } from "./sneaker.ts";
import { Dice } from "./data.ts";
import { write,type Plane } from "./text.ts";

export function footwear(name:string,tenant?:import("./tenants.ts").Tenant){
  if(tenant==="shoes")return true;
  return /(?:^|[^A-Z])ABC[・\s-]?(?:マート|MART\b)|\b(?:HOKA|SNEAKERS?|SHOES)\b|シューズ|スニーカー|靴店|靴専門店|靴売場/i.test(name.normalize("NFKC"));
}
const dark=look(0x232427,INDOOR,.67), ash=look(0xb8ac96,layer.wood,.48);
const lime=look(0xa0c44d,layer.paint,.46), light=look(0xf7f8ee,EMISSIVE,.33,.56);
const sand=look(0xc4ab84,INDOOR,.73),scarlet=look(0xb34332,INDOOR,.77);
type Shelf=ReturnType<typeof counter>;

/** Fittings project 32 cm from the back. */
function wall(b:Builder,p:Plane,q:Shelf,l:number,r:number,h:number,Z:number,d:Dice){
  const {box,panel,pt}=q, span=r-l;
  if(span<.7||h<1.78)return;
  const z=Z+.051,high=Math.min(2.58,h-.075),c=(l+r)*.5;
  box(l,r,.01,high,Z,z,dark);
  box(l,r,.012,.58,z,z+.258,ash);
  const run=Math.min(span-.075,6.3),cols=Math.max(1,Math.floor(run/.425)),dx=run/cols;
  for(let i=0;i<cols;i++){
    const x=c+(i+.5-cols*.5)*dx;
    panel(x,.296,dx-.012,.481,z+.261,caseBlack);
    panel(x,.44,.105,.016,z+.264,aluminium);
  }
  const rows=Math.max(2,Math.floor((high-.784)/.315)),dy=(high-.869)/(rows-1);
  const key=d.int(10);
  for(let k=0;k<rows;k++){
    const y=.62+dy*k;
    box(l+.013,r-.013,y-.026,y,z,z+.259,k===0?ash:lacquer);
    panel(c,y-.023,span-.05,.009,z+.26,light);
    for(let i=0;i<cols;i++){
      const x=c+(i+.5-cols*.5)*dx;
      sneaker(b,q,x,y,z+.14,d.range(-.14,.14),d.range(.88,1.04),key+k*2+Math.floor(i*.45),false);
    }
  }
  if(span>1.35)write(b,{...p,o:pt(0,0,z+.003)},"SNEAKERS",c,high-.076,Math.min(1.28,span-.31),.095,{font:3,look:light,raise:.002});
}

function windowRack(b:Builder,p:Plane,q:Shelf,l:number,r:number,h:number,z:number,d:Dice,order:number){
  const kind=order%3;
  const {box,panel,pt}=q,w=r-l,x=l+w*.5;
  if(w<.57||h<1.64)return;
  const m=d.pick([scarlet,caseBlack,sand]),offset=d.int(10);
  const top=kind===1?1.57:kind===2?1.16:.86;
  if(order===0 && w>.86 && h>2.33){
    // Suspended seasonal poster behind the shoes. Keep the other
    // windows open so the far wall has parallax through the glass.
    const a=Math.min(.821,w-.23,(h-1.26)*.64),t=1.105+a*.73,Z=z-.416;
    for(const dir of [-1,1]){
      const X=x+dir*a*.34;
      box(X-.005,X+.005,t+a*.7,h-.005,Z-.016,Z-.002,aluminium);
    }
    box(x-a*.5-.009,x+a*.5+.009,t-a*.73-.012,t+a*.73+.012,Z-.02,Z,caseBlack);
    panel(x,t,a,a*1.46,Z+.002,card,"runner");
  }
  // Recessed kick plate, capped display blocks and narrow supports.
  box(l+.043,r-.043,.002,.119,z-.359,z-.05,caseBlack);
  box(l,r,.11,.514,z-.409,z,dark,.006);
  box(l-.006,r+.006,.514,.545,z-.414,z+.009,ash,.006);
  panel(x,.461,w-.05,.013,z+.002,lime);
  write(b,{...p,o:pt(0,0,z+.005)},kind===1?"RUNNING":kind===2?"COURT":"STREET",x,.289,Math.min(.79,w-.128),.121,{font:3,look:light,raise:.004});
  const cols=Math.max(1,Math.floor((w-.057)/.45)),dx=(w-.057)/cols;
  const rows=kind===1?3:kind===2?2:1;
  for(const a of [l+.025,r-.025])box(a-.014,a+.014,.545,top+.09,z-.398,z-.34,aluminium);
  for(let k=0;k<rows;k++){
    const y=.545+(top-.545)*(k+1)/rows;
    box(l+.009,r-.009,y-.027,y,z-.41,z-.014,k===rows-1?ash:lacquer,.003);
    panel(x,y-.02,w-.03,.009,z-.012,light);
    for(let i=0;i<cols;i++){
      const a=l+.0285+(i+.5)*dx;
      if(k===0){
        const base=z-.044, bw=Math.min(dx*.44,.177);
        box(a-bw,a+bw,.545,.676,base-.249,base,m);
        box(a-bw-.004,a+bw+.004,.658,.698,base-.254,base+.005,m,.004);
        panel(a-.052,.606,.111,.059,base+.004,card,kind===2?"pair":"barcode");
        panel(a+.065,.607,.074,.039,base+.004,card,kind===2?"court":kind===1?"run":"street");
      }
      sneaker(b,q,a,y,z-.183,d.range(.13,.36)+(kind===2?Math.PI-.48:0),
        d.range(.93,1.085),offset+k*3+i,true);
      panel(a-.08,y-.023,.144,.055,z-.009,card,(i+k+offset)%4===0?"newest":"size");
    }
  }
}
export function shoeShop(b:Builder,p:Plane,area:SalesArea,h:number,window:ShopWindow,kind?:number){
  const q=counter(b,p),d=new Dice(p.o[0],p.o[2],area.left,351);
  b.inside(()=>{
    if(area.depth>1.05)wall(b,p,q,area.left+.045,area.right-.045,h,-area.depth+.032,d);
    if(area.depth<.88 || (area.depth>1.05&&area.depth<1.36))return;
    for(const [a,c] of windowBays(area,window.passage,.159)){
      const count=Math.max(1,Math.min(3,Math.round((c-a)/1.72)));
      const dx=(c-a)/count,w=Math.min(1.63,dx-.096);
      for(let k=0;k<count;k++){
        const x=a+(k+.5)*dx;
        windowRack(b,p,q,x-w*.5,x+w*.5,h,-.413,d,kind??d.int(3));
      }
    }
  });
}
export function shoeWall(b:Builder,p:Plane,w:number,h:number){
  b.inside(()=>wall(b,p,counter(b,p),.35,w-.35,h,.036,new Dice(p.o[0],p.o[2],302)));
}
