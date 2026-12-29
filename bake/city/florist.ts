// Bundles in galvanised buckets. The flowers are arranged in small
// groups by cut and colour with leaves between them and a card on a stem.
import { layer, INDOOR } from "../layers.ts";
import { type Builder,look } from "./build.ts";
import { type Plane } from "./text.ts";
import { Dice } from "./data.ts";
import { windowBays,type SalesArea,type ShopWindow } from "./merchandise.ts";
import { cafeFittings,type CafeFittings } from "./cafe-fittings.ts";

const leaves=[0x385631,0x446632,0x729255,0x304b36].map(c=>look(c,INDOOR,.82));
const colours=[0x9c2b37,0xf2b1ae,0xe3ba56,0xe3d9c9,0xaa6b97,0xcc724a].map(c=>look(c,INDOOR,.7));
const zinc=look(0x767f79,layer.metal,.5,.48),umber=look(0x593f31,layer.wood,.72);
const heart=look(0x98511d,INDOOR,.68),gold=look(0xdfae48,INDOOR,.65);

function flowers(f:CafeFittings,x:number,y:number,z:number,v:number,k:number,d:Dice,simple:boolean){
  const {b,pt,box,turned,round,black,cream}=f;
  turned(x,y,z,.069,.216,k%2?zinc:black,.101,8);
  turned(x,y+.208,z,.105,.016,zinc,.105,9);
  turned(x,y+.224,z,.094,.005,leaves[0]);
  for(let i=0,n=simple?5:9;i<n;i++){
    const a=i*2.399963,r=.043+.074*Math.sqrt(i/n),u=r*Math.cos(a),w=r*Math.sin(a)*.6;
    const Y=y+.226+v*(1-.35*i/n)+d.range(-.025,.036),X=x+u,Z=z+w;
    const dx=X-x,dz=Z-z;
    const stem=leaves[(i+k)%leaves.length],start=y+.196;
    b.quad(pt(x-.003,start,z),pt(x+.003,start,z),pt(X+.003,Y,Z),pt(X-.003,Y,Z),stem);
    const s=.48,tx=x+s*dx,ty=start+s*(Y-start),tz=z+s*dz;
    const side=i%2?1:-1;
    b.quad(pt(tx,ty,tz),pt(tx+.015,ty+.08,tz+.031),
      pt(tx+.07*side,ty+.14,tz+.014),pt(tx-.023,ty+.08,tz+.025),stem);
    const m=colours[(k+(i%7===4?1:0))%colours.length],size=d.range(.027,.046);
    if(simple){
      round(X,Y,Z-.023,Z+.018,size*.57,size,stem,m,6);
      continue;
    }
    for(let j=0;j<5;j++){
      const A=j*Math.PI*2/5+a;
      const at=(a:number,r:number,h:number)=>pt(X+Math.cos(a)*r*size,Y+Math.sin(a)*r*size+h*.5,Z+Math.sin(a)*r*size*-.4+h);
      b.quad(at(A,.12,0),at(A-.54,.69,.009),at(A,1,.016),at(A+.54,.71,.012),m);
    }
    round(X,Y,Z+.002,Z+.009,size*.346,size*.289,heart,i%3?gold:heart,6);
  }
  if(!simple && k%3===0){
    box(x-.054,y+.082,z+.104,.004,.25,.004,cream);
    box(x-.054,y+.279,z+.105,.089,.065,.005,cream);
    f.panel(x-.054,y+.32,.06,.007,z+.109,black);
    f.panel(x-.054,y+.3,.039,.007,z+.109,black);
  }
}

export function florist(b:Builder,p:Plane,area:SalesArea,h:number,window:ShopWindow){
  const {left,right,depth:D}=area,w=right-left;
  const d=new Dice(p.o[0],p.o[2],left,852);
  const f=cafeFittings(b,p,"coffee",h),{box,words,light,black}=f;
  b.inside(()=>{
    if(D>1.65&&w>.69){
      const z=.067-D;
      box((left+right)/2,.036,z,w-.041,h-.08,.08,leaves[3]);
      if(h>2.18)words("FLOWERS",(left+right)/2,h-.313,z+.05,Math.min(1.46,w-.213),.113,light);
      if(D>2.28){
        const width=Math.min(w-.17,4.2),n=Math.floor(width/.356);
        for(let j=0;j<2;j++){
          const y=.59+.612*j;
          box((left+right)/2,y-.055,z+.196,width,.055,.336,umber);
          for(let i=0;i<n;i++)
            flowers(f,(left+right)/2+((i+.5)/n-.5)*width,y,z+.202,.273,d.int(6),d,true);
        }
      }
    }
    for(const [l,r]of windowBays(area,window.passage,.16)){
      const n=Math.min(16,Math.floor((r-l)/.355));
      for(let i=0;i<n;i++){
        const x=l+(i+.5)*(r-l)/n,y=.408+.123*(i%4)+d.range(0,.09);
        box(x,.012,-.481,.299,y-.012,.29,umber,.007);
        box(x,y-.093,-.481,.304,.02,.296,black);
        box(x,y,-.481,.312,.031,.307,f.wood);
        flowers(f,x,y+.031,-.481,d.range(.254,.45),d.int(6),d,false);
      }
    }
  });
}
