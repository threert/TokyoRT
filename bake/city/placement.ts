// Diagnostic annotations for one replay. Identity follows the instance as
// it moves to the kerb or the jamb, even if a neighbor is removed.
import type { Placed } from "./build.ts";
import type { Trade } from "./interior.ts";

export type Stage = "ground" | "building" | "boundary" | "signs" | "street" | "furnishing" |
  "slope" | "rail" | "highway" | "landmark";
export type Context = {
  stage?: Stage;
  building?: number;
  use?: string;
  tenant?: { trade: Trade | "exhibition" | "takeaway"; name: string; sign: "survey" | "generated"; front: string };
  street?: { kind: number; x: number; z: number; source: "map" | "infill" };
  activity?: { shop: boolean; service: boolean; home: boolean; open: boolean; selected: string };
  location?: "lobby" | "station" | "forecourt" | "parking" | "yard";
};

export class PlacementTrace {
  private history = new WeakMap<Placed, { context: Context; x: number; y: number; z: number }>();
  private final?: Placed[];

  /** Inner operations finish first. Preserve what the tenant decided when
   *  the building and cell add their context. */
  tag(parts: Placed[], start: number, context: Context) {
    for (let i = start; i < parts.length; i++) {
      const p = parts[i], old = this.history.get(p);
      if (!old) this.history.set(p, { context, x: p.x, y: p.y, z: p.z });
      else old.context = { ...context, ...old.context };
    }
  }

  /** A fixture replaced after the entrance check can have new instances.
   * Keep the original tenant and building but each new piece's position. */
  inherit(owner: Placed, parts: Placed[], start: number) {
    const entry = this.history.get(owner);
    if (!entry) throw new Error("Missing placement context for " + owner.piece);
    this.tag(parts, start, entry.context);
  }

  finish(parts: Placed[]) { this.final = parts; }

  records(x0: number, z0: number) {
    if (!this.final) throw new Error("Missing replay");
    return this.final.map((p, index) => {
      const cause = this.history.get(p);
      if (!cause?.context.stage) throw new Error("Missing placement context for " + p.piece);
      const moved = cause.x !== p.x || cause.z !== p.z || cause.y !== p.y;
      return {
        index, piece: p.piece,
        position: [x0+p.x, p.y, z0+p.z], turn: p.turn,
        movedFrom: moved ? [x0+cause.x, cause.y, z0+cause.z] : undefined,
        ...cause.context,
      };
    });
  }
}
