import type { MeshRecord } from "@threert/three/virtual";
import type { Asset, Bounds, SceneBudget } from "@threert/three/preview";
import type { Net } from "../net.ts";
import type { screenGroup } from "../screens.ts";

// Places are content. All clients use the same world axes and metre units.
export type Place = {
  key: string; title: string; japanese: string; zh: string;
  /** Inclusive cell addresses. */ cells: Bounds;
  /** Continuous walking area inside those cells, in metres. */ walk: Bounds;
  /** Ground coordinates, yaw clockwise from north, pitch, hour. */ view: [number, number, number, number, number];
};
// A publication target, shared between the static build and runtime admission.
// GPU bytes cover the resident pools and material arrays, not render targets.
export const fieldOfView = (aspect: number) => Math.min(82, Math.max(60, 82 - aspect * 21));
export const PREVIEW_LIMIT: SceneBudget = { transfer: 40e6, unpacked: 240e6, gpu: 320 * 2 ** 20 };
export const STREET_ERROR = 0.025;
export const VEHICLE_ERROR = { body: 0.007, wheel: 0.003, lamp: 0.006 };
export const FLEET = ["nv", "march", "swift", "eclass"] as const;
export const TRAFFIC = { cars: 46, carReach: 120, people: 0, reach: 70 };
export const STREETS: Place[] = [
  { key: "crossing", title: "Shibuya Crossing", japanese: "渋谷スクランブル交差点", zh: "涩谷十字路口", cells: [-1, 51, 0, 52], walk: [-45, 3285, 44, 3370], view: [10, 3340, 308, 4, 15.2] },
  { key: "bridge", title: "Railway Bridge", japanese: "渋谷駅ガード下", zh: "涩谷站铁路桥", cells: [0, 51, 2, 52], walk: [4, 3290, 165, 3370], view: [13, 3341, 92, 4, 15.2] },
  { key: "center-gai", title: "Center-gai", japanese: "渋谷センター街", zh: "涩谷中心街", cells: [-4, 51, 0, 51], walk: [-237, 3273, 46, 3319], view: [-132, 3307.25, 292, 3, 16] },
  { key: "harajuku", title: "Harajuku", japanese: "原宿", zh: "原宿", cells: [7, 35, 8, 36], walk: [464, 2256, 559, 2348], view: [490, 2290, 20, 3, 10] },
];

export type MapInfo = { size: number; layers: number; columns: number; alpha: boolean };
export type Surface = { key: string; record: MeshRecord; sprigs?: true };
export type Block = {
  cells: { x: number; z: number; surface: Surface; placements: string }[];
  kit: Surface[]; pieces: string[]; counts: number[]; net: Parameters<typeof Net.from>[0]; screens: Parameters<typeof screenGroup>[0];
  outlines: number;
};
export type Fleet = { meshes: Surface[]; cars: Record<string, unknown> };
export type Scene = Place & {
  resources: Asset[]; budget: SceneBudget; triangles: number; vertices: number; clusters: number; bufferMiB: number;
};
export type Catalogue = { version: 1; maps: MapInfo[]; scenes: Scene[] };
export type Size = { width: number; height: number; ratio: number };
export type Movement = { forward: number; right: number; dx: number; dy: number; run: boolean };
export type Command = "time" | "weather" | "reset" | "pause" | "resume";
export type Telemetry = { x: number; z: number; yaw: number; fps: number; hour: number; weather: number; triangles: number; activeCars: number; behind: number; pressure: number; share: number };
