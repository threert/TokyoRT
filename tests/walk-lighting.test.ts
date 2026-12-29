import { test } from "node:test";
import assert from "node:assert/strict";
import { walkPicture } from "../src/walk-picture.ts";
import { CityStream } from "../src/stream.ts";
import { cartSpace } from "../src/posts.ts";
import { Builder } from "../bake/city/build.ts";
import { streetBuildFlags, streetView } from "../tools/street-view.ts";
import { checkRules, rules, walkRules, lightingScope, ruleFor, scopeOf } from "../bake/streets/install.ts";

test("a pilot can be pinned to one signed cell in the installation",()=>{
  const r={version:1 as const,areas:["area-0"],source:"same"};
  for(const id of ["-1_51","0_0","-5_-127","92_28"]) {
    const choice=lightingScope(["--threads=1","--walk-lighting="+id]);
    assert.equal(choice,id);
    const tag=ruleFor(choice);
    assert.equal(scopeOf(tag),id);
    checkRules({...r,rules:tag});
  }
  for(const id of ["-0_0","", "21__5", "5_3/7", "+1_2","5_3.2","00_-1"]) {
    assert.throws(()=>lightingScope(["--walk-lighting="+id]));
    assert.throws(()=>checkRules({...r,rules:walkRules+"@"+id}));
  }
  assert.throws(()=>lightingScope(["--walk-lighting","--walk-lighting=0_0"]));
  assert.equal(ruleFor(lightingScope([])),rules);
  assert.equal(ruleFor(lightingScope(["--walk-lighting"])),walkRules);
  assert.equal(scopeOf(rules),false);
  assert.equal(scopeOf(walkRules),true);
});

test("the pedestrian camera and experimental bake are explicit choices",()=>{
  const recipe={version:1 as const,areas:["area-0"],source:"source"};
  checkRules({...recipe,rules});
  checkRules({...recipe,rules:walkRules});
  assert.notEqual(rules,walkRules);
  assert.throws(()=>checkRules({...recipe,rules:"frontage-11-walk@-1_51"}));
  assert.equal(new Builder(0,0).walkLighting,false);
  assert.throws(()=>checkRules({...recipe,rules:"obsolete"}),/modeling rules/);
  const flags=["--preset=custom"];
  const before=streetView("",flags,{},false);
  const after=streetView("",[...flags,"--walk-lighting"],{picture:{glow:.025}},false);
  assert.equal(before.walkLighting,undefined);
  assert.equal(after.walkLighting,true);
  assert.deepEqual(after.picture,{...walkPicture,glow:.025});
  assert.deepEqual(streetView("",flags,{},false),before);
  assert.notDeepEqual(before.picture,after.picture);
});
test("the window is a player stop and the native host sees only its own flags",()=>{
  const flags=["--walk-lighting","--street=shibuya-window","--preset=balanced","--with-dlss","--quality","high"];
  assert.deepEqual(streetBuildFlags(flags),["--with-dlss","--quality","high"]);
  const view=streetView("",flags,{},false);
  assert.ok(view.walkLighting);
  assert.equal(view.startPlace.up,1.6);
  assert.equal(view.walkingHeight,view.startPlace.up);
  assert.equal(streetView('',[],{},false).walkingHeight,undefined);
  assert.equal(Math.floor(view.startPlace.x/64),-1);
  assert.equal(Math.floor(view.startPlace.z/64),51);
  assert.equal(view.hour,18.78);
  assert.equal(streetView("",flags,{hour:8},false).hour,8);
  assert.throws(()=>streetView("",flags,{},true),/Choose --street/);
});
test("case clearance follows the owner cell and is released on unload",()=>{
  const cell={origin:{x:-64,z:3264},side:{},record:{side:{
    loads:[[1,21,15,0,.58,.32]],cases:[[13,28,15,Math.PI/2]]
  }}};
  const legacy={origin:{x:0,z:0},side:{},record:{side:{}}};
  const stream:CityStream=Object.assign(Object.create(CityStream.prototype),{around:[cell,legacy]});
  assert.deepEqual([...stream.displays()],[[-51,3292,15,Math.PI/2]]);
  const posts=cartSpace(stream.deliveries())!;
  for(const z of [3291.48,3292,3292.52])assert.ok(posts.occupied(-51,z));
  assert.ok(!posts.occupied(-50.16,3292));
  assert.ok(posts.occupied(-63,3285));
  Object.assign(cell,{side:undefined});
  assert.equal(cartSpace(stream.deliveries()),undefined);
});
