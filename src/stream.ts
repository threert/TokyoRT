// The city around the camera, without an end that anyone notices. Far off it is one mesh for each two kilometres; those give
// way to quarters of 512 m, these to blocks of 128 m, and blocks to cells of 64 m, which near the eye are their own walls and
// ground, and the parts of the kit as instances. All are virtual: the store refines them by the pixel. One gives way to the
// next as a whole, once everything that comes in its place is on the GPU, at a distance where the two look the same. What is
// known of a quarter is read when the eye comes near it, so a frame's work depends on what is around, not on how large the
// city is. Rays meet shells of the same things, by the same rule at distances of their own.
import { hypot } from "./hypot.ts";
import { parkingFilter, reservations, type ParkingIndex } from "./parking.ts";
import { PLACED_BYTES as PLACED, parkedContact, streetBoxes, type Contact, type Placements } from "./placement.ts";
import { showing } from "./material.ts";
import { canopyDistance, districtReady, streetPieces, vehicleMinimum } from "./street-budget.ts";
import type { Shelf } from "./packed.ts";
import { RAYS, Shells } from "./shade.ts";
import * as THREE from "three/webgpu";
import { VirtualBatch, VirtualStore, createDecoded, cutMesh, decodeStep, type MeshRecord, type Nearest, type PackIndex, type VirtualCopies, type VirtualGeometry, type VirtualPart } from "@threert/three/virtual";
import { RayGroup, ShapeStream, type RayShape, type ReadRange } from "@threert/three/streaming";

/** Triangles for rays as shell.ts packs them. */
type Shell = { offset: number; bytes: number; vertices: number; indices: number; min: [number, number, number]; size: [number, number, number] };
type Flat = Omit<MeshRecord, "name" | "steps"> & { steps: number[] };
type Known = { x: number; z: number; mesh: Flat; /** Of a block: the crowns of its trees. */ leaves?: Flat; rays: Shell; /** Where the list of what lies in it is. */ at?: [number, number] };
type CellRecord = { x: number; z: number; near: Flat; far: Flat; leaves?: Flat; shade: Shell; side: { offset: number; bytes: number; shells: Shell[]; placed: number; parts: number } };
type World = { version: number; /** Metres inside which there is room for the parts of all cells. */ near?: number; cell: number; block: number; quarter: number; district: number; pieces: string[]; /** Those that rays meet as they are. */ crowns?: string[]; capacity: number[]; sizes: Record<string, Record<number, number>>; districts: Known[]; quarters: Known[]; /** The cells that there are, x and z in turn, if not all of the city has them. */ detail?: number[]; attribution: string[] };

/** A square of the city that is one mesh from afar: a district (3), a quarter (2) or a block (1). */
class Square {
  readonly box: THREE.Box3; readonly record: MeshRecord; readonly leaves_?: MeshRecord; readonly shell?: Shell; readonly at?: [number, number];
  distance = Infinity; part?: VirtualPart; leaves?: VirtualPart; /** The square it lies in. */ parent?: Square; children: Square[] = []; cells: Cell[] = [];
  /** What lies in it is drawn in its place. */ open = false; /** Rays meet what lies in it. */ deep = false; /** It is drawn, as itself or as what lies in it. */ on = false;
  rays?: Shade; asked = false; called = false;
  readonly level: number; readonly origin: THREE.Vector3;
  constructor(level: number, size: number, k: Known) { this.level = level; this.origin = new THREE.Vector3(k.x * size, 0, k.z * size); this.record = full(k.mesh, ["cell", "block", "quarter", "district"][level]); if (k.leaves) this.leaves_ = full(k.leaves, "crowns"); this.box = boxOf(this.record, this.origin); if (k.rays.indices) this.shell = k.rays; this.at = k.at; }
}
/** A shell in the scene of the rays, from `since` on: the number of a frame. They meet it in the frame `lit`. */
type Shade = { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4; triangles: number; shape?: RayShape; since: number; lit: number };
/** What the materials ask for while the sizes of the pieces can be shown. */
const SPANS = () => showing.on ? { instanced: { span: 1 } } : {} as { instanced?: Record<string, number> };
/** The coarser of two while one gives way to the other: `of` as it stands, in a share of its pixels. */
type Ghost = { of: VirtualPart; part: VirtualPart; share: number; /** It comes, and does not go. */ comes: boolean };
/** The parts of a cell, ready to be placed. `reach` has five numbers for each: x, z, how wide it is, from where to where it goes up. */
type Laid = { count: number; piece: Uint16Array; matrix: Float32Array; tint: Float32Array; reach: Float32Array; parked: Contact[]; /** How many places it takes in each of `pools`. */ needs: Uint32Array };
type Side = { rays: THREE.BufferGeometry[]; placed: DataView; laid: Laid; /** Quarters of its shell that nobody has asked for, and how many are not here. */ rest: Shell[]; left: number };
type Cell = {
  key: string; record: CellRecord; origin: THREE.Vector3; box: THREE.Box3; distance: number; near_: MeshRecord; far_: MeshRecord; leaves_?: MeshRecord;
  far?: VirtualPart; leaves?: VirtualPart; near?: VirtualPart; rays?: Shade[]; /** Rays meet these, and not the coarser `shade`. */ fine: boolean; side?: Side; asked: boolean; shade?: Shade; called: boolean;
  /** For each part, where it stands. */ slots?: Int32Array; /** For each part of the kit: metres to the nearest one here. */ nearest?: Float32Array; shown: "none" | "far" | "near"; /** Frames for which there was no room for its parts. */ tries?: number;
};
export type StreetObjects = Pick<CityStream, "each" | "loaded" | "parked" | "spaces">;
export type CityOptions = {
  /** Geometry pool for the whole scene, shared with the fleet. */ poolMiB?: number;
  /** Metres inside which a cell is drawn from its parts, if less than the city has room for. */ near?: number;
  /** Metres inside which rays meet a cell as it is drawn from its parts. */ rays?: number;
  /** Metres inside which a block, a quarter, a district is drawn as what lies in it. */ open?: [number, number, number];
  /** What an error counts for in what is seen from afar, a block, a quarter or a district: with less than 1 there is less to read. */ coarse?: number;
  /** No rays: what they would meet is for the sun's shadow alone, which needs less of it. */ raster?: boolean;
};
export type CityMaterials = { tile: THREE.Material; piece: THREE.Material; leaf: THREE.Material; canopy: THREE.Material; glass: THREE.Material; /** As `tile` and `canopy`, for a share of the pixels. */ passing: THREE.Material; wilting: THREE.Material; /** What rays meet. */ traced: THREE.Material };
/** Seconds in which the coarser of two goes, or comes, over what stands in its place. */
const PASSING = 0.8;
/** So much nearer the eye than it is, in shares of its distance, the coarser one is drawn then: seen from there it is the same, and it is not caught
 *  in the walls of the other. */
const BEFORE = 0.004;
/** Leaves by the thousand hide an error that would show along the edge of a wall. */
const FOLIAGE = (globalThis as any).VIEW?.leafy ?? 1;
/** Paint and rims show an error that a wall would not. */
const PARKED = 3;
/** Rays from a leaf pass so many metres before they meet anything. To them a bush is a few leaves as large as a hand or two. */
const THICKET = 0.45;
/** Metres inside which rays meet what lies in a block, a quarter, a district; and beyond which they meet nothing. A block is
 *  drawn as its cells just as far: light starts at what is drawn, and would start below the coarser of two streets. */
const DEEP = [0, 380, 800, 1200], LAST = 5200;
/** Triangles that rays may meet at once in what streams in. With more, the last ones come in nearer, and then all of them. */
export const RAY_TRIANGLES = 13_000_000;
/** How many a tree's crown may have there: with these a leaf is as large as a hand, and the sun comes through between them. */
const CROWN = 160_000;
/** The same where only shadows are made of it. */
const SHADOWS = { triangles: 2_000_000, last: 900, deep: [0, 190, 420, 800], near: 48, crown: 9_000 };
/** Of those, how many are made ready in one frame where script writes what rays read of them; four times as many where the host does. */
const PREPARED = 40_000;

function full(f: Flat, name: string): MeshRecord { const steps: MeshRecord["steps"] = []; for (let i = 0; i < f.steps.length; i += 7) { const [error, clusters, vertices, refs, triangles, offset, bytes] = f.steps.slice(i, i + 7); steps.push({ error, clusters, vertices, refs, triangles, offset, bytes }); } return { ...f, name, steps } as MeshRecord; }
function boxOf(r: MeshRecord, origin: THREE.Vector3) { const s = new THREE.Vector3(...r.size as [number, number, number]).multiplyScalar(0.5), m = new THREE.Vector3(...r.center as [number, number, number]).add(origin); return new THREE.Box3(m.clone().sub(s), m.clone().add(s)); }

/** A part of the kit. `round`: the upright cylinder about its foot that holds it: how wide, from where to where. */
type Kind = { place(matrix: Float32Array, first: number): number; value(i: number, name: "piece", tint: Float32Array, first: number): void; withdraw(i: number): void; readonly left: number; round: readonly [wide: number, low: number, high: number]; /** The number of its pool: those of one draw share their places. */ pool: number };

/** The window panes: ordinary see-through quads, so that what is behind them is there. A place is free where the matrix is zero. */
export class Panes implements Kind {
  readonly mesh: THREE.InstancedMesh; readonly round = [1, 0, 1] as const; pool = 0;
  private readonly free: number[] = [];
  private top = 0; private lo = Infinity; private hi = -1;
  private readonly data: THREE.InstancedBufferAttribute; private readonly capacity: number;
  constructor(material: THREE.Material, capacity: number) {
    const geometry = new THREE.PlaneGeometry(1, 1); this.capacity = capacity;
    this.data = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4); geometry.setAttribute("piece", this.data);
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity); this.mesh.instanceMatrix.array.fill(0);
    this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false; this.mesh.userData.threeRTTraced = false; this.mesh.renderOrder = 10;
  }
  get left() { return this.capacity - this.top + this.free.length; }
  place(matrix: Float32Array, first: number): number { const i = this.free.pop() ?? (this.top < this.capacity ? this.top++ : -1); if (i >= 0) { this.mesh.instanceMatrix.array.set(matrix.subarray(first, first + 16), i * 16); this.touch(i); } return i; }
  value(i: number, _: "piece", tint: Float32Array, first: number) { this.data.array.set(tint.subarray(first, first + 4), i * 4); this.touch(i); }
  withdraw(i: number) { this.mesh.instanceMatrix.array.fill(0, i * 16, i * 16 + 16); this.free.push(i); this.touch(i); }
  private touch(i: number) { this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); }
  update() {
    if (this.hi < 0) return;
    for (const [a, k] of [[this.mesh.instanceMatrix, 16], [this.data, 4]] as const) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * k, (this.hi - this.lo + 1) * k); a.needsUpdate = true; }
    this.lo = Infinity; this.hi = -1;
  }
}

export class CityStream {
  readonly group = new THREE.Group();
  /** What only rays meet. */
  readonly traced: RayGroup | Shells;
  readonly stats = { near: 0, far: 0, rays: 0, parts: 0, waiting: 0, /** Of those, the ones that one stands in. */ close: 0, changes: 0, missing: 0, squares: 0, /** That rays may meet. */ triangles: 0, /** Shells that are being made ready for rays. */ unlit: 0 };
  private readonly districts: Square[] = []; private readonly quarters = new Map<string, Square>();
  /** Those near enough to be looked at in this frame, and the cells among them by distance. */ private readonly live: Square[] = []; private order: Cell[] = []; private around: Cell[] = [];
  /** The kit, by the number of the part, and one of each pool of places. */
  private kinds: Kind[] = []; private pools: Kind[] = [];
  /** All that stands still: what is not of the kit, and its parts, which a few hundred meshes share by the thousand. */
  private readonly tiles: VirtualBatch; private readonly canopies: VirtualBatch; private readonly pieces: VirtualBatch; private readonly leaves: VirtualBatch; private readonly panes: Panes;
  private readonly near: number; private readonly coarse: number; private readonly raysTo: number; private readonly openTo: [number, number, number, number];
  /** For showing which piece is of what size: 0 a cell, 1 a block, 2 a quarter, 3 a district. */ private readonly spans = new WeakMap<VirtualPart, number>();
  private readonly ghosts: Ghost[] = []; private readonly passing: VirtualBatch; private readonly wilting: VirtualBatch; /** Clusters of the largest mesh that can be one: they share a draw. */ private readonly largest = [0, 0];
  private flying = 0; private turn = 0;
  /** Requests that may be on their way at once. */ private get most() { return this.shapes.direct ? 32 : 12; }
  /** All shells there are, those that wait to be made ready, and the number of the frame. */ private readonly shades = new Set<Shade>(); private soon: Shade[] = []; private casts = 0;
  private readonly shapes: ShapeStream;
  /** What rays meet of the leaves of trees, by the number of the part. */
  private readonly crowns = new Map<number, THREE.BufferGeometry>();
  /** For each part: metres to the nearest one of all. */
  private nearest = new Float32Array(0);
  private readonly pieceIds: number[];
  private readonly ahead = new THREE.Vector3(); private readonly last = new THREE.Vector3(NaN);

  private leafTolerance = 0;
  private readonly store: VirtualStore; readonly world: World;
  private readonly reads: Record<"near" | "far" | "side" | "afar" | "whole" | "index", ReadRange>;
  private readonly materials: CityMaterials;

  private constructor(renderer: THREE.WebGPURenderer, store: VirtualStore, world: World, reads: CityStream["reads"], materials: CityMaterials, o: CityOptions) {
    this.pieceIds = streetPieces(world.pieces, o.raster ? o.poolMiB ?? Infinity : Infinity);
    this.store = store; this.world = world; this.reads = reads; this.materials = materials; this.shapes = new ShapeStream(renderer, { color: LINEAR, first: GLOW });
    this.raster = !!o.raster; this.shading = !this.raster; this.deep = this.raster ? SHADOWS.deep : DEEP; this.most_ = this.raster ? SHADOWS.triangles : RAY_TRIANGLES; this.reach = this.last_ = this.raster ? SHADOWS.last : LAST; this.traced = this.raster ? new Shells() : new RayGroup(materials.traced); this.traced.layers.set(RAYS);
    this.tiles = new VirtualBatch(materials.tile, { userData: { threeRTTraced: false }, sizes: [1024, 4096, 16384, 65536], ...SPANS() }); this.canopies = new VirtualBatch(materials.canopy, { userData: { threeRTTraced: false, threeRTRayStart: THICKET }, sizes: [2048, 16384], ...SPANS() });
    this.pieces = new VirtualBatch(materials.piece, { userData: { threeRTTraced: false }, instanced: { piece: 4 }, sizes: this.raster ? [64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768] : [256, 1024, 4096, 16384, 32768] }); this.leaves = new VirtualBatch(materials.leaf, { userData: { threeRTTraced: false, threeRTRayStart: THICKET }, instanced: { piece: 4 }, sizes: this.raster ? [256, 1024, 4096, 16384, 32768] : [2048, 16384] });
    this.panes = new Panes(materials.glass, Math.max(16, world.capacity[world.pieces.indexOf("glass.pane")] ?? 0));
    this.passing = new VirtualBatch(materials.passing, { userData: { threeRTTraced: false }, instanced: { share: 1, ...SPANS().instanced } }); this.wilting = new VirtualBatch(materials.wilting, { userData: { threeRTTraced: false, threeRTRayStart: THICKET }, instanced: { share: 1, ...SPANS().instanced } });
    this.group.add(this.tiles, this.canopies, this.pieces, this.leaves, this.passing, this.wilting, this.panes.mesh);
    this.near = Math.min(o.near ?? Infinity, world.near ?? 90); this.coarse = o.coarse ?? 1; this.raysTo = o.rays ?? (this.raster ? SHADOWS.near : 100); this.openTo = [0, ...(o.open ?? [380, 800, 2600])] as [number, number, number, number];
  }

  static async load(renderer: THREE.WebGPURenderer, store: VirtualStore, { base, open: read, pack }: Shelf, materials: CityMaterials, o: CityOptions = {}): Promise<CityStream> {
    const [world, kit] = await Promise.all([fetch(`${base}/world.json`).then(r => r.json()) as Promise<World>, pack("kit")]);
    const c = new CityStream(renderer, store, world, { near: read("near"), far: read("far"), side: read("side"), afar: read("afar"), whole: read("whole"), index: read("index") }, materials, o);
    c.prepare(await c.stock(kit));
    const n = world.district / world.quarter, by = new Map<string, Square>();
    for (const k of world.districts) { const d = new Square(3, world.district, k); by.set(`${k.x}_${k.z}`, d); c.districts.push(d); d.part = c.stand(c.tiles, d.record, c.reads.whole, d.origin, () => c.shown(d), c.coarse, d.level); }
    for (const k of world.quarters) { const q = new Square(2, world.quarter, k); c.quarters.set(`${k.x}_${k.z}`, q); by.get(`${Math.floor(k.x / n)}_${Math.floor(k.z / n)}`)?.children.push(q); }
    for (const d of c.districts) for (const q of d.children) q.parent = d;
    return c;
  }
  /** Triangles that all that is shown would have at full detail. */
  get full() { return this.tiles.triangles + this.canopies.triangles + this.pieces.triangles + this.leaves.triangles; }
  /** What draws the parts of the kit. */
  get kit(): THREE.Object3D[] { return [this.pieces, this.leaves, this.panes.mesh]; }
  /** Room for all that can be there at once, and a draw for each size of mesh: neither is made on the way. */
  private prepare(kit: (VirtualGeometry | undefined)[]) {
    const { tile, canopy, piece, leaf } = this.materials, { sizes, pieces, capacity } = this.world, rooms = [tile, canopy, piece, leaf].map(() => new Map<number, number>());
    // A single busy cell can fill a batch even with a tiny viewing radius.
    // Without occlusion history there is no per-cluster visibility allocation.
    // Keep all baked instance slots so a full batch cannot hide the street.
    const pipeline = this.store.pipeline;
    const less = this.raster && "occlusionCulling" in pipeline && pipeline.occlusionCulling ? 0.55 : 1;
    const few = this.raster ? 0.34 : 1;
    const add = (k: number, bucket: number, n: number) => rooms[k].set(bucket, (rooms[k].get(bucket) ?? 0) + n), leafy = (i: number) => pieces[i].startsWith("leaf"), size = (b: VirtualBatch, g: VirtualGeometry) => b.sizeFor(g.record.steps.at(-1)!.clusters);
    // As many as can be alive at a time: cells within half a kilometre, blocks within one, quarters within three.
    for (const [k, what, most] of [[0, "near", 56 * few], [0, "far", 420 * few], [1, "leaves", 420 * few], [1, "crowns", 420], [0, "block", 420], [0, "quarter", 260], [0, "district", 1e9]] as const) for (const [b, n] of Object.entries(sizes[what] ?? {})) add(k, (k ? this.canopies : this.tiles).sizeFor(+b), Math.min(Math.ceil(most), n));
    kit.forEach((g, i) => { if (g) add(leafy(i) ? 3 : 2, size(leafy(i) ? this.leaves : this.pieces, g), Math.max(16, Math.ceil(capacity[i] * less))); });
    [tile, canopy, piece, leaf].forEach((m, k) => { m.userData.threeRTRoom = (clusters: number) => rooms[k].get(clusters); });
    this.tiles.warm(rooms[0].keys()); this.canopies.warm(rooms[1].keys());
    for (const [k, batch, whats] of [[0, this.passing, ["far", "block", "quarter"]], [1, this.wilting, ["leaves", "crowns"]]] as const) { batch.material.userData.threeRTRoom = () => 64; this.largest[k] = Math.max(1, ...whats.flatMap(w => Object.keys(sizes[w] ?? {}).map(Number))); batch.warm([this.largest[k]]); }
    if (!this.raster) this.stand_by();
    // Those of one size and one material share a draw and its places.
    const pools = new Map<string, number>(), pool = (key: string, kind: Kind) => { if (!pools.has(key)) pools.set(key, this.pools.push(kind) - 1); kind.pool = pools.get(key)!; return kind; };
    this.kinds = kit.map((g, i) => {
      if (!g) return pool("panes", this.panes);
      const r = g.record, batch = leafy(i) ? this.leaves : this.pieces, copies: VirtualCopies = batch.copies(g); this.store.add(copies, () => this.nearest[i]);
      return pool(`${leafy(i)} ${size(batch, g)}`, { place: (m, at) => copies.place(m, at), value: (c, name, v, at) => copies.value(c, name, v, at), withdraw: c => copies.withdraw(c), get left() { return copies.left; }, pool: 0, round: [hypot(Math.abs(r.center[0]) + r.size[0] / 2, Math.abs(r.center[2]) + r.size[2] / 2), r.center[1] - r.size[1] / 2, r.center[1] + r.size[1] / 2] });
    });
  }
  /** One crown of each kind stands by, out of the rays' way. What rays read of it is tens of megabytes, too much for the frame in which the first tree comes near. */
  private stand_by() { for (const g of this.crowns.values()) this.traced.place(g, new THREE.Matrix4()); }
  /** Where only shadows are made of the shells, the picture is there before them: nothing is read for them until this is called. */
  shade() { const grow = this.unshaded.splice(0); if (this.shading) return; void Promise.all(grow.map(f => f().catch(e => console.warn(e)))).then(() => { this.stand_by(); this.shading = true; }); }
  private shading = false; private readonly unshaded: (() => Promise<void>)[] = [];
  /** A quiet upload queue can also mean the shells have not arrived yet.
   * Check that the renderer is using the nearby street's own casters through
   * the entire hierarchy, including the shared crowns. Distant districts can wait. */
  get shadowsReady() {
    if (!this.raster) return true;
    if (!this.shading || !this.casts) return false;
    for (const c of this.order) {
      if (c.shown !== "near" || c.distance >= Math.min(this.near, this.raysTo)) continue;
      if (!c.fine || !c.rays || c.rays.some(m => m.shape && m.lit !== this.casts)) return false;
    }
    return true;
  }
  /** The parts of one kind in the cells that are loaded: place, turn, width. */
  each(piece: string, f: (x: number, y: number, z: number, turn: number, sx: number) => void) { const k = this.world.pieces.indexOf(piece); for (const c of this.around) if (c.side) { const v = c.side.placed; for (let o = 0; o < v.byteLength; o += PLACED) if (v.getUint16(o + 32, true) === k) f(v.getFloat32(o, true) + c.origin.x, v.getFloat32(o + 4, true), v.getFloat32(o + 8, true) + c.origin.z, v.getFloat32(o + 12, true), v.getFloat32(o + 16, true)); } }
  private boxes: Placements["boxes"];
  spaces?: readonly Contact[];
  private filterParking?: ReturnType<typeof parkingFilter>;
  reserve(index?: ParkingIndex) {
    this.spaces = reservations(index, this.world, this.boxes);
    this.filterParking = this.spaces ? parkingFilter(index, this.world.pieces) : undefined;
  }
  parked(visit: (contact: Contact) => void, includePreparing = false) {
    for (const c of this.around) if ((includePreparing || c.shown === "near") && c.side) c.side.laid.parked.forEach(visit);
  }
  /** Shells of the cells within `reach` metres, as rays meet them. */
  *shells(eye: THREE.Vector3, reach: number) { for (const c of this.around) if (c.side && !c.side.left && c.box.distanceToPoint(eye) < reach) yield { key: c.key, rays: c.side.rays, x: c.origin.x, z: c.origin.z, placed: c.side.placed, pieces: this.world.pieces, boxes: this.boxes }; }
  /** Is there nothing at all at some place? What stands for it from afar will do. */
  get bare(): boolean { const none = (s: Square): boolean => s.open ? s.children.some(none) || s.cells.some(c => c.shown === "none") : !this.whole(s); return this.districts.some(none); }
  /** A nearby block can still show its parent facade after every street
   * mesh is resident. Only check the region meant to open down to cells. */
  get refiningStreet() {
    return this.store.stats.behind > 0 &&
      this.live.some(s => s.on && !s.open && s.distance < this.openTo[1]);
  }
  /** Can one stand here, or is there only what is seen from afar? */
  detailed(x: number, z: number): boolean { const { cell, detail } = this.world; if (!detail) return true; this.streets ??= new Set(Array.from({ length: detail.length / 2 }, (_, i) => `${detail[i * 2]}_${detail[i * 2 + 1]}`)); return this.streets.has(`${Math.floor(x / cell)}_${Math.floor(z / cell)}`); }
  private streets?: Set<string>;
  /** Changes whenever `each` may give something else. */
  loaded = 0;
  /** Triangles in the shells there are, and how far they go because of that. */
  private rayCount = 0; private reach = LAST; private depth = 1; private readonly raster: boolean; private readonly deep: readonly number[]; private readonly most_: number; private readonly last_: number;
  /** Shells of squares on their way. What is near does not wait for them. */
  private shrouds = 0;

  /** The meshes of the kit. Undefined for the panes, which have none. */
  private stock(kit: { index: PackIndex; read: ReadRange }): Promise<(VirtualGeometry | undefined)[]> {
    this.boxes = streetBoxes(this.world.pieces, kit.index.meshes, this.pieceIds);
    this.nearest = new Float32Array(this.world.pieces.length).fill(Infinity);
    return Promise.all(this.world.pieces.map(async (name, i) => {
      if (name === "glass.pane") return undefined;
      const r = kit.index.meshes.find(m => m.name === name)!, d = createDecoded(r, 1);
      decodeStep(r, 0, await kit.read(r.offset, r.steps[0].bytes), d);
      if (this.world.crowns?.includes(name)) { const grow = async () => { this.crowns.set(i, await crown(kit, r, this.raster ? SHADOWS.crown : CROWN)); }; if (this.raster) this.unshaded.push(grow); else await grow(); }
      const minimumSteps = this.pieceIds[i] === i ? vehicleMinimum(name, r.steps) : 1;
      return this.store.geometry(r, kit.read, cutMesh(d, r.steps[0].error), { minimumSteps, errorScale: name.startsWith("leaf") ? FOLIAGE : name.startsWith("car.") ? PARKED : 1 });
    }));
  }

  /** The distance that a square needs its detail for: its own, or that at which it comes back in place of what lies in it. Well
   *  inside of that it needs nothing. */
  private shown(s: Square): number {
    const limit = this.openTo[s.level];
    if (!s.open) return this.raster && (s.children.length || s.cells.length) ? Math.max(s.distance, limit * 0.8) : s.distance;
    // Give the largest replacement time to arrive as the camera rises.
    if (s.distance < limit * (s.level === 3 ? 0.25 : 0.7)) return Infinity;
    return Math.max(s.distance, limit * 0.95);
  }

  /** Before `store.update`, once a frame, `dt` seconds after the last. `ms`: how long it may take over what can wait. */
  update(eye: THREE.Vector3, dt: number, ms = 2, focalPixels = 0) {
    // Use the last measured pool pressure. The store will still apply visibility,
    // off-axis priority and its ordinary frame and memory limits.
    this.leafTolerance = focalPixels > 0 ? this.store.pixelError * this.store.stats.pressure / focalPixels : 0;
    const start = performance.now(), patient = ms > 10;
    this.stats.triangles = this.rayCount;
    this.shapes.budgetMs = patient ? 20 : ms / 2; this.shapes.update();
    // Drawing and rays take turns: neither is any the worse for a sixtieth of a second.
    const turn = patient ? 0 : this.turns ^= 1;
    if (patient || turn) this.arrange(eye, start, ms, patient);
    if (patient || !turn) { if (this.shading) this.cast(patient); this.release(); }
    this.haunt(eye, dt); this.passing.update(); this.wilting.update();
    this.tiles.update(); this.canopies.update(); this.pieces.update(); this.leaves.update(); this.panes.update();
    this.measure(eye, this.order);
  }
  private turns = 0;
  /** Where one gives way to another all of a sudden the eye jumps to it. So what is drawn from afar lingers a moment over
   *  what takes its place, and is there a moment before that goes. */
  private ghost(of: VirtualPart | undefined, comes: boolean): Ghost | undefined {
    const had = this.ghosts.find(g => g.of === of); if (had) { had.comes = comes; return had; }
    if (!of || !this.resident(of) || this.ghosts.length >= 60) return undefined;
    const leaves = of.batch === this.canopies, part = (leaves ? this.wilting : this.passing).place(of.geometry, of.matrixWorld, this.largest[+leaves]), g = { of, part, share: comes ? 0 : 1, comes };
    part.visible = true; if (showing.on) part.batch.value(part, "span", [this.spans.get(of) ?? 0]); this.ghosts.push(g); return g;
  }
  /** Whether these have come. If not they are on their way. */
  private come(...parts: (VirtualPart | undefined)[]): boolean { let all = true; for (const p of parts) if (p && (this.ghost(p, true)?.share ?? 1) < 1) all = false; if (all) for (const p of parts) if (p) this.rest(p); return all; }
  /** The end of a ghost. */
  private rest(of: VirtualPart) { const k = this.ghosts.findIndex(g => g.of === of); if (k < 0) return; const [{ part }] = this.ghosts.splice(k, 1); part.visible = false; part.batch.withdraw(part); }
  private haunt(eye: THREE.Vector3, dt: number) {
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i], { part, of } = g; g.share = Math.min(1, Math.max(0, g.share + (g.comes ? dt : -dt) / PASSING)); if (g.share === 0) { this.rest(of); continue; }
      const m = of.matrixWorld.elements, to = NEARER; for (let k = 0; k < 16; k++) to[k] = m[k]; for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) to[c * 4 + k] *= 1 - BEFORE;
      to[12] += (eye.x - m[12]) * BEFORE; to[13] += (eye.y - m[13]) * BEFORE; to[14] += (eye.z - m[14]) * BEFORE; part.batch.move(part, to); SHARE[0] = g.share; part.batch.value(part, "share", SHARE);
    }
  }
  /** What is drawn of what. */
  private arrange(eye: THREE.Vector3, start: number, ms: number, patient: boolean) {
    const { stats, live } = this;
    stats.near = stats.far = stats.rays = stats.parts = stats.waiting = stats.close = stats.missing = 0;
    live.length = 0; this.order.length = 0; for (const d of this.districts) this.visit(d, eye);
    stats.squares = live.length; this.order.sort((a, b) => a.distance - b.distance);
    this.approach(start, ms, patient);
    // One gives way to what lies in it when all of that is there, and not before. The small ones first.
    for (let i = live.length - 1; i >= 0; i--) {
      const s = live[i], limit = this.openTo[s.level], want = s.distance < limit * (s.open ? 1.12 : 1);
      // It comes back once it is as fine as it has to be, or at any rate when it is far off.
      if (!want && s.open) {
        if (!this.whole(s)) continue;
        if (s.level === 3 && !districtReady(this.world.district, s.distance, s.part!.geometry.resident!.error, s.record.steps.at(-1)!.error)) continue;
        if (s.distance <= limit * 1.4 && !this.store.replaces(s.part!)) continue;
      }
      const open: boolean = want && (s.level === 1 ? s.cells.length > 0 && s.cells.every(c => c.shown === "near" || (c.shown === "far" && (s.open || this.store.replaces(c.far!, s.part)))) : s.children.length > 0 && s.children.every(c => c.open || (this.whole(c) && (s.open || this.store.replaces(c.part!, s.part)))));
      if (open === s.open) { if (open && s.part && this.ghosts.length) for (const g of this.ghosts) if (g.comes && (g.of === s.part || g.of === s.leaves)) g.comes = false; continue; }
      if (!patient && s.on && s.part) { if (open) { this.ghost(s.part, false); this.ghost(s.leaves, false); } else if (!this.come(s.part, s.leaves)) continue; }
      s.open = open; stats.changes++;
    }
    for (const d of this.districts) this.reveal(d, true);
  }
  /** Finds what is near enough to matter, and has it come. Small squares stand behind the large ones they lie in. */
  private visit(s: Square, eye: THREE.Vector3) {
    s.distance = s.box.distanceToPoint(eye); this.live.push(s); const limit = this.openTo[s.level], near = s.distance < limit * (s.open ? 1.14 : 1.02);
    if (s.level === 2 && !s.called && s.at && s.distance < limit * 1.35 && this.flying < 16) void this.survey(s);
    // By number, here and in what else goes through all of the city in every frame: a loop over a list makes an object each time.
    for (let k = 0; k < s.children.length; k++) {
      const c = s.children[k];
      if (near && !c.part) c.part = this.stand(this.tiles, c.record, this.reads.afar, c.origin, () => this.shown(c), this.coarse, c.level);
      if (near && c.leaves_ && !c.leaves) c.leaves = this.stand(this.canopies, c.leaves_, this.reads.afar, c.origin, this.crownRange(c, () => this.shown(c), "block"), FOLIAGE);
      if (c.part || c.asked || c.children.length || c.cells.length) this.visit(c, eye);
    }
    if (s.level === 1) for (let k = 0; k < s.cells.length; k++) { const c = s.cells[k]; c.distance = c.box.distanceToPoint(eye); if (near || c.far) this.order.push(c); }
  }
  /** Cells: their meshes, their parts, their shells. */
  private approach(start: number, ms: number, patient: boolean) {
    const { stats, most } = this;
    for (const c of this.order) {
      if (!c.far) {
        const from: Nearest = eyes => Math.max(
          c.shown === "near" ? this.near * 0.95 : this.raster && !c.tries ? this.near * 0.6 : 0,
          Math.min(c.box.distanceToPoint(eyes[0]), c.box.distanceToPoint(eyes[1]))
        );
        c.far = this.stand(this.tiles, c.far_, this.reads.far, c.origin, from);
        if (c.leaves_) c.leaves = this.stand(this.canopies, c.leaves_, this.reads.far, c.origin, this.crownRange(c, from, "cell"), FOLIAGE);
      }
      const inside = c.distance < this.near * (c.shown === "near" ? 1.2 : 1);
      // Ask for the parts before they are needed.
      if (c.distance < Math.max(this.raysTo, this.near * 2) && !c.asked && this.flying < most) void this.fetch(c);
      if (c.distance < this.near * 2 && !c.near && c.side) c.near = this.stand(this.tiles, c.near_, this.reads.near, c.origin, /* The eye is in the box of the street it stands in, but nothing touches it. */ this.raster ? eyes => Math.max(2.5, Math.min(c.box.distanceToPoint(eyes[0]), c.box.distanceToPoint(eyes[1]))) : undefined);
      if (this.shading && c.side && !c.rays && c.distance < this.raysTo) c.rays = [...c.side.rays.map(g => this.trace(g, c.origin)), ...this.wooded(c)];
      if (c.rays && c.side!.rest.length) for (const q of c.side!.rest.splice(0)) void this.wall(c, c.side!, q);
      // After a leap: the parts that stand where nobody is any more are needed here.
      if (c.shown === "near" && c.distance > this.near * 2) this.show(c, this.resident(c.far) ? "far" : "none");
      const far = this.resident(c.far) && (!c.leaves || this.resident(c.leaves)), want = inside && c.side && c.near && (c.shown === "near" || this.store.replaces(c.near, far ? c.far : undefined)) ? "near" : far ? "far" : c.shown;
      if (want !== c.shown && (want === "far" ? patient || c.shown !== "near" || !c.near?.visible || this.come(c.far, c.leaves) : performance.now() - start < ms && this.fits(c))) {
        if (want === "near" && c.far?.visible && !patient) { this.ghost(c.far, false); this.ghost(c.leaves, false); }
        this.show(c, want);
      } else if (want === c.shown && want === "near" && this.ghosts.length) for (const g of this.ghosts) if (g.of === c.far || g.of === c.leaves) g.comes = false;
      // No places left for its parts: as one mesh it is there at least.
      if (c.shown === "none" && far) this.show(c, "far");
      if (inside && c.shown !== "near" && !c.tries) { stats.waiting++; if (c.distance < this.near * 0.4) stats.close++; }
      if (c.shown === "none") stats.missing++; else stats[c.shown]++;
      if (c.rays || c.shade) stats.rays++;
      if (c.slots) stats.parts += c.side!.laid.count;
    }
  }
  private reveal(s: Square, on: boolean) {
    s.on = on; if (s.part) s.part.visible = on && !s.open; if (s.leaves) s.leaves.visible = on && !s.open; const inner = on && s.open;
    for (let k = 0; k < s.children.length; k++) { const c = s.children[k]; if (c.part || c.on) this.reveal(c, inner); }
    for (let k = 0; k < s.cells.length; k++) { const c = s.cells[k], as = inner ? c.shown : "none"; if (c.far) c.far.visible = as === "far"; if (c.leaves) c.leaves.visible = as === "far"; if (c.near) c.near.visible = as === "near"; }
  }
  /** Rays: the shell of a square, or those of what lies in it, never both. What takes the place of another is made ready
   *  first, a few triangles a frame and out of the rays' way, and then both change in one frame. */
  private cast(patient: boolean) {
    const { rayCount: n } = this, frame = ++this.casts;
    const most_ = this.most_, least = this.last_ * 0.35;
    if (n > most_ * 0.94) { if (this.reach > least) this.reach = Math.max(least, this.reach * 0.985); else this.depth = Math.max(0.5, this.depth * 0.995); }
    else if (n < most_ * 0.86) { if (this.depth < 1) this.depth = Math.min(1, this.depth * 1.001); else this.reach = Math.min(this.last_, this.reach * 1.002); }
    const ready = (m: Shade) => m.since < frame, all = (list: readonly Shade[]) => list.every(ready);
    const within = (s: Square, out: Shade[] = []) => { for (const c of s.children) if (c.deep) within(c, out); else if (c.rays) out.push(c.rays); for (const c of s.cells) if (c.fine) out.push(...c.rays!); else if (c.shade) out.push(c.shade); return out; };
    const wants: Square[] = [], dark: Cell[] = [];
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i], limit = this.deep[s.level] * this.depth, d = s.distance;
      for (let k = 0; k < s.cells.length; k++) { const c = s.cells[k], fine = !!c.rays && !c.side!.left && c.distance < this.raysTo * 1.25; if (fine !== c.fine && (fine ? all(c.rays!) : c.shade ? ready(c.shade) : !s.deep)) c.fine = fine; }
      const can = s.level === 1 ? s.cells.length > 0 && s.cells.every(c => c.fine || c.shade) : s.children.length > 0 && s.children.every(c => !c.shell || !!c.rays || c.deep), deep = can && d < limit * (s.deep ? 1.12 : 1);
      if (deep !== s.deep && (deep ? all(within(s)) : !can || !s.shell || (!!s.rays && ready(s.rays)))) s.deep = deep;
      // A square lets rays in when all that lies in it is there, so all of it has to come at the same distance: that of the square.
      const far = s.parent ? s.parent.distance / (this.deep[s.level + 1] * this.depth) : d / this.reach;
      if (s.shell && !s.asked && far < (s.parent ? 1.15 : 1) && (!s.deep || d > limit * 0.85)) wants.push(s);
      // The shells of its cells are for this alone, and three times as many triangles as its own.
      if (s.level === 1) for (let k = 0; k < s.cells.length; k++) { const c = s.cells[k]; if (d < limit * 1.15) { if (!c.called) dark.push(c); } else if (c.called && !s.deep && d > limit * 1.4) { if (c.shade) this.untrace(c.shade); c.shade = undefined; c.called = false; } }
      if (s.rays && (far > 1.4 || (s.deep && d < limit * 0.7))) { this.untrace(s.rays); s.rays = undefined; s.asked = false; }
    }
    wants.sort((a, b) => a.distance - b.distance); /* Over a line shadows wait for what throws them. */ const busy = this.raster && this.store.stats.queued > 24; for (const s of wants.slice(0, 12)) if (this.shrouds < (busy ? 2 : 32)) void this.shroud(s);
    dark.sort((a, b) => a.distance - b.distance); for (const c of dark) if (this.flying < (busy ? 2 : this.most)) void this.dim(c); else break;
    const light = (m: Shade) => { if (ready(m)) m.lit = frame; };
    for (const d of this.districts) if (d.deep) within(d).forEach(light); else if (d.rays) light(d.rays);
    for (const m of this.shades) if (m.shape) m.shape.met = m.lit === frame;
    // At least one a frame, however large it is.
    const most = this.shapes.direct ? PREPARED * 4 : PREPARED; let room = patient ? Infinity : most;
    if (this.soon.length) this.soon = this.soon.filter(m => {
      if (!this.shades.has(m)) return false;
      if (m.triangles > room && room < most) return true;
      m.shape = this.traced.place(m.geometry, m.matrix); m.since = frame; room -= m.triangles; return false;
    });
    this.stats.unlit = this.soon.length;
  }
  /** Lets go of what lies far behind. */
  private release() {
    for (const s of this.live) {
      if (s.level > 1 && !s.open && s.distance > this.openTo[s.level] * 1.3) for (let k = 0; k < s.children.length; k++) { const c = s.children[k]; if (c.part && !c.open) { this.drop(c.part); if (c.leaves) this.drop(c.leaves); c.part = c.leaves = undefined; } }
      if (s.level === 2 && s.called && s.children.length && s.distance > this.openTo[2] * 2.2 && s.children.every(c => !c.part && !c.rays && !c.cells.some(k => k.far || k.side || k.shade))) { s.children = []; s.called = false; }
      if (s.level === 1) for (let k = 0; k < s.cells.length; k++) {
        const c = s.cells[k]; if (!s.open && s.distance > this.openTo[1] * 1.2 && c.far) { this.show(c, "none"); this.drop(c.far); if (c.leaves) this.drop(c.leaves); c.far = c.leaves = undefined; if (c.shade) this.untrace(c.shade); c.shade = undefined; c.called = c.fine = false; }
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
        const near = c.nearest ??= new Float32Array(this.kinds.length), { count, piece, reach } = c.side!.laid; near.fill(Infinity);
        for (const { x, y, z } of [eye, this.ahead]) for (let i = 0, o = 0; i < count; i++, o += 5) {
          const dx = reach[o] - x, dz = reach[o + 1] - z, across = Math.max(0, Math.sqrt(dx * dx + dz * dz) - reach[o + 2]), up = Math.max(0, reach[o + 3] - y, y - reach[o + 4]), d = across * across + up * up, s = piece[i];
          if (d < near[s]) near[s] = d;
        }
        for (let s = 0; s < near.length; s++) near[s] = Math.sqrt(near[s]);
      }
      const near = c.nearest, away = this.store.away(c.box.getCenter(MIDDLE), 48); for (let s = 0; s < all.length; s++) if (near[s] * away < all[s]) all[s] = near[s] * away;
    });
    for (let s = 0; s < all.length; s++) all[s] = Math.max(0.05, all[s]);
  }
  private resident(m?: VirtualPart) { return !!m?.geometry.resident; }
  private whole(s: Square) { return this.resident(s.part) && (!s.leaves || this.resident(s.leaves)); }

  /** Hidden parents keep their usual distance. A street that is already showing
   * its individual trees should not also refine the stand-in behind them. */
  private crownRange(group: Cell | Square, from: Nearest, kind: "block" | "cell"): Nearest {
    return eyes => {
      const d = from(eyes);
      return group.leaves?.visible ? canopyDistance(d, this.leafTolerance, kind) : d;
    };
  }

  /** `nearest`: where it is hidden, the distance at which it may next be seen. It needs no more detail than that. */
  private stand(batch: VirtualBatch, r: MeshRecord, read: ReadRange, origin: THREE.Vector3, nearest?: Nearest, errorScale = 1, size = 0): VirtualPart {
    const part = batch.place(this.store.geometry(r, read, STUB, { errorScale }), new THREE.Matrix4().setPosition(origin)); this.store.add(part, nearest); if (showing.on) { batch.value(part, "span", [size]); this.spans.set(part, size); } return part;
  }
  private drop(p: VirtualPart) { this.rest(p); p.batch.withdraw(p); this.store.remove(p); this.store.forget(p.geometry); }

  /** The crowns of the trees of a cell, for rays: one shape to all trees of a kind. */
  private wooded(c: Cell): Shade[] {
    const v = c.side!.placed, out: Shade[] = [];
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
  private shell(read: ReadRange, s: Shell, base = 0, keep = false): Promise<THREE.BufferGeometry> {
    const { vertices, indices, min, size } = s; if (!vertices || !indices) return Promise.resolve(new THREE.BufferGeometry());
    return this.shapes.load(read, { offset: base + s.offset, bytes: vertices * 10 + indices * (vertices > 65535 ? 4 : 2), vertices, indices, min, size }, { keep });
  }
  private async fetch(c: Cell) {
    c.asked = true; this.flying++;
    try { const s = c.record.side, b = (await this.reads.side(s.offset + s.placed, s.parts * PLACED)).slice(), rest = s.shells.filter(q => q.indices); c.side = { rays: [], rest, left: rest.length, ...this.lay(new DataView(b.buffer), c.origin) }; this.around.push(c); this.loaded++; }
    catch { c.asked = false; } finally { this.flying--; }
  }
  /** One of the shells of a cell that rays meet up close. */
  private async wall(c: Cell, side: NonNullable<Cell["side"]>, s: Shell) {
    const g = await this.shell(this.reads.side, s, c.record.side.offset, true).catch(() => undefined); side.left--; if (!g) return;
    if (c.side !== side) { g.dispose(); return; } side.rays.push(g); c.rays?.push(this.trace(g, c.origin));
  }
  private async dim(c: Cell) {
    c.called = true; this.flying++;
    try { const g = await this.shell(this.reads.side, c.record.shade); if (!c.called || c.shade) g.dispose(); else c.shade = this.trace(g, c.origin); }
    catch { c.called = false; } finally { this.flying--; }
  }
  private async shroud(q: Square) {
    q.asked = true; this.shrouds++;
    try { const g = await this.shell(q.level === 3 ? this.reads.whole : this.reads.afar, q.shell!); if (!q.asked || q.rays || !this.live.includes(q)) { g.dispose(); if (!q.rays) q.asked = false; } else q.rays = this.trace(g, q.origin); }
    catch { q.asked = false; } finally { this.shrouds--; }
  }
  private trace(geometry: THREE.BufferGeometry, origin: THREE.Vector3, matrix = new THREE.Matrix4().setPosition(origin)): Shade {
    // There may be nothing in it, and a crown is there once, for all trees.
    const m: Shade = { geometry, matrix, triangles: geometry.userData.kept ? 0 : (geometry.index?.count ?? 0) / 3, since: geometry.index ? Infinity : 0, lit: 0 };
    this.rayCount += m.triangles; this.shades.add(m); if (geometry.index) this.soon.push(m);
    return m;
  }
  private untrace(m: Shade, keep = false) { this.shades.delete(m); if (m.shape) this.traced.withdraw(m.shape); this.rayCount -= m.triangles; if (!keep) m.geometry.dispose(); }

  /** Whether there are places for all the parts of a cell. If not, the furthest cell that has some and is needed less gives them back. */
  private fits(c: Cell) {
    const { needs } = c.side!.laid;
    if (this.pools.every((p, i) => needs[i] <= p.left)) return true;
    c.tries = (c.tries ?? 0) + 1;
    const last = this.order.findLast(o => o.shown === "near"); if (last && last.distance > c.distance + 8 && this.resident(last.far)) this.show(last, "far");
    return false;
  }
  private show(c: Cell, what: Cell["shown"]) {
    if (c.shown === "near" && c.slots) { const { piece } = c.side!.laid; c.slots.forEach((at, i) => { if (at >= 0) this.kinds[piece[i]].withdraw(at); }); c.slots = c.nearest = undefined; }
    if (what === "near") {
      const { count, piece, matrix, tint } = c.side!.laid, slots = c.slots = new Int32Array(count);
      for (let i = 0; i < count; i++) { const kind = this.kinds[piece[i]], at = slots[i] = kind.place(matrix, i * 16); if (at >= 0) kind.value(at, "piece", tint, i * 4); }
    }
    c.shown = what; c.tries = 0; this.stats.changes++;
  }
  /** Works out where the parts of a cell stand, before they are needed. */
  private lay(v: DataView, origin: THREE.Vector3): Pick<Side, "placed" | "laid"> {
    if (this.filterParking) v = this.filterParking(v, origin.x, origin.z);
    const parked: Contact[] = [];
    const count = v.byteLength / PLACED, piece = new Uint16Array(count), matrix = new Float32Array(count * 16), tint = new Float32Array(count * 4), reach = new Float32Array(count * 5), needs = new Uint32Array(this.pools.length);
    for (let i = 0, o = 0; i < count; i++, o += PLACED) {
      const k = piece[i] = this.pieceIds[v.getUint16(o + 32, true)], c = v.getUint32(o + 28, true), { round: [wide, low, high], pool } = this.kinds[k], m = stood(v, o, origin).elements;
      const box = this.boxes?.[k];
      if (box && this.world.pieces[k].startsWith("car.")) parked.push(parkedContact(box, m));
      needs[pool]++; matrix.set(m, i * 16); tint.set([LINEAR[c >> 16 & 255], LINEAR[c >> 8 & 255], LINEAR[c & 255], v.getUint16(o + 34, true) / 65535.5 + (c >>> 24 & 1)], i * 4);
      reach.set([m[12], m[14], wide * Math.sqrt(Math.max(m[0] * m[0] + m[2] * m[2], m[8] * m[8] + m[10] * m[10])), m[13] + low * m[5], m[13] + high * m[5]], i * 5);
    }
    return { placed: v, laid: { count, piece, matrix, tint, reach, needs, parked } };
  }
}
/** How a part stands. What lies on a slope is sheared: it lies on the ground, and what is upright on it stays so. */
export function stood(v: DataView, o: number, origin: THREE.Vector3, out = STOOD): THREE.Matrix4 {
  const f = (k: number) => v.getFloat32(o + k * 4, true), cos = Math.cos(f(3)), sin = Math.sin(f(3)), sx = f(4), sy = f(5), sz = f(6), gx = v.getInt16(o + 36, true) / 32767, gz = v.getInt16(o + 38, true) / 32767;
  return out.fromArray([cos * sx, (gx * cos - gz * sin) * sx, -sin * sx, 0, 0, sy, 0, 0, sin * sz, (gx * sin + gz * cos) * sz, cos * sz, 0, f(0) + origin.x, f(1), f(2) + origin.z, 1]);
}
/** A crown for rays, from the steps of its mesh. */
async function crown(kit: { read: ReadRange }, r: MeshRecord, most: number): Promise<THREE.BufferGeometry> {
  const n = Math.max(1, r.steps.filter(s => s.triangles <= most).length), last = r.steps[n - 1], bytes = await kit.read(r.offset, last.offset + last.bytes), d = createDecoded(r, n); for (let k = 0; k < n; k++) decodeStep(r, k, bytes.subarray(r.steps[k].offset, r.steps[k].offset + r.steps[k].bytes), d);
  const m = cutMesh(d, last.error), count = m.position.length / 3, color = new Float32Array(count * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) color[i * 3 + k] = LINEAR[m.surf![i * 4 + k]];
  g.setAttribute("position", new THREE.BufferAttribute(m.position, 3)); g.setAttribute("color", new THREE.BufferAttribute(color, 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2)); g.setIndex(new THREE.BufferAttribute(m.index, 1)); g.userData.kept = true; g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
const STOOD = new THREE.Matrix4();
const MIDDLE = new THREE.Vector3(), NEARER = new Float32Array(16), SHARE = [0];
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
/** The light of a shell's lamps. The last one is a window with somebody at home, see `tracedMaterial`. */
const GLOW = Float32Array.from({ length: 256 }, (_, k) => k === 255 ? -0.6 : (k / 127) ** 2);
/** What three.js sees of a mesh that rays never meet. */
export const STUB = { position: new Float32Array(9), normal: new Float32Array(9), uv: new Float32Array(6), surf: new Uint8Array(12), paint: new Uint8Array(12), index: Uint32Array.from([0, 1, 2]) };
