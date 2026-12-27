import type { Field } from "@threert/sculpt";
import type { MeshData } from "@threert/three/virtual";
import { cars } from "./cars.ts";
import { cycles } from "./cycles.ts";
import { facade } from "./facade.ts";
import { clutter } from "./clutter.ts";
import { foot } from "./foot.ts";
import { interior } from "./interior.ts";
import { rail } from "./rail.ts";
import { relief } from "./relief.ts";
import { roadsigns } from "./roadsigns.ts";
import { street } from "./street.ts";
import { town } from "./town.ts";
import { train } from "./train.ts";
import { bushes } from "./bushes.ts";
import { trees } from "./trees.ts";

export type Piece = {
  /** Sculpted, or made as a mesh. */
  field?: Field;
  mesh?: () => MeshData;
  /** Somebody else's model, to be read first. */
  load?: () => Promise<MeshData>;
  /** Flat things on the sculpture that are finer than its cells, such as writing. */
  films?: () => MeshData;
  /** Many small separate parts: see `BuildOptions.aggregate`. */
  aggregate?: number;
  /** Metres between samples of the sculpture. */
  cell?: number;
  /** Its highlights run over curved sheets: normals count for more when it is simplified. */
  smooth?: boolean;
  /** Width and height of the opening that it fills. */
  size?: [number, number];
  /** It carries pictures: their places on it count when it is simplified. */
  uv?: boolean | number;
  /** Its back is in the wall: triangles that face away from the front are dropped. */
  back?: boolean;
};
export const kit: Record<string, Piece> = { ...facade, ...street, ...cycles, ...roadsigns, ...cars, ...trees, ...bushes, ...interior, ...foot, ...clutter, ...relief, ...town, ...rail, ...train };
