import * as THREE from "three/webgpu";
import { clamp, float, mix, select, texture, vec2 } from "three/tsl";
import { settingLight } from "./fixtures.ts";

// A missing optional texture should leave the normal kit usable.
export async function loadSettingLight(base:string) {
  const {size,file}=settingLight;
  try {
    const r=await fetch(base+"/"+file);
    if(!r.ok)return;
    const data=new Uint8Array(await r.arrayBuffer());
    if(data.byteLength!==size*size*4)return;
    const map=new THREE.DataTexture(data,size,size);
    map.minFilter=map.magFilter=THREE.LinearFilter;
    map.generateMipmaps=false;
    map.needsUpdate=true;
    return map;
  }catch{return;}
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N=any;
export function settingVisibility(map:THREE.DataTexture,p:N,counter:N,level:N){
  const {size,table:a,counter:b}=settingLight;
  const coord=(q:typeof a|typeof b):N=>{
    const u=clamp(p.xz.sub(vec2(q.x0,q.z0)).div(vec2(q.span,q.depth)),0,1);
    return u.mul(vec2(q.width-1,q.height-1)).add(vec2(.5,q.row+.5)).div(size);
  };
  const sample:N=texture(map,select(counter,coord(b),coord(a))).level(float(0)).toVar();
  const low:N=mix(sample.r,sample.g,clamp(level.div(4),0,1));
  return vec2(mix(low,sample.b,clamp(level.sub(4).div(8),0,1)),sample.a);
}
