// A braked platform cart at a shop receiving stock. Doorways, people
// and collision tests use the same swept rectangle as the wheelbase.
import { layer,INDOOR } from "../layers.ts";
import { look,type Builder } from "./build.ts";
import { counter,pedestal } from "./counter.ts";
import {write,type Plane} from "./text.ts";

export type Shipment="drinks"|"parcels"|"chilled";
export const truck = {
  drinks: {piece:"prop.crates",scale:.93,dx:.012,dz:.003,w:.759,d:.576},
  parcels:{piece:"prop.cartons",scale:.776,dx:.243,dz:.036,w:.955,d:.548},
  chilled:{piece:undefined,w:.967,d:.551}
};
const steel=look(0x949a9c,layer.metal,.42,.64), bright=look(0xd3d1c2,layer.metal,.36,.59);
const rubber=look(0x24252a,layer.paint,.84),dark=look(0x414344,layer.metal,.56,.39);
const paper=look(0xf3ebda,INDOOR,.81),red=look(0xb5362a,layer.paint,.54);
const paint=[0x2f526a,0x245570,0x2c6657,0x984238,0x435968,0x473f38];
const pale=[0xb4352c,0xb0422e,0xddac2f,0x3c6276,0x2f694c];
export function tyres(kind:Shipment) {
  const {w,d}=truck[kind],a=w*.5-.093,q=d*.5-.079;
  return [[-a,-q],[-a,q],[a,-q],[a,q]];
}

// Closed bins ready to carry. The open and tipped boxes in the alley kit
// represent empties and cannot support another load on a moving platform.
export function coldStack(seed:number){
  const boxes:{x:number;z:number;y:number;w:number;d:number;h:number;label:number}[]=[];
  for(let col=0;col<2;col++){
    let y=.186;
    const n=col===0?3:1+(seed%2);
    for(let j=0;j<n;j++){
      const x=(col ? .221 : -.174)+Math.sin(seed+col*5+j*2)*.004;
      const z=Math.cos(seed+col*5+j*2)*.009;
      const h=col ? .177 : .155;
      boxes.push({x,y,z,w:.364,d:.422,h,label:(seed+col+j)%3});
      y+=h;
    }
  }
  return boxes;
}
/** Thermal label. Use packing marks and a lot number for this delivery.
 * The barcode already printed for the shoe displays carries a shoe size. */
function ticket(b:Builder,p:Plane,no:number,cold:boolean){
  const {panel}=counter(b,p);
  panel(0,0,.12,.062,0,paper);
  write(b,{...p,o:[p.o[0]+p.nx*.001,p.o[1],p.o[2]+p.nz*.001]},
    (cold?"冷蔵 ":"便 ")+String(no%900+100),0,.013,.105,.022,{font:3,look:dark,raise:0});
  let u=-.049;
  for(let i=0;i<19;i++){
    const w=.0015+.00115*((no+i*7+i*i)%3);
    panel(u+w/2,-.013,w,.017,.001,dark);
    u+=.0053;
  }
}
function perishable(b:Builder,p:Plane,seed:number){
  const foam=look(0xe1e5e5,layer.paint,.89),lid=look(0xf5f6f1,layer.paint,.86),joint=look(0x8a959a,layer.paint,.8);
  const band=[0x237bb4,0x277ea0,0x3f956f].map(q=>look(q,layer.paint,.43));
  const {box,panel}=counter(b,p);
  let n=0;
  for(const {x,y,z,w,d,h,label} of coldStack(seed)){
    const l=x-w*.5,r=x+w*.5,a=z-d*.5,q=z+d*.5,H=y+h,L=H-.029;
    box(l+.005,r-.005,y,L-.003,a+.005,q-.005,foam,.006);
    box(l+.008,r-.008,L-.003,L,a+.008,q-.008,joint,.001);
    box(l,r,L,H-.001,a,q,lid,.005);
    for(const mid of [x-.11,x+.11]){
      box(mid-.007,mid+.007,H-.001,H,a-.001,q+.001,band[label]);
      for(const t of [a-.001,q])box(mid-.007,mid+.007,y,H,t,t+.001,band[label]);
    }
    ticket(b,pedestal(p,x-.02,y+.072,q-.003,0),seed*7+n++,true);
    panel(x+.065,y+.069,.036,.047,q-.003,label===0?red:band[label]);
    // Paper consignment slip with a coloured tab, between the lid bands.
    box(x-.077,x+.074,H-.001,H,q-.194,q-.086,paper);
    box(x-.076,x-.059,H,H+.0002,q-.193,q-.087,band[label]);
    for(let j=0;j<4;j++)box(x-.044,x+.05-.017*(j%2),H,H+.0002,q-.112-j*.016,q-.108-j*.016,dark);
  }
}

export function handcart(b:Builder,p:Plane,kind:Shipment,seed:number,heights:number[]){
  const stock=truck[kind],{w,d}=stock;
  const a=-w*.5,c=w*.5,t=d*.5;
  const enamel=look(paint[seed%paint.length],layer.paint,.52);
  const {pt,box,panel}=counter(b,p);
  // Four separate ground contacts. Small unevenness is taken up in the
  // caster forks. A delivery site spanning a step was discarded earlier.
  for(const [i,[u,z]] of tyres(kind).entries()){
    const y=heights[i]-p.o[1]+.046;
    const {round}=counter(b,pedestal(p,u,y,z,0));
    // The visible rolling face is oriented across the short side.
    round(0,0,-.019,.019,.046,.046,rubber,rubber,12);
    const back=counter(b,pedestal(p,u,y,z,Math.PI));
    back.round(0,0,.019,.019,.046,.046,rubber,rubber,12);
    back.round(0,0,.019,.023,.032,.025,dark,steel,10);
    back.round(0,0,.028,.035,.006,.008,steel,bright,6);
    round(0,0,.019,.022,.032,.032,dark,steel,10);
    round(0,0,.022,.024,.017,.017,bright,dark,8);
    box(u-.038,u+.038,.098,.125,z-.036,z+.036,dark,.003);
    for(const side of [-1,1]){
      const Z=z+.027*side;
      box(u-.014,u+.014,y-.009,.111,Z-.004,Z+.004,steel,.002);
    }
    round(0,0,.028,.035,.006,.008,steel,bright,6);
    if(i===1){
      box(u-.07,u-.015,y+.019,y+.034,z-.037,z+.037,red,.003);
      for(let j=0;j<3;j++)box(u-.062+.013*j,u-.057+.013*j,y+.034,y+.037,z-.028,z+.028,dark);
    }
  }
  box(a+.012,c-.012,.115,.172,-t+.012,t-.012,enamel,.009);
  box(a,c,.139,.167,-t,t,rubber,.012);
  box(a+.022,c-.022,.164,.182,-t+.022,t-.022,steel,.005);
  for(let j=0;j<7;j++){
    const z=(j-3)*(d-.086)/7;
    box(a+.088,c-.042,.181,.186,z-.013,z+.013,dark);
  }
  // Folding crossbar, hinge plates, rubbed handle and a docket holder.
  const x=a+.056;
  for(const s of [-1,1]){
    const z=(t-.071)*s;
    box(x-.039,x+.061,.176,.257,z-.024,z+.024,steel,.004);
    box(x-.016,x+.016,.203,.899,z-.016,z+.016,bright,.006);
    box(x-.02,x+.02,.256,.326,z-.02,z+.02,enamel,.006);
    for(const h of [.227,.297]){
      const {round}=counter(b,pedestal(p,x,h,z,0));
      round(0,0,.019,.032,.012,.011,dark,steel,8);
    }
    box(x-.019,x+.019,.87,.911,z-.021,z+.021,steel,.006);
  }
  box(x-.014,x+.014,.422,.45,-t+.062,t-.062,steel,.004);
  box(x-.014,x+.014,.876,.905,-t+.069,t-.069,bright,.006);
  box(x-.021,x+.021,.869,.911,-.155,.155,rubber,.008);
  for(const z of [-.11,-.069,.084])box(x-.016,x+.016,.908,.912,z-.012,z+.011,dark);
  const clip=pedestal(p,x,0,0,-Math.PI/2),q=counter(b,clip);
  q.box(-.134,.134,.47,.704,.012,.025,enamel,.005);
  q.panel(0,.59,.221,.186,.027,paper);
  for(let j=0;j<4;j++)q.panel(-.016,.652-j*.017,.151-.019*(j%2),.004,.029,dark);
  ticket(b,pedestal(clip,.022,.545,.029,0),seed*7,kind==="chilled");
  q.box(-.036,.036,.674,.716,.026,.039,bright,.003);
  // The holder is fixed to a second crosspiece between the uprights.
  box(x-.015,x+.015,.607,.645,-t+.069,t-.069,steel,.002);
  panel(x+.181,.129,.107,.034,t-.009,paper);
  panel(x+.182,.13,.067,.011,t-.008,red);
  if(!stock.piece){perishable(b,p,seed);return;}
  const center=stock.dx*stock.scale,side=stock.dz*stock.scale;
  const origin=pt(.023-center,.186,-side);
  b.put(stock.piece,origin[0],origin[1],origin[2],Math.atan2(p.nx,p.nz),
    {s:stock.scale,tint:kind==="drinks"?pale[seed%pale.length]:0xffffff});
  if(kind==="drinks"){
    // A tension strap over the crate rims with a slide buckle.
    const strap=look(seed%2?0xd7a044:0x243744,layer.paint,.61);
    const e=.231,H=.186+.905*stock.scale;
    for(const z of [-e,e])box(.067,.094,.165,H+.009,z-.003,z+.003,strap);
    box(.067,.094,H+.003,H+.01,-e,e,strap);
    box(.055,.106,.541,.599,e-.005,e+.011,bright,.003);
    box(.061,.099,.55,.592,e+.009,e+.014,dark);
    box(.068,.093,.543,.579,e+.014,e+.017,strap);
  }
}
