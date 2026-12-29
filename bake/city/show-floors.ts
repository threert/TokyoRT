// Continuous show windows on more than one floor. Place the track lights
// and the stock behind the transoms; dark spandrels hide the slabs. Tested
// per wall so a rear courtyard does not get a shop facing its neighbour.
import { EMISSIVE, INDOOR, layer } from "../layers.ts";
import { look,type Builder } from "./build.ts";
import type { Facet } from "./mass.ts";
import { Dice } from "./data.ts";
import { counter } from "./counter.ts";
import { curvedSign } from "./curved-sign.ts";
import type {fullStore} from "../../src/survey/shopfronts.ts";
type Store=NonNullable<ReturnType<typeof fullStore>>;
type Cut={u0:number;u1:number;y0:number;y1:number;depth:number;own?:boolean};
type Put=(piece:string,u:number,y:number,w:number,more?:Parameters<Builder["put"]>[5])=>void;
const metal=look(0x9b9ea2,layer.metal,.36,.62),seal=look(0x252a2e,layer.paint,.44);
const back=look(0x151921,INDOOR,.8),deck=look(0x2d3339,INDOOR,.62);
const wood=look(0x835739,layer.wood,.49),beam=look(0x484947,layer.paint,.43);
const track=look(0xffe8bc,EMISSIVE,.3,.48),cool=look(0xdaeaf4,EMISSIVE,.3,.34);

export function showFloors(b:Builder,f:Facet,base:number,put:Put,cuts:Cut[],store:Store){
  if(f.blind||f.outline||f.covered.length||f.street<.45||(!f.curved&&!f.prev?.curved&&!f.next?.curved))return false;
  const u0=.033,u1=f.w-.033,lo=base+.026,hi=f.y1-.188;
  if(u1-u0<1.24||hi-lo<3.41||lo<f.y0+.12||cuts.some(c=>c.y1>lo-.02))return false;
  const floors=Math.max(1,Math.round((hi-lo)/4.76)),H=(hi-lo)/floors;
  const cols=Math.max(1,Math.round((u1-u0)/1.68)),step=(u1-u0)/cols;
  const q=counter(b,{...f,o:[f.x,0,f.z]});
  const {box,panel}=q,rand=new Dice(f.x,f.z,941);
  const stripe=look(store.stripe,layer.paint,.38);
  cuts.push({u0,u1,y0:lo,y1:hi,depth:.08,own:true});
  // The stripe replaces one pane at the far end of the straight wing.
  const post=f.next?.curved&&!f.curved&&cols>=3;
  for(let k=0;k<floors;k++){
    const y=lo+k*H,top=y+H,beamY=y+.54;
    const light=k===0?track:cool;
    box(.005,f.w-.005,y-.032,beamY,-.179,.025,seal);
    box(.001,f.w-.001,beamY-.046,beamY+.03,-.137,.08,metal,.006);
    box(.002,f.w-.002,top-.086,top+.024,-.141,.104,metal,.005);
    box(.004,f.w-.004,y-.042,y+.006,-.09,.09,beam);
    // Return the ceiling and back wall well behind the outer glass.
    // Partitions follow the narrowing angle of the arc.
    const deep=f.curved?1.41:2.13;
    b.inside(()=>{
      box(-.013,f.w+.013,beamY-.06,top-.065,-deep-.06,-deep,back);
      box(-.023,f.w+.023,top-.158,top-.074,-deep-.05,-.069,deck);
      box(-.013,f.w+.013,beamY-.065,beamY+.018,-deep,-.09,deck);
      for(const x of [u0+.03,u1-.03])box(x-.031,x+.031,beamY,top-.132,-deep,-.174,seal);
    });
    for(let j=0;j<cols;j++){
      const a=u0+j*step,c=a+step,x=(a+c)*.5;
      if(post&&j===0){box(a,c,y,top,-.026,.043,stripe);continue;}
      put("glass.pane",x,(beamY+top)*.5,-.08,{sx:step+.016,sy:top-beamY,tint:k?0xd1dfe4:0xd8e2e5});
      b.inside(()=>{
        const l=a+.12,r=c-.12;
        const z=-deep+.065;
        // Timber stock wall and the ends of rails, visible below the
        // ceiling from across the intersection.
        box(l,r,beamY+.055,top-.82,z-.04,z,rand.chance(.37)?back:wood);
        const n=Math.max(1,Math.floor((r-l)/.255)),du=(r-l)/n;
        for(let row=0;row<4;row++){
          const v=beamY+.473+.381*row;
          if(v>top-1.08)break;
          box(l,r,v-.034,v,z,z+.238,metal);
          if(row===3)panel(x,v-.042,r-l,.011,z+.235,light);
          for(let t=0;t<n;t++){
            const u=l+du*(t+.5),m=look(rand.pick([0xa2492c,0x34353b,0x997557,0xc9c4b8,0x27344d]),INDOOR,.66);
            box(u-du*.41,u+du*.41,v,v+.112,z+.047,z+.212,m);
            if(rand.chance(.63))panel(u,v+.056,.073,.038,z+.215,metal);
          }
        }
        const z0=-.39;
        box(l-.026,r+.026,top-.26,top-.222,z0-.041,z0+.025,seal);
        for(let m=0;m<2;m++){
          const u=l+(r-l)*(.24+.54*m);
          box(u-.034,u+.034,top-.329,top-.244,z0-.054,z0+.037,beam);
          box(u-.077,u+.077,top-.441,top-.302,z0-.06,z0+.101,seal,.009);
          box(u-.063,u+.063,top-.454,top-.435,z0-.042,z0+.096,light);
        }
        box(l,r,top-.212,top-.196,-deep+.26,-deep+.344,light);
      });
    }
  }
  // These narrow metal covers stand proud of both the seal and the
  // spandrel. They cover the joint between two consecutive panels.
  for(let j=0;j<=cols;j++){
    const u=u0+step*j;
    box(u-.037,u+.037,lo-.04,hi+.045,-.145,.114,metal,.006);
    box(u-.017,u+.017,lo-.04,hi+.045,.106,.126,beam,.003);
  }
  return true;
}

/** The raised lines are on rails fixed to the uprights. Their measure
 * follows the corner, independent of where the opening below is. */
export function masthead(b:Builder,list:Facet[],base:number,store:Store){
  const high=Math.min(...list.map(f=>f.y1))-.35;
  if(list.length<3||high-base<7.1)return;
  const middle=base+(high-base)*.48,ink=look(store.ink,EMISSIVE,.39,.296);
  const lines=store.lettering.split("-"),sub=store.format.split(" ");
  if(lines.length!==2||sub.length!==2)return;
  const width=Math.min(3.02,list.reduce((s,f)=>s+f.w,0)*.51);
  const mark=look(store.stripe,layer.paint,.38);
  const scaled=Math.min((high-base)*.097,1.071);
  const mount=(v:number,w:number,h:number,m=seal)=>{
    let t=-list.reduce((s,f)=>s+f.w,0)*.5;
    for(const f of list){
      const a=Math.max(0,-w*.5-t),c=Math.min(f.w,w*.5-t);
      if(c-a>.032)b.slab([f.x,v,f.z],f.tx,f.tz,a,c,-h/2,h/2,.089,.204,m,{skip:"b",bevel:.005});
      t+=f.w;
    }
  };
  for(let i=0;i<2;i++){
    const y=middle+scaled*(1.48-i);
    mount(y,width,.119);
    curvedSign(b,list,lines[i],y,width,scaled*.985,.241,ink,1,.127);
    const v=middle-scaled*(.532+i*.547);
    mount(v,width*.927,.075);
    curvedSign(b,list,sub[i],v,width*.905,scaled*.481,.241,ink,3,.075);
  }
  mount(middle-.099*scaled,width+.05,.112,mark);
}
