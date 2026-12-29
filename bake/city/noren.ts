// Split entrance curtains. Project the ink onto the same creases as
// the fabric. A flat rectangle or bending only the glyph vertices makes
// long strokes emerge from the cloth as the camera moves sideways.
import { layer } from "../layers.ts";
import { Builder, look, type V3 } from "./build.ts";
import { write, type Plane } from "./text.ts";
import type { Tenant } from "./tenants.ts";

export function norenWord(name:string,tenant?:Tenant) {
  if(tenant==="ramen")return "らーめん";
  if(tenant==="broil")return "焼鳥";
  if(tenant==="sushi")return "寿司";
  const match=name.normalize("NFKC").match(/ラーメン|らーめん|寿司|鮨|焼き鳥|焼鳥|焼肉|うどん|そば|蕎麦|天ぷら|定食|食堂|酒場|居酒屋|立ち飲み|串揚げ|もつ鍋|お好み焼|串焼|牛丼|料理|カレー|洋食|和食/);
  if(!match)return "御食事";
  switch(match[0]){
    case "ラーメン":return "らーめん";
    case "鮨":return "寿司";
    case "焼き鳥":return "焼鳥";
    case "料理":return "御食事";
    default:return match[0];
  }
}

type Point = [number,number];
function trim(src:Point[],x:number,dir:number){
  const out:Point[]=[];
  for(let i=0;i<src.length;i++){
    const a=src[(i+src.length-1)%src.length],b=src[i];
    if((a[0]-x)*(b[0]-x)<0)out.push([x,a[1]+(x-a[0])*(b[1]-a[1])/(b[0]-a[0])]);
    if((b[0]-x)*dir>=0)out.push(b);
  }
  return out;
}

const iron=look(0x37332f,layer.metal,.42,.5), pole=look(0x92623c,layer.wood,.53);
const cream=look(0xfff1ce,layer.plaster,.93),indigo=look(0x2b2737,layer.plaster,.95);
const flat:Plane={o:[0,0,0],tx:1,tz:0,nx:0,nz:1};

export function noren(b:Builder,p:Plane,x:number,top:number,name:string,tenant:Tenant|undefined,colour:number,variant:number){
  const text=norenWord(name,tenant),spans=[...text];
  const {o,tx,tz,nx,nz}=p;
  const fabric=look(colour,layer.plaster,.95);
  const ink=colour===0xb9a27a?indigo:cream;
  const poleY=Math.min(2.595,top-.054),ceiling=poleY-.061;
  const bottom=Math.max(1.765,ceiling-(.433+.044*(variant%4)));
  const band=ceiling-bottom, pitch=1.065/spans.length, w=pitch-.013;
  const box=(u:number,U:number,v:number,V:number,d:number,D:number,m:typeof iron,bevel=0)=>
    b.slab(o,tx,tz,x+u,x+U,v,V,d,D,m,{bevel});
  const pt=(u:number,v:number,z:number):V3=>[o[0]+tx*(x+u)+nx*z,o[1]+v,o[2]+tz*(x+u)+nz*z];
  // Brackets reach right back to the door reveals. Each panel has its
  // own sleeve above the stitched hems, with the wood showing in between.
  box(-.591,.591,poleY-.014,poleY+.014,.088,.116,pole,.008);
  for(const d of [-1,1]){
    const u=d*.474;
    box(u-.019,u+.019,poleY-.076,poleY+.019,-.209,.001,iron,.004);
    box(u-.013,u+.013,poleY-.025,poleY-.006,-.003,.117,iron,.004);
    box(d*.58-.011,d*.58+.011,poleY-.017,poleY+.017,.085,.119,iron,.005);
  }
  for(let i=0;i<spans.length;i++){
    const mid=(i+.5-spans.length*.5)*pitch, phase=variant*1.35+i*2.38;
    const left=mid-w/2,foot=bottom+.006*Math.cos(phase), y=(ceiling+foot)/2;
    const N=w>.4?9:6, step=w/N;
    for(const k of [-1,1]){
      const a=mid+k*w*.336;
      box(a-.029,a+.029,ceiling-.015,poleY+.019,.08,.125,fabric,.006);
    }
    const sample=(k:number)=>.104+.0105*Math.sin(k*1.68+phase)+.008*Math.cos(k*.8+phase);
    const letters=new Builder(0,0);
    const size=Math.min(w*.78,band*.61,.275);
    write(letters,flat,spans[i],mid,y-.003,size,size,{font:variant%2?5:6,look:ink,raise:0});
    const coords:Point[]=[];
    for(let t=0;t<letters.pos.length;t+=3)coords.push([letters.pos[t],letters.pos[t+1]]);
    for(let j=0;j<N;j++){
      const a=left+step*j,c=a+step,z=sample(j),slope=(sample(j+1)-z)/step;
      const norm=Math.sqrt(1+slope*slope),normal:V3=[(nx-tx*slope)/norm,0,(nz-tz*slope)/norm];
      const at=(u:number,v:number,offset=0)=>pt(u,v,z+(u-a)*slope+offset);
      const strip=(h:number,H:number,m:typeof iron,d:number)=>
        b.quad(at(a,h,d),at(c,h,d),at(c,H,d),at(a,H,d),m);
      strip(foot,ceiling,fabric,0);
      strip(foot+.012,foot+.016,ink,.0021);
      if(variant%3!==1)strip(foot+.022,foot+.029,ink,.0021);
      strip(ceiling-.012,ceiling-.008,ink,.0021);
      const index=letters.idx;
      const vertex=(q:Point)=>b.vertex(...at(q[0],q[1],.0028),...normal,ink);
      for(let t=0;t<index.length;t+=3){
        const A=coords[index[t]],B=coords[index[t+1]],C=coords[index[t+2]];
        if(Math.max(A[0],B[0],C[0])<=a || Math.min(A[0],B[0],C[0])>=c)continue;
        const poly=trim(trim([A,B,C],a,1),c,-1);
        if(poly.length<3)continue;
        const vs=poly.map(vertex);
        for(let k=2;k<vs.length;k++)b.tri(vs[0],vs[k-1],vs[k]);
      }
    }
  }
}
