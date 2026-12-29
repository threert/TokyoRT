import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three/webgpu";
import { carriedMatrix, parcel, type Parcel } from "../src/carry.ts";
import { parcelGeometry, Parcels } from "../src/parcels.ts";

const pose=Float32Array.of(0,0,-1,0, 0,1,0,0, 1,0,0,0, 12,7,-2,1);
const grips=[[.22,.78,-.23,-.28,.84,.26],[.23,.82,.27,-.24,.8,-.22],[.25,.81,0,-.27,.77,0]];

test("a bag stays on a free hand in a queue and in the rain",()=>{
  const kinds=new Set();
  for(const phone of [true,false])for(const hardy of [.11,2])for(let i=0;i<180;i++){
    const p={seed:i/180,hardy,phone}, item=parcel(p,"suit_f");
    if(!item)continue;
    assert.deepEqual(item,parcel(p,"suit_f"));
    if(phone)assert.equal(item.side,1);
    if(hardy<=1)assert.equal(item.side,-1);
    kinds.add(item.kind);
  }
  assert.equal(kinds.size,2);
});

test("the pivot moves with the same interpolation as the fingers, even at loop closure",()=>{
  for(const side of [-1,1] as const)for(const kind of ["paper","case"] as const){
    const p:Parcel={side,kind,tint:0xffffff,scale:1};
    for(const k of [0,1,2]){
      const prior=(k+2)%3;
      const a=carriedMatrix(new Float32Array(16),pose,grips,k,1,p);
      const b=carriedMatrix(new Float32Array(16),pose,grips,prior,0,p);
      for(let i=0;i<16;i++)assert.ok(Math.abs(a[i]-b[i])<.00001);
      const m=carriedMatrix(new Float32Array(16),pose,grips,k,.5,p);
      const index=side>0 ? 0 : 3;
      const av=(n:number)=>(grips[k][index+n]+grips[prior][index+n])/2;
      assert.ok(Math.abs(m[12]-12-av(2))<.00001);
      assert.ok(Math.abs(m[13]-7-av(1)+.007)<.00001);
      assert.ok(Math.abs(m[14]+2+av(0)+side*.012)<.00001);
      assert.ok(Math.abs(new THREE.Matrix4().fromArray(m).determinant()-1)<.00001);
      assert.ok(m[5]>.90);
    }
  }
});

test("parcels are small, upward at the grip and closed at the bottom",()=>{
  for(const kind of ["paper","case"] as const){
    const g=parcelGeometry(kind);
    g.computeBoundingBox();
    const bounds=g.boundingBox!;
    assert.ok(bounds.max.y>=0 && bounds.max.y<.02 && bounds.min.y<-.35 && bounds.min.y>-.43);
    assert.ok(g.index && g.index.count<1200);
    const normal=g.getAttribute("normal"), vertex=g.getAttribute("position");
    assert.equal(normal.count,vertex.count);
    for(let i=0;i<normal.count;i++)
      assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-5);
  }
});

test("leaving the frame clears the previous bag without reassigning a neighbour's motion",()=>{
  const g=new THREE.Group(),set=new Parcels(g,3);
  const a=Array.from({length:64},(_,i)=>({seed:i/64,hardy:.21,phone:false})).find(p=>parcel(p,"denim_m")?.kind==="paper")!;
  const place=(i:number,d=3)=>set.show(i,a,"denim_m",true,d,pose,grips,1,.5);
  set.begin();place(1);place(2);set.end();
  const slot=g.children[0] as THREE.InstancedMesh;
  assert.equal(slot.count,2);
  const x=slot.instanceMatrix.array[28];
  set.begin();place(1,110);place(2);set.end();
  assert.equal(slot.instanceMatrix.array[15],0);
  assert.equal(slot.instanceMatrix.array[28],x);
  set.begin();set.end();
  assert.equal(slot.visible,false);
  assert.equal(slot.count,0);
});
