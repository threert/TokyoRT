import test from "node:test";
import assert from "node:assert/strict";
import { approachFrontage, blockDistance, extendsBlock, gapToBox, type Bounds } from "../src/street-bounds.ts";
import { Frontages } from "../bake/streets/frontages.ts";
import { corridor, footprint, routeCoverage, type Point } from "../bake/streets/coverage.ts";
import { requirements } from "../bake/streets/selection.ts";

const edge:Bounds={min:{x:-260,z:-156},max:{x:-44,z:-8}};
const normal:Bounds={min:{x:-270,z:-153},max:{x:-117,z:3}};
const owner="-2_-1",x0=-256,z0=-128;
const dx=(x:number,z:number,box:Bounds)=>blockDistance(x,z,x0,z0,128,72,box);
const index=new Frontages();
index.add(owner,edge);

test("a frontage three metres away can be more than 72 metres from its owner",()=>{
  assert.ok(extendsBlock(x0,z0,128,72,edge));
  assert.ok(!extendsBlock(x0,z0,128,72,normal));
  assert.equal(dx(-200,-95,edge),0);
  assert.equal(dx(-41,-92,normal),87);
  assert.equal(dx(-41,-92,edge),57);
  assert.equal(dx(-26,-92,edge),72);
  assert.ok(dx(-25.99,-92,edge)>72);
  assert.equal(gapToBox(-40,-5,edge),5);
  assert.equal(approachFrontage(0,-8,0,0,edge),Infinity);
  assert.equal(approachFrontage(0,-8,80,-12,edge),Infinity);
  assert.ok(approachFrontage(0,-8,-80,-12,edge)<32);
});

test("runtime requests, installation coverage and missing-block reports agree along a long return",()=>{
  for(let x=-361.7;x<=5;x+=3.17)for(let z=-271.2;z<93;z+=5.7) {
    const ids:string[]=[];
    footprint(x,z,72,id=>{ids.push(id);return true;},index);
    assert.equal(new Set(ids).size,ids.length);
    assert.equal(ids.includes(owner),dx(x,z,edge)<=72);
    assert.equal(footprint(x,z,72,id=>id!==owner,index),dx(x,z,edge)>72);
  }
});

test("an installation missing an extended shop does not earn full coverage",()=>{
  const path:Point[]=[[-41,-31],[-41,-81]];
  const regular=corridor(path);
  assert.ok(!regular.has(owner));
  const required=corridor(path,new Set(),index);
  assert.ok(required.has(owner));
  assert.equal(routeCoverage(path,regular,index).interiorKm,0);
  assert.equal(routeCoverage(path,required,index).interiorKm,0.05);
  const groups=requirements([[-41,-31,-41,-81]],required,regular,index);
  assert.equal(groups.length,1);
  assert.deepEqual(groups[0].ids,[owner]);
  assert.ok(Math.abs(groups[0].length-50)<1e-6);
  const area=new Set<string>();
  index.includeOwners(["-1_-1"],area);
  assert.ok(area.has(owner));
});
