// Restaurants identified by their street sign. The front counter holds
// samples and the narrow strip between two doors is a recessed till.
import { EMISSIVE, INDOOR, layer } from "../layers.ts";
import { look,type Builder } from "./build.ts";
import { counter,aluminium,card,lacquer,caseBlack } from "./counter.ts";
import { windowBays,type SalesArea,type ShopWindow } from "./merchandise.ts";
import { menuLabel } from "../shop-cards.ts";
import { sample,type Cuisine } from "./samples.ts";
import { write,type Plane } from "./text.ts";
import { Dice } from "./data.ts";

const hinoki=look(0xb37949,layer.wood,.49), darkWood=look(0x603521,layer.wood,.56);
const bone=look(0xf5e4c4,INDOOR,.58), seal=look(0x272327,INDOOR,.41), red=look(0x952416,INDOOR,.42);
const led=look(0xffedcf,EMISSIVE,.43,.63),indicator=look(0x72d098,EMISSIVE,.38,.37);
const rail=look(0xe1bc75,layer.metal,.43,.38);
const dishes={ramen:"らーめん",broil:"炭火焼鳥",pasta:"パスタ"};
const inks={ramen:red,broil:caseBlack,pasta:look(0x2c5346,INDOOR,.52)};

type Site={l:number;r:number};
export function fitDisplay(area:SalesArea,window:ShopWindow,kind:Cuisine){
  const bays=windowBays(area,window.passage,.127);
  const counters:Site[]=[];
  let machine:Site | undefined;
  for(let [l,r] of bays){
    if(kind==="ramen" && !machine && r-l>=.69 && area.depth>=1.44 && window.passage){
      const span=Math.min(.672,r-l);
      machine={l,r:l+span};l+=span+.039;
    }
    const width=Math.min(1.25,r-l);
    if(width<.39)continue;
    // The turn into an entry must clear even the rack's outer rail.
    const x=window.passage && window.passage[0]>r?r-width:l;
    counters.push({l:x,r:x+width});
  }
  return {machine,counters};
}

function vending(b:Builder,p:Plane,site:Site,h:number){
  const {l,r}=site,x=(l+r)/2,{box,panel,round,pt}=counter(b,p);
  const top=Math.min(h-.17,1.87);
  box(l+.02,r-.02,0,.132,-1.046,-.587,seal);
  box(l,r,.121,top,-1.103,-.538,aluminium,.012);
  box(l+.024,r-.021,.196,.777,-.55,-.532,lacquer);
  panel(x,.29,r-l-.135,.01,-.525,caseBlack);
  for(let i=0;i<6;i++)panel(l+.13,.348+i*.017,.13,.006,-.525,seal);
  // Banknote intake at the upper right, coin return below. The dark
  // aperture at waist level holds a paper ticket in a projecting tray.
  box(x+.056,r-.026,.983,1.167,-.542,-.499,seal);
  panel(x+.184,1.128,.199,.016,-.49,indicator);
  panel(x+.184,1.058,.186,.028,-.488,aluminium);
  round(x+.207,.904,-.535,-.507,.043,.038,caseBlack,rail);
  box(l+.034,x-.029,.83,1.135,-.538,-.514,caseBlack);
  panel(x-.164,1.058,.207,.099,-.508,led,"ticket");
  panel(x-.165,.962,.115,.052,-.507,seal,"pickup");
  panel(x-.165,.895,.174,.033,-.508,aluminium);
  box(l+.067,x-.045,.832,.855,-.518,-.436,aluminium);
  panel(x-.167,.861,.086,.025,-.441,card);
  const width=r-l-.05,level=1.196,pitch=width/5,step=(top-.025-level)/5;
  box(l+.021,r-.021,level-.012,top-.017,-.54,-.493,seal);
  for(let j=0;j<5;j++)for(let i=0;i<5;i++){
    const u=l+.025+pitch*(i+.5),y=level+step*(j+.5);
    panel(u,y+.002,pitch-.01,step-.012,-.484,card,`switch${j*5+i}`);
    box(u-.036,u+.036,y-.049,y-.033,-.495,-.468,(i*5+j)%9===2?red:indicator);
  }
  if(top+.16<h){
    box(l+.04,r-.04,top,top+.145,-.781,-.562,hinoki);
    write(b,{...p,o:pt(0,0,-.556)},"食券",x,top+.073,.42,.109,{font:3,look:seal,raise:.003});
  }
}

function shelf(b:Builder,p:Plane,area:SalesArea,site:Site,kind:Cuisine,h:number,start:number){
  const {l,r}=site,x=(l+r)/2,w=r-l,{box,panel,pt}=counter(b,p);
  const count=Math.max(1,Math.min(3,Math.floor((w-.026)/.315)));
  const front=-.357,back=-Math.min(.847,area.depth-.044),middle=(front+back)/2;
  const finish=kind==="pasta"?hinoki:darkWood,ink=inks[kind];
  box(l+.025,r-.025,0,.088,back,front-.024,caseBlack);
  box(l,r,.08,.69,back,front,finish,.007);
  box(l,r,.67,.7,back,front+.01,rail,.003);
  for(const s of [l+.015,r-.015])box(s-.015,s+.015,.67,1.484,front-.038,front,rail);
  box(l,r,.68,1.484,back,back+.023,seal);
  for(let j=0;j<2;j++){
    const y=.701+j*.347;
    box(l,r,y-.018,y,back,front,bone);
    box(l,r,y-.014,y+.024,front-.022,front+.008,ink);
    box(l+.016,r-.016,y+.316,y+.33,front-.08,front-.062,led);
    for(let i=0;i<count;i++){
      const u=l+(i+.5)*w/count,tilt=kind==="ramen"?.038:.057;
      box(u-.057,u+.057,y,y+tilt,middle-.057,middle+.049,caseBlack);
      sample(b,p,u,y+tilt,middle-.023,kind,start+i+j*count);
      panel(u,y+.005,.147,.049,front+.011,card,menuLabel(kind,start+i+j*count));
    }
  }
  box(l,r,1.38,1.516,back,front,ink,.007);
  write(b,{...p,o:pt(0,0,front+.003)},dishes[kind],x,1.447,w*.84,.094,{font:2,look:bone,raise:.003});
  if(w>=.47 && h>=2.38){
    const half=Math.min(w*.41,.207),y=1.90,z=back+.062;
    box(x-half,x+half,y-1.5*half,y+1.5*half,z-.04,z,ink);
    panel(x,y,half*2-.01,3*half-.01,z+.003,card,kind);
    for(const a of [-1,1]) {
      const u=x+a*half*.721;
      box(u-.004,u+.004,y+1.5*half,h,z-.034,z-.021,aluminium);
    }
  }
}

export function restaurant(b:Builder,p:Plane,area:SalesArea,h:number,window:ShopWindow,kind:Cuisine){
  const {left,right,depth}=area,{machine,counters}=fitDisplay(area,window,kind);
  const {box,panel,pt}=counter(b,p);
  const d=new Dice(p.o[0],p.o[2],left,614), W=right-left;
  b.inside(()=>{
    // The return behind a shallow window is only 43 cm deep.
    if(depth>1.34){
      const n=Math.ceil(W/.112),pitch=W/n,z=.033-depth;
      box(left+.015,right-.015,0,h-.045,z-.02,z,darkWood);
      const slats=[0x935027,0xad6e39,0xaf7646,0x88522f,0x8b542d].map(c=>look(c,layer.wood,.48));
      for(let i=0;i<n;i++){
        const x=left+(i+.5)*pitch;
        box(x-pitch*.477,x+pitch*.477,.06,h-.064,z,z+.016,d.pick(slats));
      }
      const C=(left+right)/2, width=Math.min(W-.24,2.18);
      if(width>.49){
        box(C-width/2,C+width/2,1.39,1.764,z+.019,z+.069,kind==="ramen"?hinoki:inks[kind]);
        write(b,{...p,o:pt(0,0,z+.076)},dishes[kind],C,1.58,width-.124,.262,{font:3,look:kind==="ramen"?seal:bone,raise:.008});
      }
      if(depth>=1.78){
        const front=z+.36;
        box(left+.04,right-.04,0,.942,z+.028,front-.04,darkWood);
        box(left+.025,right-.025,.94,.988,z+.026,front,hinoki,.009);
        for(let i=0;i<Math.floor(W/1.18);i++){
          const x=left+.4+i*1.18;
          box(x-.105,x+.105,.988,1.011,z+.083,z+.273,seal);
          for(let k=0;k<3;k++){
            const u=x-.063+.065*k,cap=k===0?1.161:1.123;
            box(u-.024,u+.024,1.01,cap,z+.162,z+.211,[seal,red,bone][k]);
            box(u-.016,u+.016,cap,cap+.013,z+.159,z+.215,caseBlack);
          }
        }
      }
    }
    if(machine)vending(b,p,machine,h);
    counters.forEach((bay,n)=>shelf(b,p,area,bay,kind,h,n*3));
    // Each additional table sits behind the display, never blocking
    // the clear 90 cm approach through an automatic or manual doorway.
    if(depth>2.93)for(const [l,r] of windowBays(area,window.passage,.24)){
      if(r-l<.93)continue;
      const x=(l+r)*.5;
      box(x-.23,x+.23,0,.037,-2.114,-1.65,caseBlack);
      box(x-.052,x+.052,.03,.72,-1.934,-1.836,aluminium);
      box(x-.422,x+.422,.72,.767,-2.211,-1.553,hinoki,.013);
      for(const side of [-1,1]){
        const z=-1.885+side*.462;
        box(x-.144,x+.144,0,.426,z-.144,z+.144,darkWood);
        box(x-.19,x+.19,.404,.464,z-.185,z+.185,red,.011);
      }
      panel(x,.838,.24,.14,-1.67,card,kind);
      box(x-.127,x+.127,.768,.913,-1.703,-1.675,caseBlack);
    }
  });
}
