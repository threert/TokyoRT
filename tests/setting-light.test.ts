import { test } from "node:test";
import assert from "node:assert/strict";
import { settingLight } from "../src/fixtures.ts";
import { loadSettingLight } from "../src/setting-light.ts";
import { makeSettingLight } from "../bake/city/setting-light.ts";

test("a saucer, the edge of the menu and both bottles screen the worktop under each mount",async()=>{
  const {size,table,counter}=settingLight;
  const data=makeSettingLight();
  assert.equal(data.byteLength,size*size*4);
  function sample(f:typeof table|typeof counter,x:number,z:number) {
    const i=Math.round((x-f.x0)/f.span*(f.width-1));
    const j=f.row+Math.round((z-f.z0)/f.depth*(f.height-1)),at=4*(i+size*j);
    return [...data.subarray(at,at+4)];
  }
  for(const f of [table,counter])assert.deepEqual(sample(f,0,0),[255,255,255,255]);
  for(const [x,z] of [[.08,.18],[.08,-.18],[-.18,-.13],[-.26,0],[-.19,.02]]){
    const [r,g,b,a]=sample(table,x,z);
    assert.equal(r+g+b,0);
    assert.ok(a<145);
  }
  for(const [x,z] of [[-.5,.08],[.25,.08],[-.28,.06],[.47,.06],[.62,-.05],[-.13,-.05]]){
    const [r,g,b,a]=sample(counter,x,z);
    assert.equal(r+g+b,0);
    assert.ok(a<180);
  }
  // The shadow extends further from the centre as the lamp moves lower.
  const v=sample(table,.08,.265);
  assert.ok(v[0]<v[2] && v[2]<255);
  assert.ok(sample(table,.08,.28)[3]>v[3]);
  const url="https://street.invalid/kit";
  const save=globalThis.fetch;
  try {
    globalThis.fetch=async u=>{
      assert.equal(u,url+"/"+settingLight.file);
      return new Response(data.buffer);
    };
    const map=await loadSettingLight(url);
    assert.ok(map);
    assert.equal(map.image.data?.byteLength,data.byteLength);
    assert.equal(map.generateMipmaps,false);
    map.dispose();
    globalThis.fetch=async()=>new Response(new Uint8Array(6));
    assert.equal(await loadSettingLight(url),undefined);
    globalThis.fetch=async()=>new Response(null,{status:404});
    assert.equal(await loadSettingLight(url),undefined);
    globalThis.fetch=async()=>{throw Error("offline")};
    assert.equal(await loadSettingLight(url),undefined);
  }finally{globalThis.fetch=save;}
});
