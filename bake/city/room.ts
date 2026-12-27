// How high there is room at a place, under elevated roads and the bridges of railways.
import type { City } from "./data.ts";
import { highways } from "./highway.ts";
import { headroom } from "./rail.ts";

const rooms = new WeakMap<City, (x: number, z: number) => number>();
/** Height above the sea of what is overhead, endless under the sky. */
export function overhead(city: City, x: number, z: number): number { let r = rooms.get(city); if (!r) rooms.set(city, r = headroom(city)); return Math.min(highways(city).under(x, z), r(x, z)); }
