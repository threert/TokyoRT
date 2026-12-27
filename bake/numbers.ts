// Cells name the parts that stand in them by their numbers in the kit. Numbers stay as they are when parts are added: new ones
// go to the end. A cell notes which numbering it was baked with.
import { createHash } from "node:crypto";

/** How many parts there were, and a hash of their names in their order. */
export type Numbering = [count: number, hash: string];
const hash = (names: readonly string[]) => createHash("sha1").update(names.join("\n")).digest("hex").slice(0, 12);
export const numbering = (names: readonly string[]): Numbering => [names.length, hash(names)];
/** Whether numbers given then still mean the same parts. */
export const holds = (names: readonly string[], n?: Numbering) => !!n && n[0] <= names.length && hash(names.slice(0, n[0])) === n[1];
/** `names` with those that had a number before in their old places. Those that are gone leave none, so the numbers behind move. */
export const kept = (names: readonly string[], before: readonly string[]) => { const now = new Set(names), old = before.filter(n => now.has(n)), had = new Set(old); return [...old, ...names.filter(n => !had.has(n))]; };
