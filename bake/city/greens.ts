// What is planted: one kind to a bed, as a gardener orders it, but no two plants of it alike.
import type { Dice } from "./data.ts";

const TINTS = [0xffffff, 0xeaf0d8, 0xf6e8d0, 0xe4eedc, 0xf0e2d2, 0xdce6d6] as const, LOW = ["leaf.mound1", "leaf.mound2", "leaf.mound3"] as const, ROWS = [[4, "leaf.shrub"], [3, "leaf.shrub3"], [2, "leaf.shrub2"]] as const;
/** A bush of the lower kind. In some places it is holly, in others azalea, or lilyturf that somebody filled a gap with. */
export const low = (d: Dice, bed = d.next()): string => bed < 0.7 ? d.pick(LOW) : bed < 0.9 ? "leaf.mound4" : d.chance(0.7) ? "leaf.lily" : d.pick(LOW);
export const hedgeOf = (d: Dice): string => d.weigh(ROWS);
export const green = (d: Dice): number => d.pick(TINTS);
