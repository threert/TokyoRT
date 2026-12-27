// The city around the camera, without an end that anyone notices. Far off it is one mesh for each two kilometres; those give
// way to quarters of 512 m, these to blocks of 128 m, and blocks to cells of 64 m, which near the eye are their own walls and
// ground, and the parts of the kit as instances. All are virtual: the store refines them by the pixel. One gives way to the
// next as a whole, once everything that comes in its place is on the GPU, at a distance where the two look the same. What is
// known of a quarter is read when the eye comes near it, so a frame's work depends on what is around, not on how large the
// city is. Rays meet shells of the same things, by the same rule at distances of their own.
import * as THREE from "three/webgpu";
import { VirtualBatch, VirtualStore, sizeOf, createDecoded, cutMesh, decodeStep, isVirtual, loadPack, type MeshRecord, type Nearest, type PackIndex, type ReadRange, type VirtualPart } from "@threert/three/virtual";

/** Triangles for rays as shell.ts packs them. */
type Shell = { offset: number; bytes: number; vertices: number; indices: number; min: number[]; size: number[] };
type Flat = Omit<MeshRecord, "name" | "steps"> & { steps: number[] };
type Known = { x: number; z: number; mesh: Flat; rays: Shell; /** Where the list of what lies in it is. */ at?: [number, number] };
type CellRecord = { x: number; z: number; near: Flat; far: Flat; leaves?: Flat; shade: Shell; side: { offset: number; bytes: number; shells: Shell[]; placed: number; parts: number } };
type World = { version: number; /** Metres inside which there is room for the parts of all cells. */ near?: number; cell: number; block: number; quarter: number; district: number; pieces: string[]; /** Those that rays meet as they are. */ crowns?: string[]; capacity: number[]; sizes: Record<string, Record<number, number>>; districts: Known[]; quarters: Known[]; attribution: string[] };

/** A square of the city that is one mesh from afar: a district (3), a quarter (2) or a block (1). */
class Square {
  readonly box: THREE.Box3; readonly record: MeshRecord; readonly shell?: Shell; readonly at?: [number, number];
  distance = Infinity; part?: VirtualPart; /** The square it lies in. */ parent?: Square; children: Square[] = []; cells: Cell[] = [];
  /** What lies in it is drawn in its place. */ open = false; /** Rays meet what lies in it. */ deep = false; /** It is drawn, as itself or as what lies in it. */ on = false;
  rays?: THREE.Mesh; asked = false; called = false;
  readonly level: number; readonly origin: THREE.Vector3;
  constructor(level: number, size: number, k: Known) { this.level = level; this.origin = new THREE.Vector3(k.x * size, 0, k.z * size); this.record = full(k.mesh, ["cell", "block", "quarter", "district"][level]); this.box = boxOf(this.record, this.origin); if (k.rays.indices) this.shell = k.rays; this.at = k.at; }
}
type Side = { rays: THREE.BufferGeometry[]; placed: DataView; /** Quarters of its shell that are still to be unpacked. */ rest: Shell[]; bytes: ArrayBuffer; at: number };
type Cell = {
  key: string; record: CellRecord; origin: THREE.Vector3; box: THREE.Box3; distance: number; near_: MeshRecord; far_: MeshRecord; leaves_?: MeshRecord;
  far?: VirtualPart; leaves?: VirtualPart; near?: VirtualPart; rays?: THREE.Mesh[]; /** Rays meet these, and not the coarser `shade`. */ fine: boolean; side?: Side; asked: boolean; shade?: THREE.Mesh; called: boolean;
  slots?: [number, number][]; /** For each part: metres to the nearest one here. */ nearest?: Float32Array; shown: "none" | "far" | "near"; /** Frames for which there was no room for its parts. */ tries?: number;
};
export type CityOptions = {
  /** Metres inside which a cell is drawn from its parts, if less than the city has room for. */ near?: number;
  /** Metres inside which rays meet a cell as it is drawn from its parts. */ rays?: number;
  /** Metres inside which a block, a quarter, a district is drawn as what lies in it. */ open?: [number, number, number];
};
export type CityMaterials = { tile: THREE.Material; piece: THREE.Material; leaf: THREE.Material; canopy: THREE.Material; glass: THREE.Material; /** What rays meet. */ traced: THREE.Material };
/** The layer of what only rays meet. The sun's shadow camera has to see it. */
export const RAYS = 5;
const PLACED = 40;
/** Leaves by the thousand hide an error that would show along the edge of a wall. */
const FOLIAGE = (globalThis as any).VIEW?.leafy ?? 0.4;
/** Rays from a leaf pass so many metres before they meet anything. To them a bush is a few leaves as large as a hand or two. */
const THICKET = 0.45;
/** Metres inside which rays meet what lies in a block, a quarter, a district; and beyond which they meet nothing. A block is
 *  drawn as its cells just as far: light starts at what is drawn, and would start below the coarser of two streets. */
const DEEP = [0, 380, 800, 1200], LAST = 5200;
/** Triangles that rays may meet at once. With more, the last ones come in nearer. */
export const RAY_TRIANGLES = 11_000_000;
/** How many a tree's crown may have there: with these a leaf is as large as a hand, and the sun comes through between them. */
const CROWN = 160_000;
/** Of those, how many are made ready in one frame. */
const PREPARED = 40_000;

function full(f: Flat, name: string): MeshRecord { const steps: MeshRecord["steps"] = []; for (let i = 0; i < f.steps.length; i += 7) { const [error, clusters, vertices, refs, triangles, offset, bytes] = f.steps.slice(i, i + 7); steps.push({ error, clusters, vertices, refs, triangles, offset, bytes }); } return { ...f, name, steps } as MeshRecord; }
function boxOf(r: MeshRecord, origin: THREE.Vector3) { const s = new THREE.Vector3(...r.size as [number, number, number]).multiplyScalar(0.5), m = new THREE.Vector3(...r.center as [number, number, number]).add(origin); return new THREE.Box3(m.clone().sub(s), m.clone().add(s)); }

/** All placements of one part of the kit in the near cells: a place in the list is free where its matrix is zero. It has all
 *  its places from the start. Parts of a size are one draw, and a list that grows moves all those behind it. */
class Shelf {
  readonly mesh: THREE.InstancedMesh;
  /** The upright cylinder about its foot that holds it: how wide, from where to where. */
  readonly round: readonly [wide: number, low: number, high: number];
  private readonly free: number[] = [];
  private top = 0;
  private lo = Infinity; private hi = -1;
  private readonly data: THREE.InstancedBufferAttribute;
  private readonly capacity: number;
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number, round: Shelf["round"]) {
    this.capacity = capacity;
    this.data = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    geometry.setAttribute("piece", this.data);
    this.round = round;
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.array.fill(0); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.userData.threeRTTraced = false; this.mesh.matrixAutoUpdate = false;
  }
  get used() { return this.top - this.free.length; }
  get left() { return this.capacity - this.top + this.free.length; }
  take(): number { const i = this.free.pop() ?? (this.top < this.capacity ? this.top++ : -1); if (i >= 0) this.touch(i); return i; }
  give(i: number) { this.mesh.instanceMatrix.array.fill(0, i * 16, i * 16 + 16); this.free.push(i); this.touch(i); }
  matrix(i: number) { return (this.mesh.instanceMatrix.array as Float32Array).subarray(i * 16, i * 16 + 16); }
  value(i: number) { return (this.data.array as Float32Array).subarray(i * 4, i * 4 + 4); }
  private touch(i: number) { this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); }
  flush() {
    if (this.hi < 0) return;
    for (const [a, k] of [[this.mesh.instanceMatrix, 16], [this.data, 4]] as const) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * k, (this.hi - this.lo + 1) * k); a.needsUpdate = true; }
    this.lo = Infinity; this.hi = -1;
  }
}

export class CityStream {
  readonly group = new THREE.Group();
  /** What only rays meet. It comes and goes, so it stands last in the scene: rows of the renderer behind it would move. */
  readonly traced = new THREE.Group();
  readonly stats = { near: 0, far: 0, rays: 0, parts: 0, waiting: 0, changes: 0, missing: 0, squares: 0, /** That rays may meet. */ triangles: 0, /** Shells that are being made ready for rays. */ unlit: 0 };
  private readonly districts: Square[] = []; private readonly quarters = new Map<string, Square>();
  /** Those near enough to be looked at in this frame, and the cells among them by distance. */ private readonly live: Square[] = []; private order: Cell[] = []; private around: Cell[] = [];
  private readonly shelves: Shelf[] = [];
  /** All that stands still and is not of the kit. */
  private readonly tiles: VirtualBatch; private readonly canopies: VirtualBatch;
  private readonly near: number; private readonly raysTo: number; private readonly openTo: [number, number, number, number];
  private flying = 0; private turn = 0;
  /** Shells that wait to be ready, and the number of the frame. */ private readonly soon: THREE.Mesh[] = []; private casts = 0;
  /** Shells that have come and are still to be put in: a frame takes a few triangles only. */
  private readonly arrived: (() => void)[] = [];
  /** What rays meet of the leaves of trees, by the number of the part. */
  private readonly crowns = new Map<number, THREE.BufferGeometry>();
  /** For each part: metres to the nearest one of all. */
  private nearest = new Float32Array(0);
  private readonly ahead = new THREE.Vector3(); private readonly last = new THREE.Vector3(NaN);

  private readonly store: VirtualStore; readonly world: World;
  private readonly reads: Record<"near" | "far" | "side" | "afar" | "index", ReadRange>;
  private readonly materials: CityMaterials;

  private constructor(store: VirtualStore, world: World, reads: CityStream["reads"], materials: CityMaterials, o: CityOptions) {
    this.store = store; this.world = world; this.reads = reads; this.materials = materials;
    this.tiles = new VirtualBatch(materials.tile, { userData: { threeRTTraced: false } }); this.canopies = new VirtualBatch(materials.canopy, { userData: { threeRTTraced: false, threeRTRayStart: THICKET } }); this.group.add(this.tiles, this.canopies);
    this.near = Math.min(o.near ?? Infinity, world.near ?? 90); this.raysTo = o.rays ?? 100; this.openTo = [0, ...(o.open ?? [380, 800, 2600])] as [number, number, number, number];
  }

  static async load(store: VirtualStore, base: string, materials: CityMaterials, o: CityOptions = {}): Promise<CityStream> {
    const [world, kit] = await Promise.all([fetch(`${base}/world.json`).then(r => r.json()) as Promise<World>, loadPack(`${base}/kit.json`)]);
    const read = (name: string): ReadRange => async (at, n) => { const r = await fetch(`${base}/${name}.bin`, { headers: { Range: `bytes=${at}-${at + n - 1}` } }); if (!r.ok) throw new Error(`${name}: ${r.status}`); const b = new Uint8Array(await r.arrayBuffer()); return b.length === n ? b : b.subarray(at, at + n); };
    const c = new CityStream(store, world, { near: read("near"), far: read("far"), side: read("side"), afar: read("afar"), index: read("index") }, materials, o);
    await c.stock(kit); c.prepare();
    const n = world.district / world.quarter, by = new Map<string, Square>();
    for (const k of world.districts) { const d = new Square(3, world.district, k); by.set(`${k.x}_${k.z}`, d); c.districts.push(d); d.part = c.stand(c.tiles, d.record, c.reads.afar, d.origin, () => c.shown(d)); }
    for (const k of world.quarters) { const q = new Square(2, world.quarter, k); c.quarters.set(`${k.x}_${k.z}`, q); by.get(`${Math.floor(k.x / n)}_${Math.floor(k.z / n)}`)?.children.push(q); }
    for (const d of c.districts) for (const q of d.children) q.parent = d;
    return c;
  }
  /** Triangles that all that is shown would have at full detail. */
  get full() { let n = this.tiles.triangles + this.canopies.triangles; for (const { mesh, used } of this.shelves) if (isVirtual(mesh.geometry)) n += used * mesh.geometry.record.steps.at(-1)!.triangles; return n; }
  /** Room for all that can be there at once, and a draw for each size of mesh: neither is made on the way. */
  private prepare() {
    const { tile, canopy, piece, leaf } = this.materials, { sizes } = this.world, rooms = [tile, canopy, piece, leaf].map(() => new Map<number, number>());
    const add = (k: number, bucket: number, n: number) => rooms[k].set(bucket, (rooms[k].get(bucket) ?? 0) + n);
    // As many as can be alive at a time: cells within half a kilometre, blocks within one, quarters within three.
    for (const [k, what, most] of [[0, "near", 56], [0, "far", 420], [1, "leaves", 420], [0, "block", 420], [0, "quarter", 260], [0, "district", 1e9]] as const) for (const [b, n] of Object.entries(sizes[what] ?? {})) add(k, +b, Math.min(most, n));
    for (const { mesh } of this.shelves) if (isVirtual(mesh.geometry)) add(mesh.material === leaf ? 3 : 2, sizeOf(mesh.geometry.record.steps.at(-1)!.clusters), mesh.count);
    [tile, canopy, piece, leaf].forEach((m, k) => { m.userData.threeRTRoom = (clusters: number) => rooms[k].get(clusters); });
    this.tiles.warm(rooms[0].keys()); this.canopies.warm(rooms[1].keys());
  }
  /** The parts of one kind in the cells that are loaded: place, turn, width. */
  each(piece: string, f: (x: number, y: number, z: number, turn: number, sx: number) => void) { const k = this.world.pieces.indexOf(piece); for (const c of this.around) if (c.side) { const v = c.side.placed; for (let o = 0; o < v.byteLength; o += PLACED) if (v.getUint16(o + 32, true) === k) f(v.getFloat32(o, true) + c.origin.x, v.getFloat32(o + 4, true), v.getFloat32(o + 8, true) + c.origin.z, v.getFloat32(o + 12, true), v.getFloat32(o + 16, true)); } }
  /** Shells of the cells within `reach` metres, as rays meet them. */
  *shells(eye: THREE.Vector3, reach: number) { for (const c of this.around) if (c.side && !c.side.rest.length && c.box.distanceToPoint(eye) < reach) yield { key: c.key, rays: c.side.rays, x: c.origin.x, z: c.origin.z }; }
  /** Changes whenever `each` may give something else. */
  loaded = 0;
  /** Triangles in the shells there are, and how far they go because of that. */
  private rayCount = 0; private reach = LAST;
  /** Shells of squares on their way. What is near does not wait for them. */
  private shrouds = 0;

  /** The kit: one instanced mesh for each part, with room for the parts of all cells that can be near at once. */
  private async stock(kit: { index: PackIndex; read: ReadRange }) {
    const { capacity: most } = this.world;
    this.nearest = new Float32Array(this.world.pieces.length).fill(Infinity);
    await Promise.all(this.world.pieces.map(async (name, i) => {
      const room = Math.max(16, most[i]);
      if (name === "glass.pane") {
        // Panes are ordinary see-through quads: what is behind them is there.
        const s = new Shelf(new THREE.PlaneGeometry(1, 1), this.materials.glass, room, [1, 0, 1]); s.mesh.castShadow = false; s.mesh.receiveShadow = false; s.mesh.renderOrder = 10;
        this.shelves[i] = s; this.group.add(s.mesh); return;
      }
      const r = kit.index.meshes.find(m => m.name === name)!, d = createDecoded(r, 1);
      decodeStep(r, 0, await kit.read(r.offset, r.steps[0].bytes), d);
      const g = this.store.geometry(r, kit.read, cutMesh(d, r.steps[0].error), { errorScale: name.startsWith("leaf") ? FOLIAGE : 1 }), s = new Shelf(g, name.startsWith("leaf") ? this.materials.leaf : this.materials.piece, room, [Math.hypot(Math.abs(r.center[0]) + r.size[0] / 2, Math.abs(r.center[2]) + r.size[2] / 2), r.center[1] - r.size[1] / 2, r.center[1] + r.size[1] / 2]);
      if (name.startsWith("leaf")) s.mesh.userData.threeRTRayStart = THICKET;
      if (this.world.crowns?.includes(name)) this.crowns.set(i, await crown(kit, r));
      this.shelves[i] = s; this.group.add(s.mesh); this.store.add(s.mesh, () => this.nearest[i]);
    }));
  }

  /** The distance that a square needs its detail for: its own, or that at which it comes back in place of what lies in it. Well
   *  inside of that it needs nothing. */
  private shown(s: Square): number { const limit = this.openTo[s.level]; return !s.open ? s.distance : s.distance < limit * 0.7 ? Infinity : Math.max(s.distance, limit * 0.95); }

  /** Before `store.update`, once a frame. `ms`: how long it may take over what can wait. */
  update(eye: THREE.Vector3, ms = 2) {
    const start = performance.now(), { stats, live } = this, patient = ms > 10, left = () => performance.now() - start < ms;
    stats.triangles = this.rayCount; stats.near = stats.far = stats.rays = stats.parts = stats.waiting = stats.missing = 0;
    for (let n = 0; this.arrived.length && (n === 0 || patient || left()); n++) this.arrived.shift()!();
    live.length = 0; this.order.length = 0; for (const d of this.districts) this.visit(d, eye);
    stats.squares = live.length; this.order.sort((a, b) => a.distance - b.distance);
    this.approach(start, ms, patient);
    // One gives way to what lies in it when all of that is there, and not before. The small ones first.
    for (let i = live.length - 1; i >= 0; i--) {
      const s = live[i], limit = this.openTo[s.level], want = s.distance < limit * (s.open ? 1.12 : 1);
      // It comes back once it is as fine as it has to be, or at any rate when it is far off.
      if (!want && s.open && !(this.resident(s.part) && (s.distance > limit * 1.4 || this.store.replaces(s.part!)))) continue;
      const open: boolean = want && (s.level === 1 ? s.cells.length > 0 && s.cells.every(c => c.shown === "near" || (c.shown === "far" && (s.open || this.store.replaces(c.far!, s.part)))) : s.children.length > 0 && s.children.every(c => c.open || (this.resident(c.part) && (s.open || this.store.replaces(c.part!, s.part)))));
      if (open !== s.open) { s.open = open; stats.changes++; }
    }
    for (const d of this.districts) this.reveal(d, true);
    this.cast(patient); this.release();
    for (const s of this.shelves) s.flush();
    this.tiles.update(); this.canopies.update();
    this.measure(eye, this.order);
  }
  /** Finds what is near enough to matter, and has it come. Small squares stand behind the large ones they lie in. */
  private visit(s: Square, eye: THREE.Vector3) {
    s.distance = s.box.distanceToPoint(eye); this.live.push(s); const limit = this.openTo[s.level], near = s.distance < limit * (s.open ? 1.14 : 1.02);
    if (s.level === 2 && !s.called && s.at && s.distance < limit * 1.35 && this.flying < 16) void this.survey(s);
    for (const c of s.children) {
      if (near && !c.part) c.part = this.stand(this.tiles, c.record, this.reads.afar, c.origin, () => this.shown(c));
      if (c.part || c.children.length || c.cells.length) this.visit(c, eye);
    }
    if (s.level === 1) for (const c of s.cells) { c.distance = c.box.distanceToPoint(eye); if (near || c.far) this.order.push(c); }
  }
  /** Cells: their meshes, their parts, their shells. */
  private approach(start: number, ms: number, patient: boolean) {
    const { stats } = this; let unpack = patient ? 64 : 1;
    for (const c of this.order) {
      if (!c.far) { const from = (eyes: readonly THREE.Vector3[]) => Math.max(c.shown === "near" ? this.near * 0.95 : 0, Math.min(c.box.distanceToPoint(eyes[0]), c.box.distanceToPoint(eyes[1]))); c.far = this.stand(this.tiles, c.far_, this.reads.far, c.origin, from); if (c.leaves_) c.leaves = this.stand(this.canopies, c.leaves_, this.reads.far, c.origin, from, FOLIAGE); }
      const inside = c.distance < this.near * (c.shown === "near" ? 1.2 : 1);
      // Ask for the parts before they are needed.
      if (!c.called && this.flying < 12) void this.dim(c);
      if (c.distance < Math.max(this.raysTo, this.near * 2) && !c.asked && this.flying < 12) void this.fetch(c);
      if (c.distance < this.near * 2 && !c.near && c.side) c.near = this.stand(this.tiles, c.near_, this.reads.near, c.origin);
      if (c.side && !c.rays && c.distance < this.raysTo) c.rays = [...c.side.rays.map(g => this.trace(g, c.origin)), ...this.wooded(c)];
      if (c.rays && c.side!.rest.length && unpack > 0) { unpack--; const { side } = c, g = this.solid(side!.rest.pop()!, side!.bytes, side!.at); if (g) { side!.rays.push(g); c.rays.push(this.trace(g, c.origin)); } }
      // After a leap: the parts that stand where nobody is any more are needed here.
      if (c.shown === "near" && c.distance > this.near * 2) this.show(c, this.resident(c.far) ? "far" : "none");
      const far = this.resident(c.far) && (!c.leaves || this.resident(c.leaves)), want = inside && c.side && c.near && (c.shown === "near" || this.store.replaces(c.near, far ? c.far : undefined)) ? "near" : far ? "far" : c.shown;
      if (want !== c.shown && (want === "far" || (performance.now() - start < ms && this.fits(c)))) this.show(c, want);
      // No places left for its parts: as one mesh it is there at least.
      if (c.shown === "none" && far) this.show(c, "far");
      if (inside && c.shown !== "near" && !c.tries) stats.waiting++;
      if (c.shown === "none") stats.missing++; else stats[c.shown]++;
      if (c.rays || c.shade) stats.rays++;
      if (c.slots) stats.parts += c.slots.length;
    }
  }
  private reveal(s: Square, on: boolean) {
    s.on = on; if (s.part) s.part.visible = on && !s.open; const inner = on && s.open;
    for (const c of s.children) if (c.part || c.on) this.reveal(c, inner);
    for (const c of s.cells) { const as = inner ? c.shown : "none"; if (c.far) c.far.visible = as === "far"; if (c.leaves) c.leaves.visible = as === "far"; if (c.near) c.near.visible = as === "near"; }
  }
  /** Rays: the shell of a square, or those of what lies in it, never both. What takes the place of another is made ready
   *  first, a few triangles a frame and out of the rays' way, and then both change in one frame. */
  private cast(patient: boolean) {
    const { rayCount: n, soon } = this, frame = ++this.casts; soon.length = 0;
    if (n > RAY_TRIANGLES * 0.94) this.reach = Math.max(1800, this.reach * 0.985); else if (n < RAY_TRIANGLES * 0.86) this.reach = Math.min(LAST, this.reach * 1.002);
    const ready = (m: THREE.Mesh) => { const u = m.userData, first = u.kept !== frame; u.kept = frame; if (u.since < frame) return true; if (first) soon.push(m); return false; };
    const all = (list: readonly THREE.Mesh[]) => { let is = true; for (const m of list) if (!ready(m)) is = false; return is; };
    const within = (s: Square, out: THREE.Mesh[] = []) => { for (const c of s.children) if (c.deep) within(c, out); else if (c.rays) out.push(c.rays); for (const c of s.cells) if (c.fine) out.push(...c.rays!); else if (c.shade) out.push(c.shade); return out; };
    const wants: Square[] = [];
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i], limit = DEEP[s.level], d = s.distance;
      for (const c of s.cells) { const fine = !!c.rays && !c.side!.rest.length && c.distance < this.raysTo * 1.25; if (fine !== c.fine && (fine ? all(c.rays!) : c.shade ? ready(c.shade) : !s.deep)) c.fine = fine; }
      const can = s.level === 1 ? s.cells.length > 0 && s.cells.every(c => c.fine || c.shade) : s.children.length > 0 && s.children.every(c => !c.shell || !!c.rays || c.deep), deep = can && d < limit * (s.deep ? 1.12 : 1);
      if (deep !== s.deep && (deep ? all(within(s)) : !can || !s.shell || (!!s.rays && ready(s.rays)))) s.deep = deep;
      // A square lets rays in when all that lies in it is there, so all of it has to come at the same distance: that of the square.
      const far = s.parent ? s.parent.distance / DEEP[s.level + 1] : d / this.reach;
      if (s.shell && !s.asked && far < (s.parent ? 1.15 : 1) && (!s.deep || d > limit * 0.85)) wants.push(s);
      if (s.rays && (far > 1.4 || (s.deep && d < limit * 0.7))) { this.untrace(s.rays); s.rays = undefined; s.asked = false; }
    }
    wants.sort((a, b) => a.distance - b.distance); for (const s of wants.slice(0, 12)) if (this.shrouds < 32) void this.shroud(s);
    const light = (m: THREE.Mesh) => { if (ready(m)) m.userData.lit = frame; };
    for (const d of this.districts) if (d.deep) within(d).forEach(light); else if (d.rays) light(d.rays);
    let room = patient ? Infinity : PREPARED;
    for (const m of soon) if (m.userData.since === undefined) { const { kept, ready: built } = m.geometry.userData, n = kept && built ? 0 : (m.geometry.index?.count ?? 0) / 3; if (n > room && room < PREPARED) continue; m.userData.since = frame; m.geometry.userData.ready = true; room -= n; }
    for (const m of this.traced.children) { const u = m.userData; m.visible = u.kept === frame && u.since !== undefined; u.threeRTTraced = u.lit === frame ? "only" : "soon"; if (!m.visible) u.since = undefined; }
    this.stats.unlit = soon.length;
  }
  /** Lets go of what lies far behind. */
  private release() {
    for (const s of this.live) {
      if (s.level > 1 && !s.open && s.distance > this.openTo[s.level] * 1.3) for (const c of s.children) if (c.part && !c.open) { this.drop(c.part); c.part = undefined; }
      if (s.level === 2 && s.called && s.children.length && s.distance > this.openTo[2] * 2.2 && s.children.every(c => !c.part && !c.rays && !c.cells.some(k => k.far || k.side || k.shade))) { s.children = []; s.called = false; }
      if (s.level === 1) for (const c of s.cells) {
        if (!s.open && s.distance > this.openTo[1] * 1.2 && c.far) { this.show(c, "none"); this.drop(c.far); if (c.leaves) this.drop(c.leaves); c.far = c.leaves = undefined; if (c.shade) this.untrace(c.shade); c.shade = undefined; c.called = c.fine = false; }
        if (c.distance > this.near * 2.5 && c.near && c.shown !== "near") { this.drop(c.near); c.near = undefined; }
        if (c.distance > this.raysTo * 1.25 && c.rays && !c.fine) { for (const m of c.rays) this.untrace(m, true); c.rays = undefined; }
        if (c.distance > this.near * 2.5 && c.side && !c.rays) { for (const g of c.side.rays) g.dispose(); c.side = undefined; c.asked = false; this.around.splice(this.around.indexOf(c), 1); this.loaded++; }
      }
    }
  }
  /** Distances to the parts: the two nearest cells and one more each frame, the others' last ones less a margin. */
  private measure(eye: THREE.Vector3, order: Cell[]) {
    if (this.last.distanceToSquared(eye) < 100) this.ahead.copy(eye).sub(this.last).multiplyScalar(60).add(eye); else this.ahead.copy(eye);
    this.last.copy(eye);
    const full = order.filter(c => c.slots), all = this.nearest.fill(Infinity), other = 2 + this.turn++ % Math.max(1, full.length - 2);
    full.forEach((c, k) => {
      if (k < 2 || k === other || !c.nearest) {
        const near = c.nearest ??= new Float32Array(this.shelves.length); near.fill(Infinity);
        for (const [s, i] of c.slots!) {
          const { round, mesh } = this.shelves[s], m = mesh.instanceMatrix.array, o = i * 16, wide = round[0] * Math.sqrt(Math.max(m[o] * m[o] + m[o + 2] * m[o + 2], m[o + 8] * m[o + 8] + m[o + 10] * m[o + 10])), low = m[o + 13] + round[1] * m[o + 5], high = m[o + 13] + round[2] * m[o + 5];
          for (const e of [eye, this.ahead]) { const across = Math.max(0, Math.sqrt((m[o + 12] - e.x) ** 2 + (m[o + 14] - e.z) ** 2) - wide), up = Math.max(0, low - e.y, e.y - high), d = across * across + up * up; if (d < near[s]) near[s] = d; }
        }
        for (let s = 0; s < near.length; s++) near[s] = Math.sqrt(near[s]);
      }
      const near = c.nearest, away = this.store.away(c.box.getCenter(MIDDLE), 48); for (let s = 0; s < all.length; s++) if (near[s] * away < all[s]) all[s] = near[s] * away;
    });
    for (let s = 0; s < all.length; s++) all[s] = Math.max(0.05, all[s]);
  }
  private resident(m?: VirtualPart) { return !!m?.geometry.resident; }

  /** `nearest`: where it is hidden, the distance at which it may next be seen. It needs no more detail than that. */
  private stand(batch: VirtualBatch, r: MeshRecord, read: ReadRange, origin: THREE.Vector3, nearest?: Nearest, errorScale = 1): VirtualPart {
    const part = batch.place(this.store.geometry(r, read, STUB, { errorScale }), new THREE.Matrix4().setPosition(origin)); this.store.add(part, nearest); return part;
  }
  private drop(p: VirtualPart) { p.batch.withdraw(p); this.store.remove(p); this.store.forget(p.geometry); }

  /** The crowns of the trees of a cell, for rays: one shape to all trees of a kind. */
  private wooded(c: Cell): THREE.Mesh[] {
    const v = c.side!.placed, out: THREE.Mesh[] = [];
    if (this.crowns.size) for (let o = 0; o < v.byteLength; o += PLACED) { const g = this.crowns.get(v.getUint16(o + 32, true)); if (g) out.push(this.trace(g, c.origin, stood(v, o, c.origin, new THREE.Matrix4()))); }
    return out;
  }
  /** What lies in a quarter: its blocks, and their cells. */
  private async survey(q: Square) {
    q.called = true; this.flying++;
    try {
      const list = JSON.parse(new TextDecoder().decode(await this.reads.index(q.at![0], q.at![1]))) as { cells: CellRecord[]; blocks: Known[] }, { block, cell } = this.world, n = block / cell, by = new Map<string, Square>();
      q.children = list.blocks.map(k => { const b = new Square(1, block, k); b.parent = q; by.set(`${k.x}_${k.z}`, b); return b; });
      for (const r of list.cells) { const origin = new THREE.Vector3(r.x * cell, 0, r.z * cell), far = full(r.far, "far"); by.get(`${Math.floor(r.x / n)}_${Math.floor(r.z / n)}`)?.cells.push({ key: `${r.x}_${r.z}`, record: r, origin, box: boxOf(far, origin), distance: Infinity, near_: full(r.near, "near"), far_: far, leaves_: r.leaves && full(r.leaves, "leaves"), asked: false, called: false, fine: false, shown: "none" }); }
    } catch { q.called = false; } finally { this.flying--; }
  }
  /** A shell for rays: position, colour, and in the first texture coordinate the light of its lamps. Its faces are flat. */
  private solid(s: Shell, buf: ArrayBuffer, base: number): THREE.BufferGeometry | undefined {
    const n = s.vertices, o = base + s.offset; if (!n || !s.indices) return undefined; const g = new THREE.BufferGeometry(), wide = n > 65535, tint = new Uint8Array(buf, o, n * 4), index = wide ? new Uint32Array(buf.slice(o + n * 4, o + n * 4 + s.indices * 4)) : new Uint16Array(buf.slice(o + n * 4, o + n * 4 + s.indices * 2)), from = new Uint16Array(buf, o + n * 4 + index.byteLength, n * 3);
    const position = new Float32Array(n * 3), color = new Float32Array(n * 3), glow = new Float32Array(n * 2), [kx, ky, kz] = s.size.map(v => v / 65535), [x, y, z] = s.min;
    for (let i = 0; i < n; i++) { const a = i * 3, b = i * 4, k = tint[b + 3]; position[a] = x + from[a] * kx; position[a + 1] = y + from[a + 1] * ky; position[a + 2] = z + from[a + 2] * kz; color[a] = LINEAR[tint[b]]; color[a + 1] = LINEAR[tint[b + 1]]; color[a + 2] = LINEAR[tint[b + 2]]; glow[i * 2] = k === 255 ? -0.6 : (k / 127) ** 2; }
    g.setAttribute("position", new THREE.BufferAttribute(position, 3)); g.setAttribute("color", new THREE.BufferAttribute(color, 3)); g.setAttribute("uv", new THREE.BufferAttribute(glow, 2)); g.setIndex(new THREE.BufferAttribute(index, 1));
    g.boundingBox = new THREE.Box3(new THREE.Vector3(x, y, z), new THREE.Vector3(x + s.size[0], y + s.size[1], z + s.size[2])); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g;
  }
  private async bytes(read: ReadRange, offset: number, bytes: number): Promise<[ArrayBuffer, number]> { const b = await read(offset, bytes), whole = b.byteOffset & 3 ? b.slice() : b; return [whole.buffer as ArrayBuffer, whole.byteOffset]; }
  private async fetch(c: Cell) {
    c.asked = true; this.flying++;
    try { const s = c.record.side, [bytes, at] = await this.bytes(this.reads.side, s.offset, s.bytes); c.side = { rays: [], rest: s.shells.filter(q => q.indices), bytes, at, placed: new DataView(bytes, at + s.placed, s.parts * PLACED) }; this.around.push(c); this.loaded++; }
    catch { c.asked = false; } finally { this.flying--; }
  }
  private async dim(c: Cell) {
    c.called = true; this.flying++;
    try { const s = c.record.shade, [buf, at] = await this.bytes(this.reads.side, s.offset, s.bytes); this.arrived.push(() => { if (!c.called || c.shade) return; const g = this.solid({ ...s, offset: 0 }, buf, at) ?? new THREE.BufferGeometry(); c.shade = this.trace(g, c.origin); }); }
    catch { c.called = false; } finally { this.flying--; }
  }
  private async shroud(q: Square) {
    q.asked = true; this.shrouds++;
    try { const s = q.shell!, [buf, at] = await this.bytes(this.reads.afar, s.offset, s.bytes); this.arrived.push(() => { if (!q.asked || q.rays) return; if (!this.live.includes(q)) { q.asked = false; return; } const g = this.solid({ ...s, offset: 0 }, buf, at); if (g) q.rays = this.trace(g, q.origin); }); }
    catch { q.asked = false; } finally { this.shrouds--; }
  }
  private trace(g: THREE.BufferGeometry, origin: THREE.Vector3, at?: THREE.Matrix4) {
    this.rayCount += triangles(g);
    const m = new THREE.Mesh(g, this.materials.traced);
    m.matrixAutoUpdate = false; if (at) m.matrix.copy(at); else m.matrix.setPosition(origin); m.layers.set(RAYS); m.castShadow = true; m.receiveShadow = false; m.updateMatrixWorld(true); m.visible = false; this.traced.add(m);
    return m;
  }
  private untrace(o: THREE.Mesh, keep = false) { this.traced.remove(o); this.rayCount -= triangles(o.geometry); if (!keep) o.geometry.dispose(); }

  /** Whether there are places for all the parts of a cell. If not, the furthest cell that has some and is needed less gives them back. */
  private fits(c: Cell) {
    const v = c.side!.placed, need = NEED.length < this.shelves.length ? NEED = new Uint32Array(this.shelves.length) : NEED.fill(0);
    for (let o = 0; o < v.byteLength; o += PLACED) need[v.getUint16(o + 32, true)]++;
    if (this.shelves.every((s, i) => need[i] <= s.left)) return true;
    c.tries = (c.tries ?? 0) + 1;
    const last = this.order.findLast(o => o.shown === "near"); if (last && last.distance > c.distance + 8 && this.resident(last.far)) this.show(last, "far");
    return false;
  }
  private show(c: Cell, what: Cell["shown"]) {
    if (c.shown === "near" && c.slots) { for (const [s, i] of c.slots) this.shelves[s].give(i); c.slots = c.nearest = undefined; }
    if (what === "near") this.place(c);
    c.shown = what; c.tries = 0; this.stats.changes++;
  }
  private place(c: Cell) {
    const v = c.side!.placed, slots: [number, number][] = c.slots = [];
    for (let o = 0; o < v.byteLength; o += PLACED) {
      const piece = v.getUint16(o + 32, true), shelf = this.shelves[piece], i = shelf.take();
      if (i < 0) continue;
      const tint = v.getUint32(o + 28, true); shelf.matrix(i).set(stood(v, o, c.origin).elements);
      shelf.value(i).set([LINEAR[tint >> 16 & 255], LINEAR[tint >> 8 & 255], LINEAR[tint & 255], v.getUint16(o + 34, true) / 65535.5 + (tint >>> 24 & 1)]);
      slots.push([piece, i]);
    }
  }
}
/** How a part stands. What lies on a slope is sheared: it lies on the ground, and what is upright on it stays so. */
function stood(v: DataView, o: number, origin: THREE.Vector3, out = STOOD): THREE.Matrix4 {
  const f = (k: number) => v.getFloat32(o + k * 4, true), cos = Math.cos(f(3)), sin = Math.sin(f(3)), sx = f(4), sy = f(5), sz = f(6), gx = v.getInt16(o + 36, true) / 32767, gz = v.getInt16(o + 38, true) / 32767;
  return out.fromArray([cos * sx, (gx * cos - gz * sin) * sx, -sin * sx, 0, 0, sy, 0, 0, sin * sz, (gx * sin + gz * cos) * sz, cos * sz, 0, f(0) + origin.x, f(1), f(2) + origin.z, 1]);
}
/** A crown for rays, from the steps of its mesh. */
async function crown(kit: { read: ReadRange }, r: MeshRecord): Promise<THREE.BufferGeometry> {
  const n = Math.max(1, r.steps.filter(s => s.triangles <= CROWN).length), last = r.steps[n - 1], bytes = await kit.read(r.offset, last.offset + last.bytes), d = createDecoded(r, n); for (let k = 0; k < n; k++) decodeStep(r, k, bytes.subarray(r.steps[k].offset, r.steps[k].offset + r.steps[k].bytes), d);
  const m = cutMesh(d, last.error), count = m.position.length / 3, color = new Float32Array(count * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) color[i * 3 + k] = LINEAR[m.surf![i * 4 + k]];
  g.setAttribute("position", new THREE.BufferAttribute(m.position, 3)); g.setAttribute("color", new THREE.BufferAttribute(color, 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2)); g.setIndex(new THREE.BufferAttribute(m.index, 1)); g.userData.kept = true; g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
/** Triangles that a shell takes from the rays' share. A crown is there once, for all trees. */
const triangles = (g: THREE.BufferGeometry) => g.userData.kept ? 0 : (g.index?.count ?? 0) / 3;
const STOOD = new THREE.Matrix4();
const MIDDLE = new THREE.Vector3(); let NEED = new Uint32Array(0);
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
/** What three.js sees of a mesh that rays never meet. */
const STUB = { position: new Float32Array(9), normal: new Float32Array(9), uv: new Float32Array(6), surf: new Uint8Array(12), paint: new Uint8Array(12), index: Uint32Array.from([0, 1, 2]) };
