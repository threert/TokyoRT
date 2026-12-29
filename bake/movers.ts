// node bake/movers.ts <out> [--walk-poses] [model-y.glb] [sedan.glb] [walker.glb …]: whatever moves in the streets. Cars without their wheels and
// wheels that turn; people, each step of whose walk is a virtual mesh of its own, so that a crowd is instances like
// everything else; what they carry. Without walkers there are cars alone. Writes movers.bin, movers.json, and the people's pictures as arrays: folk-a.bin, folk-b.bin.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { packMeshes } from "../engine/packages/three/src/virtual/pack.ts";
import { crew } from "./crew.ts";
import { WHEELS, bodies, wheels } from "./kit/cars.ts";
import type { Job } from "./movers-worker.ts";
import { cloth } from "./people/cloth.ts";
import { SETS } from "./people/rig.ts";
import { keepWalkPose } from "./people/rocketbox.ts";
import { sway } from "./people/stride.ts";
import { SEDAN, TESLA, sedanPicture } from "./people/tesla.ts";

const walking = process.argv.includes("--walk-poses");
const [out, ...files] = process.argv.slice(2).filter(a => a !== "--pictures" && a !== "--walk-poses"), t0 = performance.now(), car = files.find(f => /model-y/.test(f)), crown = files.find(f => /sedan/.test(f)), walkers = files.filter(f => f !== car && f !== crown);
mkdirSync(out, { recursive: true });
for (const file of walkers) {
  const dir = dirname(file), notice = join(dir, "LICENSE.md");
  if (existsSync(notice) && /[/\\]rocketbox[/\\]/.test(dir)) {
    copyFileSync(notice, join(out, "ROCKETBOX-LICENSE.md"));
    break;
  }
}
// Bound the peak of the temporary colour and normal maps for a full cast.
async function atlases(size: number) {
  const layers: (Awaited<ReturnType<typeof cloth>> | Awaited<ReturnType<typeof sedanPicture>>)[] = [];
  for (const file of walkers) layers.push(await cloth(file, size));
  if (crown) layers.push(await sedanPicture(crown, size));
  return layers;
}
if (!walkers.length) console.log("No walkers were given: the streets will have cars and no people.");
if (process.argv.includes("--pictures")) {
  // Only those: the poses stay as they are.
  const index = JSON.parse(readFileSync(join(out, "movers.json"), "utf8")), p = await atlases(index.user.size); index.user.people.forEach((o: any, i: number) => { o.mean = p[i].mean; }); if (crown) index.user.paint = p[p.length - 1].mean[0]; writeFileSync(join(out, "movers.json"), JSON.stringify(index)); writeFileSync(join(out, "folk-a.bin"), Buffer.concat(p.map(q => q.a))); writeFileSync(join(out, "folk-b.bin"), Buffer.concat(p.map(q => q.b))); console.log(p.map(q => q.mean)); process.exit(0);
}
const jobs: Job[] = [...(car ? [{ piece: "body.tesla", file: car }, { piece: "wheel.tesla", file: car }] : []), ...(crown ? [{ piece: "body.crown", file: crown, layer: walkers.length }, { piece: "wheel.crown", file: crown, layer: walkers.length }] : []), ...Object.keys(bodies), ...Object.keys(wheels), "umbrella", "phone"].map(p => typeof p === "string" ? { piece: p } : p);
for (const [layer, file] of walkers.entries()) {
  const keepPose = keepWalkPose(file, walking);
  for (const s of SETS) for (let k = 0; k < s.count; k++)
    jobs.push({ file, layer, gesture: s.name, k, count: s.count, keepPose });
}
const contacts = new Map<string, { feet: number[][]; delta: (number[] | undefined)[] }>();
const grips = new Map<string,number[][]>();
const built: any[] = [], rigs = new Map<string, any>(), holds = new Map<string, number[][]>(), axles = new Map<string, object>();
await crew<Job, any>(new URL("movers-worker.ts", import.meta.url), jobs, (r, j, i) => { built[i] = r.built; if (r.axles) axles.set(r.built.record.name.slice(5), r.axles); if ("piece" in j) console.log(r.built.record.name.padEnd(16), (r.built.bytes.length / 1e6).toFixed(2), "MB", r.built.record.steps.map((s: any) => `${(s.error * 1000).toFixed(1)}mm:${s.triangles}`).join(" ")); if ("file" in j && "gesture" in j) {
    const key = r.rig.name + "." + j.gesture;
    rigs.set(j.file, r.rig);
    if (r.hold) { holds.set(key, holds.get(key) ?? []); holds.get(key)![j.k] = r.hold; }
    if(r.grips) { if(!grips.has(key))grips.set(key,[]); grips.get(key)![j.k]=r.grips; }
    const contact = contacts.get(key) ?? { feet: [], delta: [] };
    contact.feet[j.k] = r.feet;
    contact.delta[j.k] = r.plant;
    contacts.set(key, contact);
  }
});

const S = 1024, pictures = await atlases(S), people = walkers.map((f, i) => ({ ...rigs.get(f), mean: pictures[i].mean }));
for (const p of people) p.holds = Object.fromEntries([...holds].filter(([k]) => k.startsWith(p.name + ".")).map(([k, v]) => [k.slice(p.name.length + 1), v]));
for (const p of people) {
  p.feet = {};
  p.shift = {};
  p.grips = {};
  for (const { name, count } of SETS) {
    const hands=grips.get(p.name+"."+name);
    if(hands && hands.filter(Boolean).length===count)p.grips[name]=hands;
    const samples = contacts.get(p.name + "." + name);
    if (!samples || samples.feet.length !== count || !samples.feet.every(Boolean)) continue;
    p.feet[name] = samples.feet;
    const offsets = sway(samples.delta);
    if (offsets) p.shift[name] = offsets;
  }
}
const { index, parts } = packMeshes("movers.bin", built, { cars: { ...WHEELS, ...Object.fromEntries(Object.keys(bodies).map(b => b.slice(5)).filter(n => axles.has(n)).map(n => [n, axles.get(n)])), ...(car && { tesla: TESLA }), ...(crown && { crown: SEDAN }) }, paint: crown && pictures[pictures.length - 1].mean[0], sets: SETS, people, size: S });
writeFileSync(join(out, "movers.json"), JSON.stringify(index)); writeFileSync(join(out, "movers.bin"), Buffer.concat(parts)); /* One blank picture if there is none: there is no texture without a layer. */ const none = Buffer.alloc(pictures.length ? 0 : S * S * 4); writeFileSync(join(out, "folk-a.bin"), Buffer.concat([none, ...pictures.map(p => p.a)])); writeFileSync(join(out, "folk-b.bin"), Buffer.concat([none, ...pictures.map(p => p.b)]));
console.log(`${built.length} meshes, ${(parts.reduce((s, p) => s + p.length, 0) / 1e6).toFixed(1)} MB, ${((performance.now() - t0) / 1000).toFixed(1)} s`); console.log(people.map(p => `${p.name} ${p.height.toFixed(2)} m ${p.speed.toFixed(2)} m/s ${p.seconds.toFixed(2)} s mean ${p.mean.map((v: number) => v.toFixed(3))}`).join("\n"));
