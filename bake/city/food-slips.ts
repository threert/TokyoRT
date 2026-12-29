import { menuRow,menuTicket } from "../menu.ts";
import { SHEETS } from "../layers.ts";
import { pictured } from "../kit/interior.ts";
import type { Builder, V3 } from "./build.ts";

/** Printed, separated slips in an existing row of menu stock. On a
 * return wall read from the other end; a short return never crosses
 * the back wall. 'point' measures right from the centre of the row. */
export function foodSlips(b:Builder,name:string,h:number,span:number,point:(u:number,v:number)=>V3,reverse=false){
  b.inside(()=>mountSlips(b,name,h,span,point,reverse));
}
export function mountSlips(b:Builder,name:string,h:number,span:number,point:(u:number,v:number)=>V3,reverse=false){
  const count=Math.min(10,Math.floor(span/.12));
  if(count<2 || h<1.76)return;
  const row=menuRow(name),page=pictured(SHEETS.menus,0,.8);
  for(let j=0;j<count;j++){
    const column=reverse?11-j:j;
    const u=(j-count*.5)*.12+.012,v=Math.min(1.71,h-.49)+.008*Math.sin(j*7.4+row);
    b.quad(point(u,v),point(u+.095,v),point(u+.095,v+.36),point(u,v+.36),page,page.cavity,menuTicket(row,column));
  }
}
