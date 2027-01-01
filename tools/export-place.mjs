// Creator-side Shibuya conversion. This is a bounded, data-only complement
// to the original city. The platform publisher never runs this script.
import { openSync, readSync, readFileSync, closeSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { createDecoded, decodeStep, cutMesh } from "@threert/three/virtual";
import { sliceMesh, slicePrefix } from "@threert/three/virtual/slice-build";
import { unpackSlice } from "@threert/three/virtual/slice";
import { PLACED_BYTES } from "../src/placement.ts";
import { City } from "../bake/city/data.ts";
import { KINDS, Traffic } from "../src/traffic.ts";
import { Net } from "../src/net.ts";
import { unpack } from "../bake/bc7.ts";
import { makeProjection } from "../engine/tools/city/shared/geo.js";
import { EMISSIVE, GLASS, MARKING, SHOPGLASS, SIGN } from "../bake/layers.ts";

const root = resolve(import.meta.dirname, "..");
const use = name => import(pathToFileURL(resolve(process.argv[2] ?? "../Places", "kit", name + ".ts")).href);
const { producer, unity, vertices } = await use("author"), { atlasLayer } = await use("images");
const out = producer(root, join(root, "out/place"));
const city = resolve(root, "city");
const read = name => readFileSync(join(city, name)), json = name => JSON.parse(read(name + ".json"));
const kit = json("kit"), layers = json("layers"), signs = json("signs");
if (kit.file !== "kit.bin") throw Error("Export the self-contained native kit first");
const handles = new Map();
function part(name, offset, length) {
  if (!handles.has(name)) handles.set(name, openSync(join(city, name), "r"));
  const buf = Buffer.allocUnsafeSlow(length);
  for (let i = 0; i < length;) {
    const got = readSync(handles.get(name), buf, i, length-i, offset+i);
    if (!got) throw Error("Missing city data in " + name);
    i += got;
  }
  return buf;
}
// The place has its own origin. The city counts metres from Shinjuku station.
const { latitude, longitude } = out.place.origin;
const [x0, z0] = makeProjection(139.7005, 35.6896).project(longitude, latitude).map(Math.round);
if (x0) throw Error("This exporter moves a place north and south only");
// Traffic starts around the first view.
const [eyeX, eyeY, eyeZ] = out.place.views[0].eye;
const data = name => Uint8Array.from(read(name + ".bin")).buffer;
const network = json("net");
const net = Net.from(network, data("terrain"), data("walk"), data("tops"), network.grades ? data("grades") : undefined);
out.ground(0.25, (x,z) => net.height(x,z+z0) + (net.kind(x,z+z0) === 1 ? 0.15 : 0));
const size = 512, textures = new Map();
function texture(key) {
  if (!textures.has(key)) textures.set(key, textures.size);
  return textures.get(key) + 1;
}
function convert(file, m, error, copies, views, track, roll) {
  const input = part(file, m.offset, slicePrefix(m, error).bytes);
  const slice = sliceMesh(m, input, { error });
  const decoded = createDecoded(slice.record, 1);
  decodeStep(slice.record, 0, unpackSlice(slice), decoded);
  const { position, normal, uv, surf, paint, index } = cutMesh(decoded, 0);
  if (!index.length) throw Error("Empty surface " + m.name);
  const material = new Uint8Array(paint.length);
  for (let i = 0; i < surf.length/4; i++) {
    const k = i*4, n = i*3, layer = surf[k+3] & 127;
    const glass = layer === GLASS || layer === SHOPGLASS || layer === 47;
    const tinted = (surf[k+3] & 128)!==0;
    if (glass) surf.set([38,60,73],k);
    if (layer === 24 && !tinted) {
      surf[k] = Math.max(surf[k],72);
      surf[k+1] = Math.max(surf[k+1],92);
      surf[k+2] = Math.max(surf[k+2],39);
    }
    const atlas = layer < layers.layers.length && layer !== 0 && layer !== 24;
    const sign = layer === SIGN;
    const sheet = paint[k+1];
    surf[k+3] = sign && sheet < signs.layers ? texture("s"+sheet) : atlas ? texture("m"+layer) : 0;
    material[k] = glass ? 25 : layer === MARKING ? 200 : Math.min(245,Math.max(56, paint[k]));
    material[k+1] = (tinted ? 128 : 0) + (glass ? 82 : layer === 23 ? 48 : 0);
    material[k+2] = sign ? Math.max(36,paint[k+3]) : layer === EMISSIVE ? 222 : glass ? 19 : 0;
    material[k+3] = sign ? 255 : atlas ? 179 : 0;
    if (!sign) {
      const flat = Math.abs(normal[n+1]) > 0.8;
      const scale = layers.metres[layer] || 1;
      const u = flat ? position[n] : Math.abs(normal[n]) > Math.abs(normal[n+2]) ? position[n+2] : position[n];
      const v = flat ? -position[n+2] : position[n+1];
      // Wrapped detail maps repeat in local metres. Keep UVs in the common source interval.
      uv[i*2] = Math.max(-4, Math.min(4, u/scale/32));
      uv[i*2+1] = Math.max(-4, Math.min(4, v/scale/32));
    }
  }
  out.mesh({ position, normal, uv, color: surf, material, index, copies, track, roll }, views);
}
// Each view receives just the surveyed outlines outside its detailed cells.
const byKit = new Map(), [west,north,east,south] = out.place.native.bounds;
let count = 0;
for (const row of read("cells.ndjson").toString().trim().split("\n")) {
  const cell = JSON.parse(row), x = cell.x*64, z = cell.z*64-z0;
  if (x >= east || x+64 <= west || z >= south || z+64 <= north) continue;
  count++;
  const views = out.place.views.filter(({ bounds: [a,b,c,d] }) => x<c && x+64>a && z<d && z+64>b).map(v => v.key);
  const copies = unity.slice();
  copies[0] = x; copies[2] = z;
  // Preserve centimetre-level geometry for the core, coarser source data along the outer band.
  convert("near.bin", cell.near, views.length ? 0.012 : 0.055, copies, views);
  const side = cell.side, list = part("side.bin", side.offset+side.placed, side.parts*PLACED_BYTES);
  for (let i = 0; i < list.length; i += PLACED_BYTES) {
    const id = list.readUInt16LE(i+32), source = kit.meshes[id];
    const v = j => list.readFloatLE(i+4*j);
    const c = list.readUInt32LE(i+28), channel = k => ((c >>> k & 255)/255)**2.2;
    const scale = Math.max(Math.abs(v(4)),Math.abs(v(5)),Math.abs(v(6)));
    if (Math.min(Math.abs(v(4)), Math.abs(v(5)), Math.abs(v(6))) < 0.000001) continue;
    const d = Math.max(0, Math.hypot(x+v(0)-12, v(1)-18, z+v(2))-37);
    if (source.radius * scale < d * 0.005 && !views.length) continue;
    if (!byKit.has(id)) byKit.set(id, { positions: [], views: new Set(), distance: Infinity });
    const group = byKit.get(id);
    group.distance = Math.min(group.distance, d/scale);
    for (const key of views) group.views.add(key);
    group.positions.push(x+v(0), v(1), z+v(2), v(3), v(4), v(5), v(6), channel(16), channel(8), channel(0));
  }
}
const span = (a, b) => Math.ceil(b/64) - Math.floor(a/64);
const whole = span(west,east) * span(north+z0,south+z0);
if (count !== whole) throw Error(`This export needs ${whole} complete cells, the city has ${count}`);
for (const [id, group] of byKit) {
  const m = kit.meshes[id];
  if (m.name === "glass.pane") continue;
  const leaves = m.name.startsWith("leaf.");
  convert("kit.bin", m, Math.max(leaves ? 0.12 : 0.016, group.distance*0.003), new Float32Array(group.positions), [...group.views]);
}
// The outside band is deliberately a line drawing. Reuse real survey
// footprints, including the grade and measured height of each building.
const source = new City(join(root,"data/city/tiles",json("area").area));
const outlines=new Map();
for (const tile of source.around(0,z0,0,z0,720)) for (const b of tile.buildings) {
  const z=b.z-z0, x=b.x;
  if (b.height<2 || Math.hypot(x,z)>Math.min(700,310+b.height*7)) continue;
  const X=Math.floor(x/64)*64, Z=Math.floor(b.z/64)*64-z0;
  const keep=out.place.views.filter(({bounds:[a,c,d,f]})=>X>=d || X+64<=a || Z>=f || Z+64<=c);
  if (!keep.length) continue;
  const views=keep.map(v=>v.key), key=views.join("/");
  if (!outlines.has(key)) outlines.set(key,{rings:[],views});
  const {rings}=outlines.get(key);
  for (const [r] of b.polygons) {
    const points=[];
    for(let i=0; i<r.length; i+=2) {
      const u=Math.round(r[i]*10), v=Math.round((r[i+1]-z0)*10);
      if (i && Math.hypot(u-points.at(-2),v-points.at(-1))<8) continue;
      points.push(u,v);
    }
    if (points.length>=6 && points.length<=512) rings.push(points.length/2,Math.round(b.base*10),
      Math.round((b.base+b.height)*10),...points);
  }
}
for (const {views,rings} of outlines.values()) out.add({kind:"survey",rings:new Int16Array(rings)},views);

// Author the large signs as geometry. Each panorama and flight starts at
// the same point in the loop, independent of frame rate or device.
const boards = json("screens").filter(([x,,z])=>x>west && x<east && z-z0>north && z-z0<south);
if (boards.length) {
  const mesh = vertices(8*boards.length,4*boards.length);
  let k = 0;
  for (const [x,y,z,nx,nz,w,h,kind,seed] of boards) {
    const gap = (kind === 2 ? 0 : 0.12) + (kind === 0 ? 0.55 : 0.32);
    const sheet = 24+Math.floor(Math.abs(seed*543.219)%1*12);
    for (const face of [false,true]) {
      const offset = k*4, d = gap+(face?0.023:0), W=w/2+(face?0:0.17), H=h/2+(face?0:0.17);
      for (const [i,[u,v]] of [[-1,-1],[1,-1],[1,1],[-1,1]].entries()) {
        const at=offset+i;
        mesh.position.set([x+nz*W*u+nx*d,y+v*H,z-z0-nx*W*u+nz*d],at*3);
        mesh.normal.set([nx,0,nz],at*3);
        mesh.uv.set([0.5+0.498*u,0.5+0.498*v],at*2);
        mesh.color.set(face?[255,255,255,texture("s"+sheet)]:[44,46,48,0],at*4);
        mesh.material.set(face?[142,0,kind===0?118:65,255]:[188,30,0,0],at*4);
      }
      mesh.index.set([0,1,2,0,2,3].map(i=>i+offset),k++*6);
    }
  }
  out.mesh(mesh);
}

// A finite recording of the local traffic simulation becomes ordinary rigid
// animation data. Destinations never supply scripts to the shared player.
const pack = json("movers");
const kinds = KINDS.filter(k=>["eclass","march","swift"].includes(k.piece));
const traffic = new Traffic(net,34,91,kinds);
const step = 1/30, interval=1/6, samples=720;
for (let i=0;i<57;i++) { traffic.update(eyeX,eyeZ+z0,step,undefined,undefined,eyeY); net.time+=step; }
const tracks = new Map();
for (const [i,c] of traffic.cars.entries()) {
  const kind = kinds[c.kind] ?? kinds[i%kinds.length];
  if (!tracks.has(kind.piece)) tracks.set(kind.piece,{indices:[],tints:[],poses:[]});
  const t=tracks.get(kind.piece);
  t.indices.push(i);
  const paint = c.tint || kind.tints[i%kind.tints.length];
  t.tints.push([16,8,0].map(k=>((paint>>>k&255)/255)**2.2));
}
for (let sample=0;sample<samples;sample++) {
  for (const {indices,poses} of tracks.values()) for (const i of indices) {
    const c=traffic.cars[i], x=(c.fx+c.bx)/2, z=(c.fz+c.bz)/2;
    if (!c.live || x<west || x>east || z-z0<north || z-z0>south) {
      poses.push(0,0,0,0,-1);
      continue;
    }
    const yf=Number.isFinite(c.fy)?c.fy:net.height(c.fx,c.fz), yb=Number.isFinite(c.by)?c.by:net.height(c.bx,c.bz);
    poses.push(x,(yf+yb)/2+0.018,z-z0,Math.atan2(c.bz-c.fz,c.fx-c.bx),Math.max(0,c.gone));
  }
  for (let j=0;j<5;j++) { traffic.update(eyeX,eyeZ+z0,step,undefined,undefined,eyeY); net.time+=step; }
}
let actor=0;
for (const [name,{indices,tints,poses}] of tracks) {
  const id=++actor, count=indices.length;
  const axle=pack.user.cars[name];
  out.add({kind:"track",track:{id,count,interval,samples,poses:new Float32Array(poses)}});
  const item = (piece,error,mount,roll=0) => {
    const copies=new Float32Array(tints.flatMap(tint=>[...mount,1,1,1,...tint]));
    const source=pack.meshes.find(m=>m.name===piece+"."+name);
    convert("movers.bin",source,error,copies,out.all,id,roll);
  };
  item("body",0.007,[0,0,0,0]);
  for (const x of axle.x) for (const side of [-1,1]) item("wheel",0.003,[x,axle.r,axle.z*side,side<0?Math.PI:0],-axle.r*side);
}

for (const [key, first] of textures) {
  const index = Number(key.slice(1)), sign = key[0] === "s", side = sign ? signs.size : layers.size;
  const scale = side * side;
  const original = sign ? unpack(part("signs.bc7", scale*index, scale), side, 1) : part("layers-a.bin", scale*index*4, scale*4);
  const rgba = await atlasLayer(original, size, side);
  out.add({ kind: "atlas", atlas: { size, first, layers: 1, rgba } });
}
for (const fd of handles.values()) closeSync(fd);
out.finish();
