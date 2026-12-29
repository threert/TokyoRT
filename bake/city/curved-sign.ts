// A line of lettering has a single advance across all the planes of
// a bent board. Changing the number of survey edges must not insert
// gaps inside a word. The backing and cap are swept by the shopfront.
import type {Builder,Look} from "./build.ts";
import type {Facet} from "./mass.ts";
import {write} from "./text.ts";
type Edge=Pick<Facet,"x"|"z"|"nx"|"nz"|"tx"|"tz"|"w">;
const join=(a:Edge,b:Edge,d:number)=>{
  const scale=d/Math.max(.5,1+a.nx*b.nx+a.nz*b.nz);
  return [scale*(a.nx+b.nx),scale*(a.nz+b.nz)];
};
export function curvedSign(b:Builder,edges:Edge[],caption:string,y:number,width:number,height:number,
                           offset:number,ink:Look,font=3,raise=.024){
  const length=edges.reduce((s,f)=>s+f.w,0);
  if(length<.5||!caption||height<=0)return;
  const first=b.pos.length;
  write(b,{o:[b.ox,y,b.oz],tx:1,tz:0,nx:0,nz:1},caption,0,0,Math.min(width,length-.15),height,{look:ink,font,raise});
  for(let i=first;i<b.pos.length;i+=3){
    let u=b.pos[i]+length*.5,j=0;
    while(j+1<edges.length&&u>edges[j].w)u-=edges[j++].w;
    const f=edges[j],d=offset+b.pos[i+2],t=u/f.w;
    const a=join(edges[j-1]??f,f,d),c=join(f,edges[j+1]??f,d);
    b.pos[i]=f.x-b.ox+f.tx*u+a[0]*(1-t)+c[0]*t;
    b.pos[i+2]=f.z-b.oz+f.tz*u+a[1]*(1-t)+c[1]*t;
    const x=b.nor[i],z=b.nor[i+2];
    b.nor[i]=f.tx*x+f.nx*z;
    b.nor[i+2]=f.tz*x+f.nz*z;
  }
}
