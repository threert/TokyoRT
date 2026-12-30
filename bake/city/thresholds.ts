import type { Builder, Placed } from "./build.ts";

type Patch = { x: number; y: number; z: number; c: number; s: number; half: number; reach: number; activity: number };
const bin = (x: number, z: number) => Math.floor(x/3)*65536 + Math.floor(z/3);
const fade = (v: number) => Math.min(1, Math.max(0, v));

/** A threshold gets walked across. A canopy shelters the paving beneath
 *  it and leaves a wetter line at its lip. Heights reject upper storeys.
 *  Positions are in the same frame as the owning mesh, including negative
 *  ones for a building that spans the cell boundary. */
export function thresholds(parts: Placed[],canopies: Builder["canopies"]=[]) {
  const map = new Map<number, Patch[]>();
  const add=(p: Patch)=>{
    const r = Math.hypot(p.half+0.3, p.reach+0.3);
    for (let x=Math.floor((p.x-r)/3); x<=Math.floor((p.x+r)/3); x++)
      for (let z=Math.floor((p.z-r)/3); z<=Math.floor((p.z+r)/3); z++) {
        const k = x*65536+z;
        let list = map.get(k);
        if (!list) map.set(k, list = []);
        list.push(p);
      }
  };
  for (const p of parts) {
    const automatic = p.piece === "door.auto", canopy = p.piece === "shop.awning";
    if (!automatic && !canopy && p.piece !== "door.service" && p.piece !== "door.steel") continue;
    add({
      x:p.x, y:p.y, z:p.z, c:Math.cos(p.turn), s:Math.sin(p.turn),
      half:(automatic || canopy ? 1 : 0.46)*p.sx, reach:canopy ? 0.94*p.sz : automatic ? 1.66 : 1.10,
      activity:canopy ? 0 : automatic ? 1 : p.piece === "door.steel" ? 0.46 : 0.69,
    });
  }
  for(const {x,y,z,turn,half,reach} of canopies)
    add({x,y,z,half,reach,c:Math.cos(turn),s:Math.sin(turn),activity:0});
  return (x: number, y: number, z: number) => {
    let walked = 0, sheltered = 0, drip = 0;
    for (const p of map.get(bin(x,z)) ?? []) {
      const height = p.y-y;
      if (p.activity ? Math.abs(height)>0.36 : height<1.55 || height>3.95) continue;
      const dx = x-p.x, dz = z-p.z;
      const out = dx*p.s + dz*p.c, across = Math.abs(dx*p.c-dz*p.s);
      if (out < -0.08 || out > p.reach+0.26 || across > p.half+0.23) continue;
      const side = fade((p.half+0.15-across)/(p.activity ? 0.48 : 0.24));
      if (p.activity) walked = Math.max(walked, side * p.activity * fade((p.reach-out)/0.97));
      else {
        sheltered = Math.max(sheltered, side * fade((p.reach-out)/0.38));
        drip = Math.max(drip, side * fade(1-Math.abs(out-p.reach)/0.23));
      }
    }
    return { walked, sheltered, drip };
  };
}

// Ground footprints of loose items in the kit, in metres. A bicycle at
// right angles to the wall needs a different clearance from a parallel one.
type Extent = [half: number, deep: number];
const sizes: Record<string, Extent> = {
  "prop.bicycle": [0.90,0.30], "prop.scooter": [0.94,0.36],
  "prop.crates": [0.26,0.25], "prop.cartons": [0.74,0.28], "prop.bags": [0.64,0.60],
  "prop.cone": [0.18,0.18], "prop.pot": [0.20,0.20], "prop.planter": [0.45,0.21],
  "prop.recycling": [0.20,0.20], "prop.vending": [0.50,0.40], "prop.rack": [0.93,0.28],
  "foot.umbrellas": [0.16,0.27], "foot.bin": [0.27,0.54], "foot.pots": [1.13,0.61],
  "foot.bottles": [0.33,0.17],
};
type Point = Pick<Placed,"x"|"y"|"z">;

/** A 90 cm approach to a door, shared by displays and service items. This
 *  uses floor space even if the item is placed by a different frontage. */
export function inApproach(p: Point, d: Placed, half: number, deep: number, turn: number) {
  if (Math.abs(p.y-d.y)>0.40 || Math.abs(p.x-d.x)>3.6 || Math.abs(p.z-d.z)>3.6) return false;
  const c = Math.cos(d.turn), s = Math.sin(d.turn), dx = p.x-d.x, dz = p.z-d.z;
  const depth = dx*s+dz*c, side = dx*c-dz*s;
  const a = Math.abs(Math.cos(d.turn-turn)), b = Math.abs(Math.sin(d.turn-turn));
  return depth > 0.02 && depth < 1.16 + deep*a + half*b && Math.abs(side) < 0.45 + half*a + deep*b;
}

// Floor fittings in kit/interior.ts. The origin of a shelf is its back
// board. For an island or a stool it is the center of the footprint.
const fittings: Record<string, [halfWidth: number, back: number, front: number]> = {
  "in.wall": [0.60,-0.02,0.42], "in.liquor": [0.60,-0.02,0.43],
  "in.books": [0.60,-0.02,0.25], "in.covers": [0.60,-0.02,0.42],
  "in.fridge": [0.45,0,0.72], "in.counter": [0.82,-0.33,0.32],
  "in.bar": [0.75,-0.34,0.24], "in.gondola": [0.60,-0.43,0.43],
  "in.stool": [0.20,-0.2,0.2], "in.table": [0.35,-0.75,0.75],
  "in.rack": [0.62,-0.29,0.29], "in.mannequin": [0.30,-0.21,0.21],
  "in.folded": [0.70,-0.40,0.40], "in.sofa": [0.75,-0.35,0.35],
  "in.desk": [0.70,-0.59,0.59],
};
export const floorFixture = (name: string) => fittings[name.replace(/\d+$/, "")];

/** The first metre inside a shop. Use a separating-axis test so a
 *  diagonal fixture near the jamb can stay when it misses the passage. */
export type Fixture = Pick<Placed,"piece"|"x"|"y"|"z"|"turn"|"sx"|"sz">;
export function inAisle(p: Fixture, d: Point & Pick<Placed,"turn">, gap = 0) {
  if (Math.abs(p.y-d.y)>0.4 || Math.abs(p.x-d.x)>3 || Math.abs(p.z-d.z)>3) return false;
  const shape = floorFixture(p.piece);
  if (!shape) return false;
  const c = Math.cos(d.turn), s = Math.sin(d.turn);
  const a = Math.cos(p.turn-d.turn), b = Math.sin(p.turn-d.turn);
  const dx = p.x-d.x, dz = p.z-d.z, depth = -(dx*s+dz*c);
  if (depth < 0.02) return false;
  const half = shape[0]*p.sx, mid = (shape[1]+shape[2])*p.sz/2, deep = (shape[2]-shape[1])*p.sz/2;
  const x = dx*c-dz*s + mid*b, z = 0.5-depth + mid*a;
  return intersects(x,z,a,b,half,deep,0.45+gap,0.5+gap);
}

export function intersects(x: number, z: number, a: number, b: number, half: number, deep: number, w: number, d: number) {
  const A = Math.abs(a), B = Math.abs(b);
  return Math.abs(x)<w+A*half+B*deep && Math.abs(z)<d+B*half+A*deep &&
    Math.abs(x*a-z*b)<half+w*A+d*B && Math.abs(x*b+z*a)<deep+w*B+d*A;
}

type Ground = (x: number, z: number) => number | undefined;
type Box = (piece: string) => readonly number[];
const merchandise = /^(?:in\.(?:stand|wagon|cartons|covers)|shop\.case|prop\.(?:trolley|standsign|pails|bench))\d*$/;

/** The base of a stepped display is at the back. A rack facing a door
 *  from across a narrow alley can extend into its approach. The kerb
 *  pass has the bounds of the reduced meshes. Allow a margin for parts
 *  lost at that resolution. The report uses the full kit instead. */
export function outsideDoor(p: Fixture, door: Placed, box: readonly number[]) {
  if (Math.abs(p.y-door.y)>0.35) return false;
  const dx = p.x-door.x, dz = p.z-door.z, c = Math.cos(door.turn), s = Math.sin(door.turn);
  const a = Math.cos(p.turn-door.turn), b = Math.sin(p.turn-door.turn);
  const u = (box[0]+box[2])*p.sx/2, v = (box[1]+box[3])*p.sz/2;
  const x = dx*c-dz*s + u*a+v*b, z = dx*s+dz*c - u*b+v*a;
  const half = Math.abs((box[2]-box[0])*p.sx/2)+0.06, deep = Math.abs((box[3]-box[1])*p.sz/2)+0.06;
  return intersects(x,z-0.51,a,b,half,deep,0.46,0.51);
}
/** Last pass after the kerb correction, before soil, far meshes and ray
 *  shells. Try the nearer jamb first. Keep loose stock by the same door
 *  only when it fits and the ground supports it. */
export function keepEntrances(parts: Placed[], ground?: Ground, box?: Box) {
  const doors = parts.filter(p => p.piece.startsWith("door."));
  if (!doors.length) return;
  const extent = (p: Placed) => sizes[p.piece.replace(/\d+$/, "")];
  const relocate = (p: Placed, d: Placed, half: number, deep: number) => {
    if (!ground || half > 0.95) return false;
    const c = Math.cos(d.turn), s = Math.sin(d.turn), dx = p.x-d.x, dz = p.z-d.z;
    const width = d.piece === "door.auto" ? d.sx : 0.47*d.sx;
    const along = Math.max(0.55, width) + half + 0.1, front = Math.max(deep+0.26, Math.min(0.84, dx*s+dz*c));
    const dir = dx*c-dz*s < 0 ? -1 : 1;
    for (const side of [along*dir,-along*dir]) {
      const x = d.x+c*side+s*front, z = d.z-s*side+c*front;
      const y = ground(x,z);
      if (y === undefined || Math.abs(y-p.y)>0.12 || doors.some(e => inApproach({x,y,z},e,half,deep,d.turn))) continue;
      const supported = [-half,0,half].every(u => [-deep,deep,deep+0.83].every(v => {
        const h = ground(x+c*u+s*v,z-s*u+c*v);
        return h !== undefined && Math.abs(h-y) < (v>deep ? 0.18 : 0.07);
      }));
      if (!supported || parts.some(q => {
        if (p === q || Math.abs(q.y-y)>0.60) return false;
        const [a,b] = extent(q) ?? [0.26,0.26];
        return Math.hypot(x-q.x,z-q.z) < Math.hypot(a,b)+Math.hypot(half,deep)+0.08;
      })) continue;
      p.x = x; p.z = z; p.y = y; p.turn = d.turn;
      return true;
    }
    return false;
  };
  const gone = new Set<Placed>();
  // The pot and its foliage are separate instances. Keep them together
  // even if the plant was emitted first or the planter has several pots.
  const leaves = parts.filter(p => p.piece.startsWith("leaf."));
  const planting = (p: Placed) => {
    const kind = p.piece.startsWith("foot.pots") ? "leaf."+p.piece.slice(5)
      : p.piece === "prop.pot" ? "leaf.mound1" : p.piece === "prop.planter" ? "leaf.shrub" : undefined;
    return kind ? leaves.filter(q => q.piece===kind && Math.abs(q.x-p.x)<0.01 && Math.abs(q.z-p.z)<0.01 &&
      Math.abs(q.y-p.y)<0.6) : [];
  };
  const kept: Placed[] = [];
  for (const p of parts) {
    if (p.piece.startsWith("prop.aboard") && doors.some(d => {
      if (Math.abs(p.y-d.y)>0.4) return false;
      const c = Math.cos(d.turn), s = Math.sin(d.turn), dx = p.x-d.x, dz = p.z-d.z;
      const depth = dx*s+dz*c, width = d.piece === "door.auto" ? d.sx : 0.47*d.sx;
      return depth > -0.12 && depth < 1.38 && Math.abs(dx*c-dz*s) < width+0.36;
    })) continue;
    if (p.piece.startsWith("in.") && floorFixture(p.piece) && doors.some(d => inAisle(p,d,0.005))) continue;
    const bounds = extent(p);
    if (bounds || merchandise.test(p.piece)) {
      const shape = box?.(p.piece);
      const half = bounds ? bounds[0]*Math.abs(p.sx) : 0, deep = bounds ? bounds[1]*Math.abs(p.sz) : 0;
      const door = doors.find(d => (bounds && inApproach(p,d,half,deep,p.turn)) || (shape && outsideDoor(p,d,shape)));
      if (door) {
        // Fixed displays stay with their tenant. Never offer a shop's
        // merchandise for sale on the other side of the street.
        const group = planting(p), { x,y,z,turn } = p;
        const moved = bounds && Math.cos(p.turn-door.turn) >= 0 && relocate(p,door,half,deep);
        if (!moved || (shape && doors.some(d => outsideDoor(p,d,shape)))) {
          group.forEach(q => gone.add(q));
          continue;
        }
        for (const q of group) { q.x+=p.x-x; q.y+=p.y-y; q.z+=p.z-z; q.turn+=p.turn-turn; }
      }
    }
    kept.push(p);
  }
  if (kept.length < parts.length) {
    parts.length = 0;
    for (const p of kept) if (!gone.has(p)) parts.push(p);
  }
}
