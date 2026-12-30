// Records shared by the static world index and the optional street cache.
import type { MeshRecord } from "@threert/three/virtual";

export type Shell = { offset: number; bytes: number; vertices: number; indices: number; min: [number, number, number]; size: [number, number, number] };
export type Flat = Omit<MeshRecord, "name" | "steps"> & { steps: number[] };
/** Cell-local centre x, z, ground height, turn, deck width and depth. */
export type Delivery=[number,number,number,number,number,number];
/** Freestanding display. Local x,z, level foot, turn. */
export type DisplayCase=[number,number,number,number];
// A regular grid of irradiance samples on a horizontal floor. The
// origin is local to its cell. u,v are the full edge vectors in metres.
export type FloorGrid = {
  x: number; y: number; z: number; ux: number; uz: number; vx: number; vz: number;
  columns: number; rows: number;
  /** Only parked bicycle contact grids. Vertical rise along u and v
   * respectively. A level parking spot still carries [0,0]. */
  grade?: [number,number];
};
export type FloorPixels = FloorGrid & { rgba: Uint8Array };
export const FLOOR_LIMIT = 512;
export type CellRecord = {
  x: number; z: number; near: Flat; far: Flat; leaves?: Flat; shade: Shell;
  side: { offset: number; bytes: number; shells: Shell[]; placed: number; parts: number; loads?: Delivery[]; cases?: DisplayCase[];
    floors?: (FloorGrid & { offset: number })[] };
};
export type StreetBlock = { x: number; z: number; cells: CellRecord[] };
export type Focus = { ready: StreetBlock[]; pending: number; busy: number; generated: number; errors: number; disk: number; limit: number };

export function flatMesh({ offset, bytes, center, radius, size, steps }: MeshRecord): Flat {
  const round = (v: number) => +v.toFixed(3);
  // Errors are compared with the cluster tree. Their last bits count too.
  return { offset, bytes, center: center.map(round), radius: round(radius), size: size.map(round), steps: steps.flatMap(s => [s.error, s.clusters, s.vertices, s.refs, s.triangles, s.offset, s.bytes]) } as Flat;
}
