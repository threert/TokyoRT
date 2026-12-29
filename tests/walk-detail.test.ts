import { test } from "node:test";
import assert from "node:assert/strict";
import { createDecoded, cutMesh, decodeStep } from "@threert/three/virtual";
import { ready, buildVirtualMesh } from "@threert/three/virtual/build";
import { Builder, look } from "../bake/city/build.ts";
import { closeDetail } from "../bake/city/walk-detail.ts";
import { panelsOnBooks } from "../bake/city/book-light.ts";
import { fixture, firstPanel, reading, panelTint, pieceValue } from "../src/fixtures.ts";
import { CASE_PLATE, DINING, SIGN, layer } from "../bake/layers.ts";

test("a shallow book bay only receives its own forward panel at any street angle",()=>{
  for(const turn of [0,.49,-1.8,2.364]){
    const b=new Builder(-64,3264), c=Math.cos(turn),s=Math.sin(turn);
    b.put("in.books",-38,15,3299,turn,{tint:0x92845c});
    b.put("in.covers",-38,15,3299,turn);
    const lamp=(u:number,v:number,r=0)=>b.put("in.panel",-38+u*c+v*s,17.76,3299-u*s+v*c,turn+r);
    lamp(0,-.34); lamp(1.21,.31); lamp(.18,.29,Math.PI*.5);
    const [rack,other]=b.placed;
    const seed=rack.seed, before=other.tint;
    panelsOnBooks(b.placed);
    assert.equal(rack.tint,0x92845c);
    lamp(-.65,1.1); lamp(.22,.39);
    panelsOnBooks(b.placed);
    assert.equal(rack.tint,panelTint(0x92845c,.22,.39,2.724));
    assert.equal(rack.seed,seed);
    assert.equal(other.tint,before);
  }
});

test("panel lighting does not alias a different model, seed or dining light",()=>{
  for(let code=0;code<56;code++){
    const tint=((code+firstPanel)*2**24+0xfef2cc)>>>0;
    for(const flag of [0,1,2,65533,65534,65535]){
      const w=Math.fround(pieceValue(flag,tint,fixture.books));
      assert.equal(Math.floor(w/2),reading+code);
      assert.equal(Math.round((w-2*(reading+code))*65535.5),flag);
      assert.equal(pieceValue(flag,tint,fixture.room),pieceValue(flag,tint&0x1ffffff,fixture.room));
    }
  }
});

test("the streamed detail cut keeps the original material, normals and UVs on isolated shelves",async()=>{
  await ready;
  const b=new Builder(0,0),ranges:[number,number][]=[];
  for(let i=0;i<5;i++){
    const x=i*3, start=b.idx.length, l=i===1?SIGN:i===3?CASE_PLATE:layer.concrete;
    b.quad([x,0,0],[x+2,0,0],[x+2,2,0],[x,2,0],look(0x694224,l),0,[.1,.2,.4,.8]);
    if(i%2)ranges.push([start,b.idx.length]);
  }
  const m=b.mesh(),ordinary=closeDetail(m,[],"same",undefined,.004);
  const standard=buildVirtualMesh(m,{name:"same",finest:.004,weights:{normal:.01,surf:.12,paint:.09,uv:.02}});
  assert.deepEqual(ordinary,standard);
  const {bytes,record:r}=closeDetail(m,ranges,"test",undefined,.004);
  const dec=createDecoded(r,r.steps.length);
  for(const [i,q] of r.steps.entries())decodeStep(r,i,bytes.subarray(q.offset,q.offset+q.bytes),dec);
  const surface=cutMesh(dec,r.steps.at(-1)!.error);
  assert.equal(surface.index.length,m.index.length);
  for(const x of [3,9]){
    const ids=Array.from({length:surface.position.length/3},(_,i)=>i)
      .filter(i=>surface.position[3*i]>=x&&surface.position[3*i]<=x+2);
    assert.equal(ids.length,4);
    for(const i of ids){
      assert.equal(surface.surf[i*4+3],x===3?SIGN:CASE_PLATE);
      assert.ok(surface.normal[i*3+2]>.999);
      assert.ok(Math.abs(surface.uv[i*2]-(surface.position[i*3]===x?.1:.4))<.0002);
    }
  }
  assert.throws(()=>closeDetail(m,[[1,3]],"split",undefined,.004),/Invalid display/);
});

test("extra weight for soft shadows never rescales the actual floor light",async()=>{
  await ready;
  const b=new Builder(0,0);
  b.quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],look(0xdecaaa,CASE_PLATE));
  const cut=b.idx.length;
  for (const [x,tag] of [[2,128],[4,191],[6,192],[8,127]]) {
    const finish=look(0x684321,DINING,.46,tag/255);
    b.quad([x,0,0],[x+1,0,0],[x+1,1,0],[x,1,0],finish,0,[.11,.23,.66,.39]);
  }
  const m=b.mesh(),uv=m.uv!.slice();
  const {bytes,record:r}=closeDetail(m,[[0,cut]],"floor",undefined,.004);
  assert.deepEqual(m.uv,uv);
  const dec=createDecoded(r,r.steps.length);
  for(const [i,q] of r.steps.entries())decodeStep(r,i,bytes.subarray(q.offset,q.offset+q.bytes),dec);
  const mesh=cutMesh(dec,r.steps.at(-1)!.error);
  let checked=0;
  for(let i=0;i<mesh.surf.length;i+=4)if(mesh.surf[i+3]===DINING){
    const x=mesh.position[3*i/4],y=mesh.position[3*i/4+1];
    const j=b.pos.findIndex((_,v)=>v%3===0&&b.pos[v]===x&&b.pos[v+1]===y)/3;
    assert.ok(Number.isInteger(j)&&j>=0);
    assert.equal(mesh.paint[i+3],m.paint![j*4+3]);
    for(const k of [0,1])assert.ok(Math.abs(mesh.uv[i/2+k]-uv[2*j+k])<.0002);
    checked++;
  }
  assert.equal(checked,16);
});
