import { CELL,LOT,WALK,Dice,type City } from "./data.ts";
import { sampleSurface } from "../streets/footing.ts";
import { handcart,truck,tyres,type Shipment } from "./handcart.ts";
import { inApproach } from "./thresholds.ts";
import type { Plane } from "./text.ts";
import type { Trade } from "./interior.ts";
import type { Tenant } from "./tenants.ts";
import type { Builder,Placed } from "./build.ts";
import type { Delivery } from "../../src/street-format.ts";

type Order={x:number;z:number;y:number;turn:number;kind:Shipment;seed:number;space:number};
const delivery=new WeakMap<Builder,Order[][]>();

export function cargo(trade:Trade,name:string,tenant?:Tenant):Shipment|undefined {
  if(tenant==="vacant"||tenant==="basement")return;
  const s=name.normalize("NFKC");
  if(trade==="food"){
    if(tenant==="sushi"||tenant==="broil"||/寿司|すし|鮨|海鮮|鮮魚|魚介|焼肉|精肉|焼き肉/.test(s))return "chilled";
    if(/居酒|酒場|立飲|立ち飲|ビール|酒処|やきとり|焼鳥|バー|\bPUB\b|\bBAR\b/i.test(s))return "drinks";
    if(tenant==="coffee"||/喫茶|コーヒー|珈琲|カフェ|COFFEE|\bCAF[EÉ]\b/i.test(s))return "parcels";
  }
  if(trade==="books" || tenant==="care" || tenant==="bakery")return "parcels";
  if(trade==="goods"){
    if(/酒店|酒屋|ハイボール/.test(s))return "drinks";
    if(/鮮魚|さかな|水産/.test(s))return "chilled";
    if(/食料|薬店|薬局|マート|薬品|雑貨|スーパー|ストア|コンビニ|DRUG|MART|MARKET|BOOK|ファミリーマート|ローソン|セブン-?イレブン/i.test(s))
      return "parcels";
  }
}

/** Keep just a request during facade generation. Street fixtures and door
 * clearances are authoritative and will not be available until later. */
export function receiving(b:Builder,p:Plane,l:number,r:number,door:[number,number],kind:Shipment){
  const draw=new Dice(p.o[0],p.o[2],l,1229);
  if(!draw.chance(.52))return;
  const seed=draw.int(720),{w}=truck[kind];
  const half=w*.5+.053;
  const ends:[[number,number],[number,number]]=[[l+.117,door[0]-.253],[door[1]+.253,r-.117]];
  const positions:Order[]=[];
  for(const [a,c] of ends.sort((o,q)=>(q[1]-q[0])-(o[1]-o[0]))){
    if(c-a<half*2)continue;
    const near=a<door[0]?a+half:c-half,far=a<door[0]?c-half:a+half;
    const list=[near,far,(near+far)/2];
    const angle=draw.range(-.065,.065);
    for(let i=0;i<list.length;i++){
      const u=list[i],d=.6+.052*i;
      if(list.slice(0,i).some(v=>Math.abs(v-u)<.142))continue;
      positions.push({x:p.o[0]+u*p.tx+d*p.nx-b.ox,z:p.o[2]+u*p.tz+d*p.nz-b.oz,y:p.o[1],
        turn:Math.atan2(p.nx,p.nz)+angle,kind,seed,space:half});
    }
  }
  if(!positions.length)return;
  if(!delivery.has(b))delivery.set(b,[]);
  delivery.get(b)!.push(positions);
}
const hazards=/^(?:car\.|prop\.|foot\.|in\.(?:rack|gondola|stand|wagon|covers)|leaf\.(?:trunk|tree|mound)|road\.(?:mast|guard|post|pole|stonepost|light|lamp|chain|bollard|cabinet|signal|pedsignal|tree|meter)|shop\.case)/;
const door=/^door\.(?:service|auto|steel)$/;
type Bounds=(piece:string)=>readonly number[];
type Ground=Pick<City,"ground"|"kindAt"|"buildingAt"|"onRoad">;
type Space={index:number;near:number;x:number;z:number};
function position(o:Order,u:number,d:number) {
  const c=Math.cos(o.turn),s=Math.sin(o.turn);
  return {x:o.x+u*c+d*s,z:o.z-u*s+d*c};
}

export function orderClear(b:Builder,city:Ground,o:Order,fixtures:Placed[],box:Bounds){
  const h=o.space,deep=.326,reserve=1.43;
  const c=Math.cos(o.turn),s=Math.sin(o.turn);
  // The deck, its corners, and the outside edge of a pedestrian strip.
  for(const depth of [-deep,0,deep,deep+.52,deep+1.01,deep+reserve]){
    for(const x of [-h,0,h]){
      const {x:u,z:v}=position(o,x,depth),X=b.ox+u,Z=b.oz+v,k=city.kindAt(X,Z);
      if(!(k===WALK||k===LOT) || city.buildingAt(X,Z) || (k===LOT&&city.onRoad(X,Z)))return false;
      if(u<.04 || u>CELL-.04 || v<.04 || v>CELL-.04)return false;
    }
  }
  // The new load never moves an earlier street object. A bike can be
  // diagonal to the frontage so project both extents onto the cart axes.
  for(const item of fixtures){
    if(Math.abs(item.x-o.x)>5||Math.abs(item.z-o.z)>5||Math.abs(item.y-o.y)>1.17)continue;
    if(door.test(item.piece)){
      if(inApproach({...o,y:item.y},item,h,deep,o.turn))return false;
      continue;
    }
    const [x,z,X,Z]=box(item.piece);
    const C=Math.cos(item.turn),S=Math.sin(item.turn),a=(x+X)*item.sx*.5,w=(z+Z)*item.sz*.5;
    const dx=item.x-o.x+a*C+w*S,dz=item.z-o.z-a*S+w*C;
    const u=c*dx-s*dz,d=s*dx+c*dz;
    const q=Math.abs(c*C+s*S),t=Math.abs(s*C-c*S);
    const U=(X-x)*.5*Math.abs(item.sx),D=(Z-z)*.5*Math.abs(item.sz);
    const half=q*U+t*D,depth=q*D+t*U;
    if(Math.abs(u)<h+half+.123&&d+depth> -deep-.094&&d-depth<deep+reserve)return false;
  }
  for(const [x,z,X,Z] of b.fences){
    const u=x-b.ox-o.x,v=z-b.oz-o.z,a=X-x,q=Z-z;
    const t=Math.max(0,Math.min(1,-(u*a+v*q)/Math.max(.0001,a*a+q*q)));
    if(Math.hypot(u+t*a,v+t*q)<h+.195)return false;
  }
  return true;
}

export function level(heights:number[]){
  if(heights.length!==4)return;
  // A missed surface leaves a hole. Array.every skips sparse entries.
  for(let i=0;i<4;i++)if(!Number.isFinite(heights[i]))return;
  if(Math.max(...heights)-Math.min(...heights)>.031)return;
  return heights.reduce((n,a)=>n+a,0)/4;
}
export function receive(b:Builder,city:City,box:Bounds,groundEnd:number):Delivery[]|undefined{
  const queue=delivery.get(b);
  if(!queue)return;
  delivery.delete(b);
  const fixtures=b.placed.filter(q=>hazards.test(q.piece)||door.test(q.piece));
  const stations:Space[]=[],heights:number[]=[];
  const batches=queue.map(options=>{
    return options.flatMap(o=>{
      if(!orderClear(b,city,o,fixtures,box))return [];
      const start=stations.length;
      for(const [a,d] of tyres(o.kind)){
        const p=position(o,a,d),x=p.x+b.ox,z=p.z+b.oz;
        stations.push({x,z,index:stations.length,near:city.ground(x,z)});
      }
      return [{o,start}];
    });
  });
  if(!stations.length)return;
  sampleSurface({pos:b.pos,idx:b.idx.slice(0,groundEnd),ox:b.ox,oz:b.oz},stations,heights);
  const loads:Delivery[]=[];
  for(const choices of batches)for(const {o,start} of choices){
    const wheel=heights.slice(start,start+4),y=level(wheel);
    if(y===undefined||Math.abs(y-o.y)>.32||loads.some(([x,z])=>Math.hypot(x-o.x,z-o.z)<8.5))continue;
    const c=Math.cos(o.turn),s=Math.sin(o.turn);
    handcart(b,{o:[o.x+b.ox,y,o.z+b.oz],tx:c,tz:-s,nx:s,nz:c},o.kind,o.seed,wheel);
    loads.push([o.x,o.z,y,o.turn,truck[o.kind].w,truck[o.kind].d]);
    break;
  }
  return loads.length?loads:undefined;
}
