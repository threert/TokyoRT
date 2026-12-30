import { test } from "node:test";
import assert from "node:assert/strict";
import { DetailFrames } from "../src/walk-stats.ts";

test("near misses, absent meshes and pending light acceleration are measured independently",()=>{
  const d=new DetailFrames(), full={waiting:0,missing:0,unlit:0,uncached:0,settling:0,home:true};
  d.sample(0,full);
  d.sample(0.368,{...full,unlit:4});
  d.sample(0.409,{...full,unlit:1,waiting:3});
  d.sample(0.51,full);
  d.sample(0.72,{...full,home:false,missing:2,settling:1,uncached:1});
  assert.deepEqual(d.counts,{total:3,unlit:2,waiting:1,missing:1,away:1,settling:1,uncached:1});
  assert.equal(d.events.length,2);
  assert.deepEqual(d.events[0],{from:0.37,to:0.41,frames:2,waiting:3,unlit:4,missing:0,home:true,settling:0,uncached:0});
  for(let i=0;i<50;i++){
    d.sample(i+1,full);
    d.sample(i+1.05,{...full,missing:1});
  }
  assert.equal(d.events.length,24);
  assert.equal(d.counts.total,53);
});
