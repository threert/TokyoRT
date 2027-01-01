import type { SalesArea } from "./merchandise.ts";
import { cafeFittings,type CafeFittings } from "./cafe-fittings.ts";

/** Small original prints framed above the dado. Their horizon, buildings
 * and evening sun use the colours already used by the shop. */
function print(f:CafeFittings,x:number,y:number,seed:number){
  const {box,panel,round,casework,metal,black,cream,paper,grain,plum,brass,green}=f;
  const dusk=seed%2===0;
  box(x,y-.383,.018,.57,.766,.035,casework,.005);
  panel(x,y,.538,.734,.036,metal);
  panel(x,y,.526,.724,.037,cream);
  panel(x,y+.016,.436,.613,.039,dusk?green:grain);
  round(x+(dusk?.056:-.041),y+.136,.04,.042,.1,.1,paper,dusk?paper:plum,14);
  for(let i=-3;i<=3;i++){
    const h=.052+Math.abs(Math.cos(i*18+seed))*.169,dx=x+i*.06;
    panel(dx,y+h*.5-.171,.061,h,.045,i%2?casework:black);
    if(h>.124)panel(dx-.008,y+h-.21,.016,.027,.046,brass);
  }
  panel(x,y-.182,.437,.016,.048,paper);
  panel(x,y-.234,.366,.011,.048,cream);
  panel(x,y-.326,.113,.008,.048,casework);
}

export function cafeWalls(f:CafeFittings,area:SalesArea,seed:number){
  const {p,b,pt,h,old}=f,D=area.depth;
  if(D<1.55||area.right-area.left<1.32||h<2.18)return;
  for(const sign of [1,-1]) {
    const a=sign>0?area.left:area.right;
    const w=cafeFittings(b,{o:pt(a,0,-.28),tx:-sign*p.nx,tz:-sign*p.nz,
      nx:sign*p.tx,nz:sign*p.tz},old?"kissaten":"coffee",h);
    const length=D-.314;
    w.box(sign*length*.5,.111,.008,length,.777,.015,w.wood);
    w.box(sign*length*.5,.87,.021,length,.053,.04,w.casework,.004);
    w.box(sign*length*.5,.918,.022,length,.007,.042,w.metal);
    if(old){
      const count=Math.max(2,Math.round(length/.54));
      for(let i=1;i<count;i++)
        w.box(sign*length*i/count,.12,.023,.025,.76,.017,w.top);
    }
    const edge=Math.min(length-.18,4.75),n=Math.min(5,Math.floor(edge/.856));
    for(let i=0;i<n;i++){
      const x=sign*(.086+edge*(i+.5)/n);
      if(i===0 && sign===-1){
        const y=Math.min(h-.34,1.895);
        w.round(x,y,.009,.052,.205,.194,w.casework,w.metal,18);
        w.round(x,y,.05,.055,.177,.177,w.cream,w.cloth,18);
        w.round(x+.083,y-.016,.056,.058,.043,.043,w.cream,w.cream,10);
        w.round(x+.083,y-.016,.058,.059,.028,.028,w.cloth,w.cloth,10);
        w.panel(x-.006,y-.014,.165,.093,.06,w.cream);
        w.panel(x-.006,y-.084,.204,.013,.06,w.cream);
        for(let u=-1;u<=1;u++)
          w.panel(x-.006+.049*u,y+.079,.011,.041,.06,w.paper);
      }else print(w,x,Math.min(h-.559,1.63),seed+i*7+sign);
    }
  }
}
