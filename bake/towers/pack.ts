import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildVirtualMesh,ready } from "@threert/three/virtual/build";
import { packMeshes } from "../../engine/packages/three/src/virtual/pack.ts";
import { towerMesh } from "./model.ts";
import { offices } from "./interiors.ts";
import type { Tower } from "./survey.ts";

export async function writeTowers(towers: Tower[], out: string) {
  if (!towers.length) throw new Error("No measured tower faces here");
  await ready;
  const interiors=offices();
  const {width,height,count}=interiors;
  let triangles=0;
  const meshes=towers.map(t=>{
    const g=towerMesh(t);
    triangles+=g.index.length/3;
    // Keep the razor-thin returns intact. The pipeline can still reject
    // whole meshlets by frustum, cone and depth. No floor-by-floor meshes.
    return buildVirtualMesh(g,{name:t.name,levels:0});
  });
  const {index,parts}=packMeshes("towers.bin",meshes,{
    version:1,width,height,count,origins:towers.map(t=>[t.x,t.z]),
    lights:towers.flatMap(t=>t.beacons?.map(b=>b.light)??[])
  });
  mkdirSync(out,{recursive:true});
  writeFileSync(join(out,"towers.bin"),Buffer.concat(parts));
  writeFileSync(join(out,"towers-rooms.bin"),interiors.data);
  writeFileSync(join(out,"towers.json"),JSON.stringify(index));
  console.log(JSON.stringify({towers:towers.length,triangles,faces:towers.reduce((a,b)=>a+b.faces.length,0),
    clusters:meshes.reduce((a,b)=>a+b.record.steps.at(-1)!.clusters,0),
    bytes:parts.reduce((a,b)=>a+b.length,interiors.data.length)}));
  return index;
}
