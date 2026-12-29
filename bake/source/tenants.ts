// Recover a sign's ground-floor business from the same OSM extract as
// the city compiler. Keep the original binary tiles and all signs intact.
// node --max-old-space-size=9000 bake/source/tenants.ts map.osm.pbf dir1 dir2 ...
import { existsSync, readdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { makeProjection } from "../../engine/tools/city/shared/geo.js";
import { decodeTile } from "../city/tileformat.js";
import { groundFascia } from "../city/shop-signs.ts";
import { read,type Tags } from "./pbf.ts";
import type { Tile } from "../city/data.ts";
import { matchTenant, fullCaption, tagTenant, type Occupant, type Observation, type Register } from "../city/tenants.ts";

const [file,...folders]=process.argv.slice(2);
if(!file || !folders.length)throw Error("Expected a PBF file and at least one source tile directory");
const origins=folders.map(folder=>{
  if(existsSync(join(folder,"..","..","streets.json")))throw Error("Build the register before installation");
  const {lon,lat}=JSON.parse(readFileSync(join(folder,"manifest.json"),"utf8")).origin;
  return {lon,lat};
});
const {lon,lat}=origins[0];
if(!isFinite(lon)||!isFinite(lat)||origins.some(o=>o.lon!==lon||o.lat!==lat))throw Error("Different projections");
const {project}=makeProjection(lon,lat),map=new Map<string,Observation[]>();
function catalogue(){
  const {lats,lons,tagged,ways,relations,find}=read(file);
  function add(refs:number[],t?:Tags){
    if(!t?.name)return;
    const kind=tagTenant(t);
    if(!kind)return;
    // Bounding box centre, as in extract.ts. Floor references outside
    // street level can match the same name as a separate shop downstairs.
    let l=Infinity,r=-Infinity,a=Infinity,b=-Infinity;
    for(const id of refs){
      const i=find(id);if(i<0)continue;
      l=Math.min(l,lons[i]);r=Math.max(r,lons[i]);
      a=Math.min(a,lats[i]);b=Math.max(b,lats[i]);
    }
    if(!Number.isFinite(l))return;
    const [x,z]=project(+((l+r)*.5).toFixed(7),+((a+b)*.5).toFixed(7));
    // The compiler clips the label to 15 UTF-16 units and an ellipsis.
    const name=t.name.length>16?t.name.slice(0,15)+"…":t.name;
    let list=map.get(name);
    if(!list)map.set(name,list=[]);
    list.push({x,z,kind,floor:t.level,name:t.name});
  }
  for(const [id,t]of tagged)if(t.name)add([id],t);
  for(const w of ways.values())if(w.tags?.name)add(w.refs,w.tags);
  for(const r of relations)if(r.tags?.name)
    add(r.members.filter(m=>m.type==="way").flatMap(m=>ways.get(m.ref)?.refs??[]),r.tags);
}
catalogue();
let total=0,hits=0;
for(const folder of folders){
  const names=readdirSync(folder).filter(f=>/^t_-?\d+_-?\d+\.bin$/.test(f)).sort();
  const tiles:Record<string,Occupant[]>={};
  let matched=0,all=0;
  for(const file of names){
    const b=readFileSync(join(folder,file));
    const {signs}=decodeTile(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)) as unknown as Tile;
    const entries:Occupant[]=[];
    for(const [index,s]of signs.entries()){
      if(!groundFascia(s))continue;
      all++;
      const kind=matchTenant(s,map.get(s.text));
      if(!kind)continue;
      const item:Occupant=[index,s.text,Math.round(s.x*10),Math.round(s.z*10),kind];
      const caption=fullCaption(s,kind,map.get(s.text));
      if(caption)item.push(caption);
      entries.push(item);
      matched++;
    }
    if(entries.length)tiles[file.slice(2,-4)]=entries;
  }
  const register:Register={attribution:"© OpenStreetMap contributors, ODbL",version:1,tiles};
  const to=join(folder,"tenants.json"),tmp=to+".tmp."+process.pid;
  writeFileSync(tmp,JSON.stringify(register));renameSync(tmp,to);
  total+=all;hits+=matched;
  console.log(folder,matched,all);
}
console.log("Matched ground-floor signs",hits,"of",total);
