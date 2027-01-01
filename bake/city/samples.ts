// The wax food in a restaurant window sits on an inclined stand. The
// rim and lip occlude the toppings when viewed from below. All lengths
// are in metres; one serving, including the plate, is about 26 cm wide.
import { INDOOR } from "../layers.ts";
import { look,type Builder,type Look,type V3 } from "./build.ts";
import type { Plane } from "./text.ts";

export function cuisine(name:string,tenant?:import("./tenants.ts").Tenant) {
  if(tenant==="ramen"||tenant==="pasta"||tenant==="broil")return tenant;
  const s=name.normalize("NFKC").toUpperCase();
  if (/金伝丸|ラーメン|らーめん|中華そば|つけ麺|\bRAMEN\b/.test(s)) return "ramen";
  if (/焼鳥|焼き鳥|やきとり|とりいちず|\bYAKITORI\b/.test(s)) return "broil";
  if (/パスタ|スパゲッティ|マイアミガーデン|\b(MIAMI +GARDEN|PASTA|TRATTORIA)\b/.test(s)) return "pasta";
}
export type Cuisine=NonNullable<ReturnType<typeof cuisine>>;
const wax=(colour:number)=>look(colour,INDOOR,.37);
const cream=wax(0xffefc8),porcelain=wax(0xf4f1dd),blue=wax(0x233550),gold=wax(0xd3ac54),
  nori=wax(0x1b3029),chive=wax(0x779843),red=wax(0xc83f20),bamboo=wax(0xfad58d),
  white=wax(0xfff8df),egg=wax(0xff970c),roast=wax(0x8e4517),pink=wax(0xe99f73);

export function sample(b:Builder,p:Plane,cx:number,cy:number,cz:number,kind:Cuisine,variant:number){
  const item=variant%6, tilt=[.44,.5,.41,.46,.53,.48][item];
  const c=Math.cos(tilt),s=Math.sin(tilt);
  const up:V3=[p.nx*s,c,p.nz*s];
  const point=(x:number,y:number,z:number):V3=>{
    const u=x+cx,w=cz+z*c+y*s;
    return [p.o[0]+u*p.tx+w*p.nx,p.o[1]+cy+y*c-z*s,p.o[2]+u*p.tz+w*p.nz];
  };
  function dish(x:number,z:number,y:number,t:number,a:number,r:number,edge:Look,m:Look,n=10){
    const vert=(i:number,v:number,w:number)=>point(x+Math.cos(2*Math.PI*i/n)*w,v,z-Math.sin(2*Math.PI*i/n)*w);
    const mid=b.vertex(...point(x,t,z),...up,m);
    let last=b.vertex(...vert(0,t,r),...up,m);
    for(let i=1;i<=n;i++){
      const end=vert(i,t,r);
      if(t>y)b.quad(vert(i-1,y,a),vert(i,y,a),end,vert(i-1,t,r),edge);
      const k=b.vertex(...end,...up,m);b.tri(mid,last,k);last=k;
    }
  }
  const noodle=(x:number,y:number,z:number,dir:number,r:number,m:Look)=>{
    const points:V3[]=[];
    for(let k=0;k<6;k++)points.push(point(x+r*Math.cos(dir+k),y+k*.00075,z+r*.66*Math.sin(dir+k)));
    b.wire(points,.0036,m,3);
  };
  if(kind==="ramen"){
    const soup=wax([0x874a24,0xb7864c,0x8c4721,0xc9914b,0xaf3816,0xb47526][item]);
    dish(0,0,0,.077,.06,.127,variant%2?blue:porcelain,blue,15);
    dish(0,0,.077,.084,.127,.129,gold,white,15);
    dish(0,0,.084,.085,.12,.117,blue,soup,15);
    for(let i=0;i<3;i++)noodle(.04,.087,-.014+i*.017,1+i,.052,bamboo);
    const pork=[2,1,5,1,1,3][item];
    for(let j=0;j<pork;j++){
      const x=-.069*Math.cos(.78*j),z=-.064*Math.sin(.78*j)-.007,y=.087+.004*j;
      dish(x,z,y,y+.009,.042,.042,roast,pink);
      dish(x,z,y+.009,y+.010,.029,.027,cream,cream);
      dish(x,z,y+.010,y+.011,.02,.019,pink,pink);
    }
    const sides=[0,2,0,1,1,2][item];
    for(let j=0;j<sides;j++){
      const x=-.067+.054*j;
      dish(x,.041,.085,.103,.022,.030,cream,white,10);
      dish(x,.041,.104,.108,.019,.016,egg,egg,9);
    }
    if(item===3||item===5)for(let i=0;i<4;i++)
      b.beam(point(-.044+i*.015,.112,.013),point(.019+i*.018,.123,.041),.014,.014,chive,.001);
    for(let j=0;j<(item===3?19:7);j++)dish(.025+(j%4)*.011,.013+(j%5)*.007,.093,.108+j*.0013,
      .01,.011,chive,item===4?red:j%4?chive:nori,5);
    if(item===4)for(let i=-1;i<=1;i++)dish(i*.019,-.009,.094,.122,.012,.009,roast,red,7);
    b.quad(point(.005,.086,-.069),point(.081,.086,-.067),point(.083,.162,-.096),point(.006,.162,-.098),nori);
  }else if(kind==="broil"){
    dish(0,0,.014,.031,.096,.135,item%2?blue:porcelain,item%2?porcelain:blue,14);
    const count=item===2||item===3?2:3;
    for(let i=0;i<count;i++){
      const z=(i-(count-1)/2)*(count===2?.071:.052);
      const style=item===5?[0,2,4][i]:item;
      b.bar([point(-.142,.048,z),point(.1,.048,z)],.0034,bamboo,4);
      for(let j=0;j<(style===2?3:4);j++){
        const x=-.064+j*(style===2?.063:.046);
        if(style===3||style===0&&j%2===1){
          b.beam(point(x-.005,.054,z-.023),point(x+.005,.054,z+.023),.032,.029,chive,.004);
          b.beam(point(x+.005,.067,z-.012),point(x+.01,.067,z+.008),.009,.008,style===0?cream:nori,0);
        }else if(style===2){
          dish(x,z,.031,.057,.019,.031,roast,pink,9);
          dish(x,z,.057,.084,.031,.017,wax(0xbb6934),roast,9);
        }else{
          dish(x,z,.032,.068,.019,.022,roast,style===4?wax(0x69281c):j%3?pink:roast,7);
          b.beam(point(x-.01,.069,z-.012),point(x-.01,.069,z+.015),.006,.004,nori,0);
        }
      }
    }
    if(item%2)for(let i=0;i<3;i++)dish(.045-.022*i,.089,.039,.049,.017,.014,cream,gold,6);
  }else{
    const sauce=[red,cream,wax(0x6b8737),wax(0xe48367),roast,bamboo][item];
    dish(0,0,.01,.035,.084,.137,white,item===1?blue:porcelain,14);
    dish(0,0,.036,.044,.101,.094,cream,sauce,12);
    for(let j=0;j<7;j++)noodle(.035*Math.sin(j),.046+j*.003,.036*Math.cos(j),j,.046,j%3?sauce:bamboo);
    if(item===3){
      for(let i=-2;i<=2;i++)b.beam(point(i*.014,.073,-.044),point(i*.014+.02,.073,.033),.006,.004,nori,0);
    }else if(item===4){
      for(let i=0;i<12;i++)dish(.047*Math.cos(i*2.23),.041*Math.sin(i*1.8),.058,.077,.016,.012,red,roast,6);
    }else{
      const topping=[red,pink,chive,white,pink,wax(0xffe8b9)][item];
      for(let j=0;j<4+item;j++)dish(.067*Math.cos(j*1.54),.055*Math.sin(j*1.54),.058,.074,.015,.012,topping,
        item===5&&j%2===0?red:topping,7);
    }
    dish(0,-.012,.064,.083,.02,.019,nori,item===1?egg:item===3?pink:chive,7);
  }
}
