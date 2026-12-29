// Gift boxes are tied and stacked on stepped shelves. Bakery trays have
// a lip, a price-card holder and a different depth from the rear stock.
import { INDOOR,layer } from "../layers.ts";
import { type Builder,look } from "./build.ts";
import type { Plane } from "./text.ts";
import { cafeFittings,type CafeFittings } from "./cafe-fittings.ts";
import { windowBays,type SalesArea,type ShopWindow } from "./merchandise.ts";

const red=look(0x922724,INDOOR,.46),blue=look(0x1d4155,INDOOR,.41),berry=look(0x854058,INDOOR,.47);
const gilt=look(0xe8bc64,layer.metal,.34,.42),foil=look(0xe9d8ae,layer.metal,.29,.52);
const chestnut=look(0x75402b,INDOOR,.62),crust=look(0xbc703c,INDOOR,.75);
const paint=look(0x472823,INDOOR,.62);

function parcel(f:CafeFittings,x:number,y:number,z:number,k:number,tall:boolean){
  const {panel,box,round,paper}=f,material=[red,blue,berry,paint,paper][k%5];
  const ribbon=k%2===0?gilt:foil;
  const h=tall?.145:.092,w=tall?.166:.224;
  box(x,y,z,w,h-.019,.118,material,.005);
  box(x,y+h-.025,z,w+.008,.026,.123,material,.003);
  panel(x,y+h-.028,w,.006,z+.063,ribbon);
  const u=x+.255*w;
  box(u,y+.001,z+.062,.023,h,.005,ribbon);
  box(u,y+h+.001,z,.023,.004,.128,ribbon);
  box(x,y+h+.003,z-.023,w,.004,.021,ribbon);
  round(x-.031,y+h*.47,z+.059,z+.061,.021,.021,paper,ribbon,8);
  if(tall){
    panel(x-.031,y+.102,.073,.007,z+.061,ribbon);
    panel(x-.031,y+.039,.046,.004,z+.061,ribbon);
  }
}

function buns(f:CafeFittings,x:number,y:number,z:number,k:number){
  const {box,turned}=f;
  box(x,y,z,.245,.014,.171,paint,.003);
  box(x,y+.014,z,.234,.004,.159,f.cream);
  for(const sign of [-1,1]){
    const a=x+sign*.058;
    turned(a,y+.018,z,.048,.035,k%2?crust:chestnut,.057);
    turned(a,y+.053,z,.057,.027,crust,.041);
    turned(a,y+.08,z,.041,.012,f.grain,.021);
    if(k%2===0)
      for(const i of [-1,0,1])box(a+i*.015,y+.08,z+.014,.005,.009,.039,f.cream);
    else turned(a,y+.089,z,.011,.005,chestnut,.011,6);
  }
}

export function giftShop(b:Builder,p:Plane,area:SalesArea,h:number,window:ShopWindow,bread:boolean){
  const f=cafeFittings(b,p,bread?"coffee":"kissaten",h);
  const {box,panel,light,cream,black,words}=f;
  const {left,right,depth}=area,w=right-left;
  const seed=Math.abs(Math.trunc(p.o[0]*51.04+p.o[2]*30.17+left*127.5));
  const gold=bread?f.wood:gilt,colour=bread?f.grain:paint;
  function shelf(l:number,r:number,face:number,d:number,index:number,back:boolean){
    const x=(l+r)/2,W=r-l,z=face-d/2;
    const H=Math.min(h-.12,back?1.75:1.604);
    box(x,.028,z,W-.03,.636,d-.012,colour,.006);
    box(x,.125,face-.01,W-.101,.456,.022,bread?cream:blue);
    box(x,.695,face-d+.013,W-.013,H-.697,.025,bread?f.wood:cream);
    for(const sign of [-1,1]){
      const u=x+sign*(W/2-.019);
      box(u,.643,z,.037,H-.647,d,gold,.002);
    }
    box(x,H-.053,z,W,.054,d,colour,.004);
    box(x,H-.068,face-.056,W-.104,.014,.057,light);
    const n=Math.min(7,Math.max(1,Math.floor((W-.088)/.266)));
    for(let row=0;row<3;row++){
      const y=.657+row*(H-.657)/3;
      box(x,y,z,W-.019,.034,d-.016,colour);
      box(x,y+.007,face-.012,W-.063,.015,.014,gold);
      if(row)box(x,y-.008,face-.059,W-.099,.009,.042,light);
      for(let i=0;i<n;i++){
        const u=x+((i+.5)/n-.5)*(W-.09);
        const k=index+seed+row+Math.floor(i/2);
        if(back){
          // At the rear only the silhouette of the packages reads
          // through glass. Keep the detailed ribbons on the window.
          const H=.145+.036*(k%3);
          box(u,y+.034,z,.195,H,.144,bread?crust:k%2?berry:blue);
          panel(u,y+.034+H*.58,.16,.049,z+.073,cream);
          panel(u,y+.034+H*.58,.09,.011,z+.075,paint);
        }else if(bread){
          if(row===2&&i%2===1)f.cake(u,y+.034,z,k%3);
          else buns(f,u,y+.034,z,k);
        }else{
          const pair=row===1||i%3===0;
          parcel(f,u,y+.034,z,k,!pair);
          if(pair)parcel(f,u,y+.135,z,k,false);
        }
        if(i%2===0){
          box(u,y-.037,face-.006,.105,.064,.019,cream);
          panel(u,y+.006,.066,.009,face+.005,black);
          panel(u,y-.013,.035,.006,face+.005,colour);
        }
      }
    }
  }
  b.inside(()=>{
    if(depth>1.4 && w>.82){
      const z=-depth+.063,x=(left+right)/2;
      box(x,.02,z-.024,w-.034,h-.06,.046,colour);
      if(depth>2.41){
        const W=Math.min(3.96,w-.207);
        shelf(x-W*.5,x+W*.5,z+.41,.394,3,true);
      }
      if(h>2.23)words(bread?"BAKERY":"GIFT",x,h-.241,z+.003,Math.min(1.28,w-.16),.155,light);
    }
    let longest=0,label=0;
    for(const [l,r] of windowBays(area,window.passage,.109)){
      const count=Math.min(4,Math.max(1,Math.ceil((r-l)/2.18)));
      const pitch=(r-l)/count;
      for(let i=0;i<count;i++){
        const x=l+pitch*(i+.5),span=Math.min(1.116,pitch/2-.016);
        shelf(x-span,x+span,-.33,Math.min(.446,depth-.39),i,false);
        if(span>longest){longest=span;label=x;}
      }
    }
    if(longest>.4){
      const s=Math.min(.764,longest*1.4);
      if(depth<=1.4){
        box(label,1.605,-.457,s,.227,.04,colour,.004);
        words(bread?"パン":"ギフト",label,1.729,-.433,s*.84,.123,light);
      }
      words(bread?"BAKERY":"GIFT",label,.394,-.323,s,.11,bread?paint:gold);
    }
  });
}
