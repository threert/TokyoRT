import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { open } from "node:fs/promises";
import { localRays } from "./close-shade.ts";
import type { FloorPixels } from "../../src/street-format.ts";
import { createDecoded, cutMesh, decodeStep, type MeshData, type PackIndex } from "@threert/three/virtual";
import { ranges } from "../streets/ranges.ts";
import { reduced } from "./far.ts";
import type { Placed } from "./build.ts";

export type CycleShells = Map<string,MeshData>;

/** Reuse the visible kit. The first streets format keeps a raw pack,
 * newer versions keep separate compressed pages. Load only the bicycle
 * steps. The city-wide distant cut is never replaced. */
export async function cycleShells(out: string) {
  const root=join(out,"..");
  const library: CycleShells=new Map();
  const file=join(out,"kit.json");
  if(!existsSync(file)) return library;
  const index=JSON.parse(readFileSync(file,"utf8")) as PackIndex;
  const items=index.meshes.filter(r=>/^prop\.bicycle\d*$/.test(r.name));
  if(!items.length) return library;
  const kit=existsSync(join(root,"kit.pages"))||existsSync(join(root,"kit-table.bin"))?
    await ranges(root,"kit"):undefined;
  const raw=kit?undefined:await open(join(out,"kit.bin"),"r");
  try {
    for (const r of items) {
      const d=createDecoded(r,r.steps.length);
      for (const [i,s] of r.steps.entries()) {
        const start=r.offset+s.offset;
        const bytes=kit?await kit.read(start,s.bytes):new Uint8Array(s.bytes);
        if (raw) {
          let at=0;
          while(at<bytes.length) {
            const {bytesRead}=await raw.read(bytes,at,bytes.length-at,start+at);
            if(!bytesRead)throw new Error("Missing wheel geometry in kit");
            at+=bytesRead;
          }
        }
        decodeStep(r,i,bytes,d);
      }
      const fine=cutMesh(d,.002);
      library.set(r.name,reduced(fine,.006,0,"bare"));
    }
  } finally { await kit?.close(); await raw?.close(); }
  return library;
}

export function includeCycles(placed:Placed[],shapes:CycleShells,close:Map<Placed,MeshData>){
  for(const p of placed){
    const part=shapes.get(p.piece);
    if(part)close.set(p,part);
  }
}

const rays=Array.from({length:80},(_,i)=>{
  const phi=i*2.399963229728653,r=Math.sqrt((i+.5)/80);
  return [Math.cos(phi)*r,Math.sqrt(1-r*r),Math.sin(phi)*r];
});

// Stationary bicycles only. Use the visibility immediately under the
// tyres and kickstand, where short runtime AO rays can miss thin steel.
// Distances beyond the width of a tyre are progressively less important.
function contact(m:MeshData) {
  if(!m.surf)return;
  const probe=localRays({pos:m.position,idx:m.index,surf:m.surf},0);
  if(!probe)return;
  const columns=233,rows=137,rgba=new Uint8Array(columns*rows*4);
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const x=(i-(columns-1)/2)*.011,z=(j-(rows-1)/2)*.011;
    const phase=6.2831853*((52.982*((.06711056*i+.00583715*j)%1))%1);
    const c=Math.cos(phase),s=Math.sin(phase);
    let area=0,short=0;
    for(const [a,b,d] of rays) {
      const hit=probe(x,.001,z,a*c-d*s,b,d*c+a*s,.46);
      area+=1-hit/.46;
      short+=Math.max(0,1-hit/.086);
    }
    const k=4*(j*columns+i);
    rgba[k]=Math.round(255*(1-area/rays.length));
    rgba[k+1]=Math.round(255*(1-short/rays.length));
    rgba[k+2]=rgba[k+3]=255;
  }
  return {columns,rows,rgba,width:(columns-1)*.011,depth:(rows-1)*.011};
}
const contacts=new WeakMap<MeshData,NonNullable<ReturnType<typeof contact>>>();
export function cycleContacts(close:Map<Placed,MeshData>,pages:FloorPixels[]){
  for (const [p,mesh] of close) {
    if(!p.piece.startsWith("prop.bicycle"))continue;
    let map=contacts.get(mesh);
    if(!map){
      map=contact(mesh);
      if(!map)continue;
      contacts.set(mesh,map);
    }
    const {width,depth,...texels}=map;
    const c=Math.cos(p.turn),s=Math.sin(p.turn);
    const ux=c*width*p.sx,uz=-s*width*p.sx,vx=s*depth*p.sz,vz=c*depth*p.sz;
    const [a,b]=p.slope??[0,0],du=a*ux+b*uz,dv=a*vx+b*vz;
    pages.push({ ...texels, grade:[du,dv], x:p.x-.5*(ux+vx),z:p.z-.5*(uz+vz),
      y:p.y-.5*(du+dv),ux,uz,vx,vz });
  }
}
