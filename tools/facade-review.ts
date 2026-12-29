import { frontages, type Frontages } from "../bake/streets/frontages.ts";
import { obstacles, standingRoom } from "../bake/streets/standing.ts";
// Reproducible street-level samples. Select the entrance before rendering.
// The unit of sampling is a map square. A door can be in a neighboring
// cell to the one that owns its building.
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { City, WATER, SEA, RAIL, type Shared } from "../bake/city/data.ts";
import { readArchive } from "../bake/streets/archive.ts";
import { blockOf, cellsOf, split } from "../bake/streets/cache.ts";
import { footprint } from "../bake/streets/coverage.ts";
import { directory, readPages } from "../bake/streets/pack.ts";
import { installation, json } from "../bake/streets/install.ts";
import { focusZones, zoneAt, zoneCenter } from "../src/zones.ts";
import { facadeSignal, pixelsPerMetre, scaleSignal, type Region } from "./streets-facades.ts";
import sharp from "sharp";
import { crossingAreas } from "./streets-crossing.ts";

type Camera = { name: string; eye: number[]; look: number[]; fov: number; hour?: number;
  exposure?: number; own?: [number,number]; wet?: number; sun?: [number,number]; door?: string; distance?: number };
const wall = { eye: [1241,1.65,2650], look: [1200,4,2632], fov: 57 };
const shop = { eye: [-40.875214,1.6,3351.496914], look: [-43.238525,1.35,3354.890623], fov: 55 };
export const controls: Camera[] = [
  { name: "aoyama", ...wall },
  { name: "aoyama-low", ...wall, exposure: 0.5 },
  { name: "aoyama-side", ...wall, sun: [-1.64,0.39] },
  { name: "shop", ...shop }, { name: "shop-rain", ...shop, wet: 1 },
  // Original entrance plane. The shop occupies the same bay when the
  // tenant changes. Keep this lens and aim for cross-build comparisons.
  { name: "shelves", eye: [-40.194143,1.693643,3352.296065], look: [-43.238525,1.644970,3354.890623], fov: 55, distance: 4 },
];

export function reviewZones(value?: string) {
  if (value === undefined) return [];
  const ids = value === "focus" ? focusZones(5) : value.split(",");
  if (ids.some(id => !/^[A-I][1-9]$/.test(id)) || new Set(ids).size !== ids.length)
    throw new Error("Use --zones=focus or individual squares such as --zones=E5,F4");
  return ids;
}

type Candidate = { x: number; y: number; z: number; turn: number; kind: string };
export function entranceCamera(q: Candidate, city: Pick<City, "buildingAt"|"kindAt"|"ground">,
    ready: (id: string) => boolean, fronts?: Frontages): Camera | undefined {
  const { x,z,y,turn } = q, distance = 4, px = x+Math.sin(turn)*distance, pz = z+Math.cos(turn)*distance;
  const name = zoneAt(x,z);
  if (!name || zoneAt(px,pz) !== name || !footprint(px,pz,72,ready,fronts)) return;
  const above = y+1.46, h = above-city.ground(px,pz);
  if (!(h>=1.24 && h<=1.94) || [WATER,SEA,RAIL].includes(city.kindAt(px,pz))) return;
  if (!standingRoom(city,px,pz)) return;
  // Reject an intervening building footprint, including the opposite
  // side of a narrow alley. Awnings and street furniture stay in the test.
  for (let i=4; i<=16; i++) if (city.buildingAt(x+(px-x)*i/16,z+(pz-z)*i/16)) return;
  return { name, eye: [px,h,pz], look: [x,above-city.ground(x,z),z], fov: 55, distance, door: q.kind };
}

export async function selectCameras(dir: string, zones: string[]): Promise<Camera[]> {
  if (!zones.length) return controls;
  const fronts=frontages(dir);
  const cfg = installation(dir), seed = join(dir,"seed");
  const files = new Set(readdirSync(seed).filter(f => /^-?\d+_-?\d+\.cell$/.test(f)).map(f => f.slice(0,-5)));
  const blocks = new Set([...files].map(blockOf).filter(id => cellsOf(id).every(c => files.has(c))));
  const city = new City(cfg.areas.map(a => join(dir,"tiles",a)).join("+"), readArchive<Shared>(join(dir,"survey.zst")));
  const { pieces } = json<{ pieces: string[] }>(join(dir,"city/world.json"));
  const obstacle=obstacles(dir,files,cfg.source);
  const choice = new Map<string,{ camera: Camera; score: number }>();
  for (const id of [...blocks].sort()) {
    const [u,v] = split(id);
    if (!zones.some(zone => {
      const p = zoneCenter(zone);
      return Math.max(Math.abs((u+0.5)*128-p.x),Math.abs((v+0.5)*128-p.z)) <= 704;
    })) continue;
    for (const cell of cellsOf(id)) {
      const path = join(seed,cell+".cell"), d = await directory(path), { x,z,side } = d.cell;
      if (d.source !== cfg.source || cell !== x+"_"+z) throw new Error("Unmatched cell "+cell);
      if (!side.parts) continue;
      const b = await readPages(path,d,side.offset+side.placed,side.parts*40);
      const view = new DataView(b.buffer,b.byteOffset,b.byteLength);
      for (let i=0; i<b.length; i+=40) {
        const kind = pieces[view.getUint16(i+32,true)];
        if (!kind?.startsWith("door.")) continue;
        const q = { x: x*64+view.getFloat32(i,true), y: view.getFloat32(i+4,true),
          z: z*64+view.getFloat32(i+8,true), turn: view.getFloat32(i+12,true), kind };
        const zone = zoneAt(q.x,q.z);
        if (!zone || !zones.includes(zone)) continue;
        const p = zoneCenter(zone);
        // Choose a glazed automatic door when one is available. All other
        // entrances have a penalty greater than the grid's half diagonal.
        const score = Math.hypot(p.x-q.x,p.z-q.z) + (kind === "door.auto" ? 0 : 1024);
        if ((choice.get(zone)?.score ?? Infinity) <= score) continue;
        const camera = entranceCamera(q,city,key => blocks.has(key),fronts);
        if (camera) {
          const [x,,z]=camera.eye;
          if(!await obstacle(x,city.ground(x,z),z))choice.set(zone,{camera,score});
        }
      }
    }
  }
  return zones.map(id => {
    const c = choice.get(id);
    if (!c) throw new Error("No suitable permanent entrance in "+id+". Warm that square with its border first.");
    return c.camera;
  });
}

export function regions(camera: Camera): Record<string,Region> {
  if (Object.hasOwn(crossingAreas, camera.name)) return crossingAreas[camera.name];
  if (camera.distance) return { front: camera.name === "shelves" ? [48,224,1104,512] : [248,224,1104,512] };
  if (camera.name.startsWith("aoyama"))
    return { wall:[1352,30,240,320], panel:[1334,177,128,96], display:[482,442,192,144], brick:[490,690,176,80], door:[217,540,176,208] };
  return { opening:[654,302,336,368], threshold:[635,676,352,96], paving:[619,760,416,112], display:[230,354,336,208] };
}

type Audit = Record<string, number | boolean>;
export function ready(s: Audit) {
  return s.home === true && s.settled === true &&
    ["rayMisses","waiting","missing","untraced","uncached","settling","unlit","errors","blocked","pending"].every(k => s[k]===0);
}
export class FacadeReview {
  private states: Audit[] = [];
  private hardware = false;
  readonly shots: (Camera & {file: string})[];
  readonly folder: string;
  error?: string;
  constructor(folder: string, cameras: Camera[]) {
    this.folder = folder;
    mkdirSync(folder,{ recursive:true });
    this.shots = cameras.map(c => ({ hour:14, wet:0, ...c, file:join(folder,c.name+".png") }));
  }
  line(text: string) {
    if (/hardware ray queries: true/i.test(text)) this.hardware = true;
    if (/\[error\]|GPUValidationError|uncaptured (?:Validation|Out of Memory) error|panicked at/i.test(text)) this.error ??= text;
    const match = text.match(/(?:^|\s)street state (\{.*\})\s*$/);
    if (match) try { this.states.push(JSON.parse(match[1])); } catch { this.error = "Unreadable street state"; }
  }
  async check(code: number | null, signal: string | null) {
    if (signal || code !== 0 || this.error) throw new Error(this.error ?? "Capture interrupted");
    if (this.states.length !== this.shots.length) throw new Error("Missing camera observations");
    const results = [];
    for (const [i, shot] of this.shots.entries()) {
      const { data,info:{ width,height } } = await sharp(shot.file).toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject:true });
      if (width !== 1600 || height !== 900) throw new Error("Unexpected capture dimensions");
      const image = { data,width,height }, scale = shot.distance ? pixelsPerMetre(height,shot.fov,shot.distance) : undefined;
      const boxes = Object.fromEntries(Object.entries(regions(shot)).map(([name,rect]) =>
        [name,{ ...facadeSignal(image,rect, Object.hasOwn(crossingAreas,shot.name) ? 8 : 16), pixelsPerMetre:scale, scales:scale && scaleSignal(image,rect,scale) }]));
      results.push({ shot, state:this.states[i], ready:ready(this.states[i]), boxes });
    }
    writeFileSync(join(this.folder,"measurements.json"),JSON.stringify({ hardware:this.hardware,results },null,2)+"\n");
    console.log("Street review saved in",this.folder);
    const incomplete = results.filter(o => !o.ready);
    if (incomplete.length) throw new Error("Review the incomplete views: "+incomplete.map(o=>o.shot.name).join(", "));
  }
}
