import { test } from "node:test";
import assert from "node:assert/strict";
import { Footprints, footContacts, shoeRank, walkingFeet } from "../src/footprints.ts";
import { clothMasks } from "../src/wardrobe.ts";

const pose = [.1,0,.2,.1,.02,.35, -.1,.04,-.1,-.1,.03,0];
const matrix = [1,0,0,0,0,1,0,0,0,0,1,0,10,3,5,1];

function collect(ranks: number[], high = false) {
  const marks = new Footprints();
  const slots = Array.from({length: 2*walkingFeet.limit},()=>({
    values: [] as number[],
    set(...v: number[]) { this.values = v; },
  }));
  ranks.forEach((rank,i)=>{
    const feet = [...pose];
    if (i===0 && high) feet[7] = feet[10] = .3;
    footContacts(marks.list, rank, matrix, feet, feet, 0, walkingFeet);
  });
  const n = marks.finish(slots, walkingFeet);
  return slots.slice(0,n*2).filter((_,i)=>i%2===1).map(s=>s.values);
}

test("the walk keeps the same budget for the opposite shoe throughout a stride", () => {
  const d = Array.from({length:walkingFeet.limit/2+2},(_,i)=>i+2);
  const low = collect(d), high = collect(d,true);
  assert.equal(low.length, walkingFeet.limit);
  assert.equal(high[1][1],.3);
  assert.deepEqual(low.map(a=>a[3]), high.map(a=>a[3]));
  assert.ok(low.at(-1)![3]>0 && low.at(-1)![3]<.5);
  assert.ok(Math.abs(collect([walkingFeet.radius-walkingFeet.fade/2])[0][3]-.5)<1e-6);
  assert.equal(collect([walkingFeet.radius]).length,0);
});

test("turning away gradually releases slots without rejecting a foot in the frame", () => {
  const d = 11, edge = .6, at = d*edge;
  assert.equal(shoeRank(d,at,edge), d);
  assert.equal(shoeRank(d,at-.7,edge), d);
  assert.ok(shoeRank(d,-d,edge)>walkingFeet.radius);
  let last = d;
  for (let k=0; k<600; k++) {
    const rank = shoeRank(d,at-.01*k,edge);
    assert.ok(rank>=last && rank-last<=.040001);
    last = rank;
  }
});

test("the portrait never borrows a jacket colour, and the knitted hem follows the top", () => {
  const people = [{name:"boots_f"},{name:"shirt_f"},{name:"shirt_f",plain:true},{name:"custom"}];
  const size = 128;
  const index = (i:number,x:number,y:number)=>4*((i*size+y)*size+x)+3;
  // The last layer is optional car paint.
  const a = new Uint8Array((people.length+1)*size*size*4).fill(120);
  const b = new Uint8Array(a.length).fill(67);
  const hem = index(1,29,92);
  b[hem] = 142;
  clothMasks(a,b,size,people);
  for (const i of [0,1]) {
    const eye = index(i,94,69);
    assert.deepEqual([a[eye],b[eye]], [0,0]);
  }
  assert.deepEqual([a[hem],b[hem]], [0,255]);
  const seam = index(1,50,86);
  assert.deepEqual([a[seam],b[seam]], [0,187]);
  for (const t of [index(0,29,92),index(1,29,20),index(1,11,95),index(1,65,95),
    index(2,94,69),index(3,94,69),index(4,94,69)]) assert.deepEqual([a[t],b[t]], [120,67]);
  for(let k=0; k<a.length; k++) if(k%4!==3) {
    assert.equal(a[k],120);
    assert.equal(b[k],67);
  }
  const c = a.slice(), d = b.slice();
  clothMasks(a,b,size,people);
  assert.deepEqual(a,c);
  assert.deepEqual(b,d);
});
