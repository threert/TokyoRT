import type {CafeUnit} from "./cafe-plan.ts";
import type {CafeFittings} from "./cafe-fittings.ts";
import {namePosition,type WindowPanes} from "./studio-plan.ts";

/** A pastry case is seen through the shop's real glazing. The price
 * cards sit on the shelf edge, not on the street side of the glass. */
type Stock="pastry"|"roast"|"set";
export function cakeCase(f:CafeFittings,u:CafeUnit,seed:number,panes:WindowPanes|undefined,primary=true,surveyed=false) {
  const {box,words,panel,cake,bag,casework,metal,cream,wood,cloth,old,black,light}=f;
  const {x,width:w,length:d}=u,z=-u.depth,front=z+d*.5,back=z-d*.5;
  const low=d<.25,top=low?1.54:1.44;
  const stock:Stock=low||!primary&&seed%3!==0 ? "roast" : primary?"pastry":"set";
  box(x,0,z,w-.09,.116,d-.073,black);
  box(x,.098,z,w-.014,.614,d-.025,wood,.005);
  box(x,.107,front-.016,w-.069,.566,.032,casework);
  for(let s of [-1,1]){
    box(x+s*(w/2-.023),.704,z,.046,top-.704,d,casework);
    box(x+s*(w/2-.027),.714,front-.006,.012,top-.724,.012,metal);
  }
  box(x,.651,z,w,.062,d,metal);
  box(x,.705,back+.019,w-.07,top-.71,.032,stock==="pastry"||old?f.charcoal:f.green);
  box(x,top,z,w,.055,d,casework,.005);
  box(x,top-.017,front-.062,w-.109,.018,.081,light);
  box(x,.082,front-.016,w-.043,.019,.019,metal);
  const length=Math.min(w-.1,1.36);
  if(length>.52 && primary){
    const label=namePosition(x-w/2+.065,x+w/2-.065,length*.79,x,panes);
    panel(label,.474,length*.83,.244,front+.004,cloth);
    words(old?"自家焙煎":"COFFEE",label,.489,front+.008,length*.76,.137,cream);
  }
  for(let k=0;k<2;k++){
    const y=k?(low?1.119:1.062):.718;
    box(x,y,z,w-.079,.031,d-.029,old?wood:f.cream);
    box(x,y+.03,front-.018,w-.088,.006,.021,metal);
    if(k)box(x,y-.013,front-.072,w-.119,.012,.042,light);
    const canBake=stock!=="roast";
    const n=Math.min(canBake?5:7,Math.max(1,Math.floor((w-.12)/(canBake?.315:.205))));
    const v=(w-.106)/n;
    for(let i=0;i<n;i++){
      const centre=x+(i-(n-1)*.5)*v;
      const flavour=(Math.floor(i/2)+k+seed)%3;
      const cup=stock==="set" && ((i+k)%2===1);
      if(canBake){
        const pair=d>.456&&i%2===0;
        if(cup)f.cup(centre,y+.031,z+(pair?.097:0),2);
        else cake(centre,y+.031,z+(pair?.097:0),flavour);
        if(pair)cake(centre,y+.031,z-.097,flavour);
      }else if(i>n-3 && !k || i===0 && k && seed%2){
        const r=Math.min(.078,(d-.092)/2),height=.201+(i%2)*.056;
        f.turned(centre,y+.031,z,r,height,f.brew,r,10);
        f.turned(centre,y+.031+height,z,r+.006,.018,f.brass,r+.006,10);
        f.turned(centre,y+.049+height,z,.022,.013,f.brass);
        panel(centre,y+.136,.076,.085,z+r+.002,cream);
        panel(centre,y+.143,.049,.019,z+r+.004,cloth);
      }else bag(centre,y+.031,z+.003,(seed+Math.floor(i/3)+k)%4);
      if(v<.15||i%2===1)continue;
      box(centre,y-.023,front+.002,.156,.099,.012,cream);
      panel(centre,y-.055,.121,.009,front+.009,cloth);
      // Only type big enough to read from the pavement becomes geometry.
      const cost=stock==="set"?"880":canBake?["480","390","450"][flavour]:(k?"980":"1280");
      if(surveyed){
        panel(centre,y+.004,.093,.011,front+.012,black);
        panel(centre,y-.021,.049,.007,front+.012,black);
      }else words(cost,centre,y-.009,front+.011,.122,.051,black);
    }
  }
  if(primary&&!low&&w>.81){
    const title=namePosition(x-w/2+.045,x+w/2-.045,.564,x,panes);
    box(title,top+.055,z,.611,.201,.041,metal,.003);
    panel(title,top+.158,.588,.181,z+.022,black);
    words(old?"ケーキセット":"CAKE SET",title,top+.158,z+.027,.532,.084,light);
  }
}
