import { INDOOR,layer,SIGN } from "../layers.ts";
import { cut,photo } from "../photos.ts";
import { look,type Builder } from "./build.ts";
import type { Plane } from "./text.ts";
import type { CafeLayout } from "./cafe-plan.ts";
import type { SalesArea,ShopWindow } from "./merchandise.ts";
import { counter,pedestal } from "./counter.ts";
import { mountSlips } from "./food-slips.ts";

const cypress=look(0xb6875c,layer.wood,.58),cedar=look(0x73442a,layer.wood,.55);
const oak=look(0x563624,layer.wood,.57),stain=look(0x382821,INDOOR,.63);
const paper=look(0xe6dac2,INDOOR,.76),brass=look(0xb5915c,layer.metal,.4,.61);

// Panelling protects the plaster from chair backs, beginning beyond
// any doorway. Centre a modest print over the closest seated party.
// A standing counter gets daily slips clipped to a rail instead.
export function diningWall(b:Builder,p:Plane,area:SalesArea,window:ShopWindow,h:number,
                           layout:CafeLayout,kind:string,seed:number){
  if(area.depth<2.07||h<2.138||kind==="burgers")return;
  const bar=kind==="pub"||kind==="standing", sushi=kind==="sushi";
  const pale=sushi||kind==="diner",finish=pale?cypress:bar?oak:cedar;
  const cap=pale?cedar:bar?cedar:oak;
  for(const sign of [-1,1]){
    const x=sign<0?area.left:area.right;
    const door=window.passage;
    const close=door && (sign<0?door[0]-x:x-door[1])<.076;
    const start=close?1.44:.324, end=area.depth-.236,len=end-start;
    if(len<.46)continue;
    const plane=pedestal(p,x,0,-start,-sign*Math.PI*.5);
    const {pt,box,panel}=counter(b,plane);
    const a=sign<0?0:-len,c=sign<0?len:0;
    const y=kind==="standing"?1.158:bar?.984:.886;
    const side=layout.units.filter(t=>t.kind==="booth"||t.kind==="rail")
      .sort((t,r)=>(Math.abs(t.x-x)-Math.abs(r.x-x))+.36*(t.depth-r.depth))[0];
    const u=Math.max(a+.446,Math.min(c-.446,-sign*((side?.depth??(start+1.247))-start)));
    const menu=bar&&!window.surveyed && sign===((seed%2===0)?1:-1);
    box(a,c,.018,y,.004,.013,finish);
    box(a,c,.047,.114,.011,.024,cap);
    box(a,c,y-.014,y+.032,.012,.033,cap);
    const n=Math.max(1,Math.round(len/(pale?.486:.314)));
    for(let i=0;i<n;i++){
      const r=a+len*(i+.5)/n;
      box(r-.009,r+.009,.113,y-.004,.011,.022,cap);
    }
    if(len<.932)continue;
    if(menu){
      const top=Math.min(1.71,h-.49)+.371;
      box(u-.413,u+.413,top-.034,top+.018,.004,.031,oak);
      for(let i=-3;i<=3;i++){
        const k=u+i*.12;
        box(k-.009,k+.009,top-.035,top-.006,.036,.044,brass);
      }
    }else if(side || sign!==(seed%2?1:-1)){
      const art=photo((pale?["redfuji","rainbridge","bamboo"]:bar?["rainbridge","maple","wave"]:
        ["fuji","alps","kinkaku","cherry"])[(seed+(sign<0?1:0))%(pale||bar?3:4)]);
      const w=art.aspect<1?.529:.746,H=art.aspect<1?.732:.524,v=1.574;
      box(u-w*.5,u+w*.5,v-H*.5,v+H*.5,.008,.042,stain,.003);
      panel(u,v,w-.033,H-.033,.044,paper);
      const r=(w-.098)/2,t=(H-.11)/2;
      b.quad(pt(u-r,v-t,.046),pt(u+r,v-t,.046),pt(u+r,v+t,.046),pt(u-r,v+t,.046),
        look(0xffffff,SIGN,.72,.025),art.layer,cut(art,r/t));
    }
    if(menu)mountSlips(b,window.name,h,.841,(x,y)=>pt(u+x,y,.034),true);
  }
}
