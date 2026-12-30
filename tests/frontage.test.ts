import assert from "node:assert/strict";
import { test } from "node:test";
import { fixture, fixtureOf, pieceValue } from "../src/fixtures.ts";
import { Builder } from "../bake/city/build.ts";
import { PlacementTrace } from "../bake/city/placement.ts";
import { lobbyFront, shopFittings, splitCovers, dripEdges } from "../bake/city/frontage.ts";
import type { Facet } from "../bake/city/mass.ts";
import { noticeFor, slogans } from "../bake/city/notices.ts";
import { displaySpace } from "../bake/city/shopfront.ts";
import { boardOf } from "../bake/city/stands.ts";
import { shopAccess, shopPlan } from "../bake/city/interior.ts";
import { inAisle, inApproach, keepEntrances, thresholds } from "../bake/city/thresholds.ts";
import { shutterFittings } from "../bake/city/shutter.ts";

test("shutter pulls clear the guides and the lock follows its rib over sloping ground", () => {
  assert.equal(fixtureOf("shop.shutter"), fixture.shutter);
  for (const w of [0.92,1.52,1.6,2.6,3.6]) for (const h of [2,2.6,2.75]) {
    const b = new Builder(0,0);
    shutterFittings(b,{o:[0,2,0],tx:0,tz:1,nx:-1,nz:0},4,0.04,-0.06,w,h);
    assert.ok(b.pos.length > 120 && b.idx.length < 1200);
    const pulls = new Set<number>();
    for (let i=0;i<b.pos.length;i+=3) {
      const x = b.pos[i+2]-4, y = b.pos[i+1]-2.04, d = 0.06-b.pos[i];
      assert.ok(Math.abs(x) < w/2 && y>0 && y<h && d>=-0.027 && d<=0.011);
      if (d>0 && y<0.32) pulls.add(Math.sign(Math.round(x*3)));
      if (d>0 && y>0.32) assert.ok(Math.abs(y-0.5125*h/2.6) < 0.026 && Math.abs(x)<0.112);
    }
    assert.deepEqual([...pulls],w<1.54?[0]:[-1,1]);
  }
});

test("window stock and flag text use the tenant and preserve survey uncertainty", () => {
  assert.equal(noticeFor("goods","ミニマート",false),"prices");
  assert.equal(noticeFor("goods","調剤薬局",false),"hours");
  assert.equal(noticeFor("goods","ミニマート",true),undefined);
  assert.equal(noticeFor("food","居酒屋",false),"menus");
  assert.equal(noticeFor("office","井の頭不動産",false),"listings");
  assert.equal(noticeFor("office","歯科医院",false),undefined);
  assert.ok(!slogans("office","不動産").includes("初診受付"));
  assert.ok(!slogans("food","珈琲").includes("生ビール"));
  const flags = slogans("food","うどん");
  assert.ok(flags.includes("うどん"));
  assert.equal(new Set(flags).size,flags.length);
});

test("opposing displays cannot move to a different shop, and a neighboring display stays", () => {
  const b = new Builder(0,0);
  b.put("door.service",0,0,0);
  b.put("in.stand2",-0.18,0,1.27,Math.PI);
  b.put("in.stand",1.35,0,1.31,Math.PI);
  const [door,,other] = b.placed;
  keepEntrances(b.placed,()=>0,()=>[-0.61,-0.12,0.61,0.57]);
  assert.deepEqual(b.placed,[door,other]);
});

test("grouped shrubs follow their pots even with the anchor behind the door", () => {
  const b = new Builder(0,0);
  b.put("door.service",0,0,0);
  b.put("leaf.pots2",0.15,0,-0.21);
  b.put("foot.pots2",0.15,0,-0.21);
  b.put("leaf.pots2",2,0,0);
  const [door,,,other] = b.placed;
  keepEntrances(b.placed,()=>undefined,()=>[-0.5,0.05,0.9,0.35]);
  assert.deepEqual(b.placed,[door,other]);
});

test("a neighboring shop does not reduce a full bay to a shallow display", () => {
  const f = { x:0, z:0, tx:1, tz:0, nx:0, nz:1 };
  const plan = shopPlan(f,0,4,(x,z) => z > -5,[(x,z) => x<0.20 && z<0]);
  assert.ok(plan && plan.depth>2.4 && plan.depth<=2.8); // leave 2.2 m for the opposite frontage
  const crossing = shopPlan(f,0,4,() => true,[(x,z) => x>1 && x<2 && z < -2.4]);
  assert.ok(crossing && crossing.depth<2.4);
  assert.equal(shopAccess(plan,0,4,2,true),0);
  assert.equal(shopAccess({ ...plan, left:1.0 },0,4,2,true),2);
  assert.equal(shopAccess({ ...plan, depth:0.7 },0,4,2,true),undefined);
  assert.equal(shopAccess(undefined,0,4,2,false),undefined);
});

test("one metre inside a shop stays clear without losing side displays or lighting", () => {
  const b = new Builder(0,0);
  b.put("door.auto",1,0,4,Math.PI/2);
  b.put("in.wall3",-0.28,0,4,Math.PI/2);
  b.put("in.wall2",-0.62,0,4,Math.PI/2);
  b.put("in.rack2",0.4,0,4.85,0);
  b.put("in.bar",0.8,0,4.55,Math.PI/2);
  b.put("in.mannequin",0.4,0,3.94,0.95);
  b.put("in.panel",0.45,2.55,4);
  b.put("in.stool",0.4,3.2,4);
  b.put("in.rack3",1.45,0,5,0);
  const [door,a,c,rack,,,light,stool,exterior] = b.placed;
  assert.ok(inAisle(a,door)); // back board at 1.28 m, front edge at 0.86 m
  assert.ok(!inAisle(c,door));
  keepEntrances(b.placed);
  assert.deepEqual(b.placed,[door,c,rack,light,stool,exterior]);
});

test("the placement trace follows a surviving display across a kerb correction", () => {
  const b = new Builder(-64,64), trace = new PlacementTrace();
  b.put("prop.bicycle", -60,0,65);
  b.put("prop.aboard2", -62,0,67);
  const tenant = { name: "喫茶", trade: "food", sign: "generated", front: "glass" } as const;
  trace.tag(b.placed, 1, { tenant });
  trace.tag(b.placed, 0, { building: 93, use: "office" });
  trace.tag(b.placed, 0, { stage: "building" });
  b.placed.shift();
  b.placed[0].x += 0.25;
  trace.finish(b.placed);
  assert.deepEqual(trace.records(b.ox,b.oz), [{
    index: 0, piece: "prop.aboard2", turn: 0,
    building: 93, use: "office", stage: "building", tenant,
    movedFrom: [-62,0,67], position: [-61.75,0,67],
  }]);
});

test("a replay must account for each final instance", () => {
  const b = new Builder(0,0), trace = new PlacementTrace();
  b.put("prop.bags", 2,0,3);
  assert.throws(() => trace.records(0,0), /Missing replay/);
  trace.finish(b.placed);
  assert.throws(() => trace.records(0,0), /prop.bags/);
});

test("a projecting core splits the parent wall at both sides of its entrance", () => {
  const u = [0,12], y = [-1,18];
  splitCovers({ w:12, y1:18, covered:[[0.25,2.95,-0.6,20]] },-1,u,y);
  assert.deepEqual(u,[0,12,0.25,2.95]);
  assert.deepEqual(y,[-1,18,-0.6,18]);
});

test("a lift lobby excludes shop and display openings in its ground-floor bay", () => {
  const f = { w: 2.68, street: 0.9 };
  assert.equal(lobbyFront("core", true, f), true);
  assert.equal(lobbyFront("body", true, f), false);
  assert.equal(lobbyFront("core", false, f), false);
  assert.equal(lobbyFront("core", true, { ...f, street: 0.3 }), false);
  assert.equal(lobbyFront("core", true, { ...f, w: 1.8 }), false);
});

test("the chalkboard has to advertise something the tenant sells", () => {
  for (const [trade,name] of [["clothes","帽子"],["books","書店"],["office","不動産"],["goods","携帯"],["salon","写真館"],["food","unknown"]])
    assert.equal(boardOf(trade,name), undefined);
  assert.equal(boardOf("food","中華ラーメン"), "prop.aboard7");
  assert.equal(boardOf("food","喫茶"), "prop.aboard2");
  assert.equal(boardOf("food","酒場"), "prop.aboard5");
  assert.equal(boardOf("salon","さくら美容室"), "prop.aboard4");
});

test("racks, signs and plants share the unoccupied frontage", () => {
  const room = (x: number) => displaySpace(x, 0.34, 0, 5, [0.4,2.4], [[2.9,3.4]]);
  assert.ok(!room(0.2));
  assert.ok(!room(1.2));
  assert.ok(!room(2.75));
  assert.ok(!room(3.5));
  assert.ok(room(4));
  assert.ok(!room(4.8));
});

test("a menu shifted off the kerb is checked against every entrance in the cell", () => {
  const b = new Builder(0,0);
  b.put("prop.aboard5",2,0,1);
  b.put("door.auto",2,0,0);
  b.put("prop.aboard2",3.45,0,1);
  b.put("door.service",-1,0,1,Math.PI/2);
  b.put("prop.aboard7",-0.1,0,1);
  b.put("prop.aboard4",-0.1,3,1);
  keepEntrances(b.placed);
  assert.deepEqual(b.placed.map(p=>p.piece),["door.auto","prop.aboard2","door.service","prop.aboard4"]);
});

test("wear follows a rotated entrance, ground clearance and the edges of the awning", () => {
  const b = new Builder(64,0);
  b.put("door.auto",63.8,1,-0.5,Math.PI/2);
  b.put("shop.awning",64,3.3,-0.5,Math.PI/2);
  b.put("door.auto",66,4,-0.5,Math.PI/2);
  const sample = thresholds(b.placed);
  const a = sample(0.36,1,-0.5);
  assert.ok(a.sheltered > 0.9 && a.walked > 0.9 && !a.drip);
  assert.ok(sample(0.94,1,-0.5).drip > 0.95);
  for (const x of [sample(2.12,1,-0.5),sample(-0.6,1,-0.5),sample(0.36,1,1),sample(0.36,5,-0.5)])
    assert.deepEqual(x,{walked:0,sheltered:0,drip:0});
});

test("fittings are geometry in the wall mesh with the middle of the opening left clear", () => {
  const f = { x:0,z:0,tx:1,tz:0,gap:5 } as Facet, b = new Builder(0,0);
  shopFittings(b, f, [0,0,0], { left:0,right:4.1,door:0,width:2,top:2.7,
    trade:"food",shutter:false,awning:false,frame:0x322d28,busy:1 });
  assert.ok(b.idx.length > 0 && b.pos.every(Number.isFinite));
  for (let i=0;i<b.pos.length;i+=3) if (b.pos[i] > 0.1 && b.pos[i] < 1.9)
    assert.ok(b.pos[i+1]<0.09 || b.pos[i+1]>2.1);
  const n = b.idx.length, m = { layer:1, tint:[189,188,187] as [number,number,number], rough:230, extra:0 };
  dripEdges(b, f, [0,3,6],0,1.8,1,5,m);
  assert.equal(b.idx.length,n);
  dripEdges(b, f, [0,3,6],0,4.5,1,5,m);
  assert.ok(b.idx.length>n);
});
test("shelf families share their kit profile and outdoor displays stay exposed", () => {
  for (const name of ["in.wall", "in.wall2", "in.wall4"]) assert.equal(fixtureOf(name), fixture.wall);
  assert.equal(fixtureOf("in.gondola3"), fixture.gondola);
  assert.equal(fixtureOf("in.books2"), fixture.books);
  assert.equal(fixtureOf("in.fridge"), fixture.fridge);
  assert.equal(fixtureOf("in.sofa"), fixture.room);
  for (const name of ["in.stand3", "in.wagon2", "in.cartons", "glass.pane", "prop.aboard2", "car.taxi"])
    assert.equal(fixtureOf(name), 0);
});

test("an instance profile never changes the vehicle flag or aliases another seed", () => {
  for (const profile of [0, ...Object.values(fixture)]) for (const flag of [0,1]) {
    let previous = -1;
    for (let seed = 0; seed < 65536; seed++) {
      const w = Math.fround(pieceValue(seed, flag << 24, profile));
      if (Math.floor(w / 2) !== profile || Math.floor(w - profile * 2) !== flag || previous >= w)
        assert.fail("ambiguous piece at " + [profile, flag, seed]);
      if (!profile && w !== Math.fround(seed / 65535.5 + flag)) assert.fail("old instance changed");
      previous = w;
    }
  }
});
test("a bicycle crossing the entrance needs clearance even if its origin is off-axis", () => {
  const b = new Builder(0,0);
  b.put("door.service",0,0,0);
  b.put("prop.bicycle3",0.90,0,0.5);
  b.put("foot.mat",0,0,0.35);
  const [door,bike] = b.placed;
  assert.ok(inApproach(bike,door,0.9,0.3,0));
  assert.ok(!inApproach(bike,door,0.9,0.3,Math.PI/2));
  assert.ok(!inApproach({ ...bike, y: 2 },door,0.9,0.3,0));
  keepEntrances(b.placed, () => undefined);
  assert.deepEqual(b.placed.map(p => p.piece), ["door.service", "foot.mat"]);
});

test("a stand moves to the jamb only when the paving and approach are free", () => {
  const b = new Builder(0,0);
  b.put("door.auto", 3,0,3,Math.PI/2);
  b.put("foot.umbrellas", 3.46,0,2.91);
  const [door,stand] = b.placed;
  keepEntrances(b.placed, (x,z) => z < 2.4 ? undefined : 0.02);
  assert.equal(b.placed.length,2);
  assert.ok(stand.z>4 && stand.y===0.02);
  assert.ok(!inApproach(stand,door,0.16,0.27,stand.turn));
  const positions = structuredClone(b.placed);
  keepEntrances(b.placed, () => 0.02);
  assert.deepEqual(b.placed,positions);
});
