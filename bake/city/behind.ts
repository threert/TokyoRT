// Who is behind the windows. A front repeats its windows; what makes no two of them alike is who has rented the rooms: one firm
// takes a floor or three and hangs the same blinds in all its panes, lets them down to about the same height, and in a few of them
// forgets to; the floor above is empty, the next has cupboards against the glass, a clinic has whitened its panes, a bar has blackened them.
// In a block of flats every household has its own curtains.
import { Dice, type Building } from "./data.ts";
import { HABITS, type Habit } from "../layers.ts";

type Weights = readonly (readonly [number, Habit])[];
const HOMES: Weights = [[34, "lace"], [28, "drapes"], [8, "rollers"], [6, "shut"], [5, "empty"], [5, "stacked"], [8, "bare"], [3, "paper"]];
const WORK: Weights = [[15, "bare"], [15, "lit"], [9, "empty"], [9, "stacked"], [6, "film"], [3, "dark"]];
const TRADE: Weights = [[13, "film"], [12, "dark"], [6, "paper"], [11, "dine"], [8, "empty"], [12, "stacked"], [8, "bare"], [12, "lit"], [5, "drapes"]];
const HANGS: Weights = [[30, "roller"], [28, "slats"], [30, "upright"]];
/** How the blinds of one make are used. */
const USES: Record<string, Weights> = {
  roller: [[42, "rollers"], [34, "roller"], [14, "shut"]], slats: [[44, "slats"], [26, "tilted"], [14, "shut"]], upright: [[60, "upright"], [22, "shut"]],
};
/** Of a window by where it is: the habit of who sits there, what all of theirs have in common, and what is its own, in 16 bits (as 0 … 1). */
export type Behind = (x: number, y: number, z: number) => number;
export const seedOf = (h: Habit, common: number, own: number) => (HABITS.indexOf(h) << 12 | Math.min(15, common * 16) << 8 | 16 + Math.min(207, own * 208)) / 65535;

export function behind(q: Building, kind: string, levels: number[]): Behind {
  const n = levels.length, base = new Dice(q.id, 245), house = base.weigh(HANGS), homes = kind === "house" || kind === "flats", trade = kind === "zakkyo", hotel = kind === "hotel", wide = breadth(q) > 24, stay = base.pick(["lace", "drapes"] as const), all = base.next();
  // Firms, floor by floor, in one half of a large house and in the other.
  const firms = [0, 1].map(side => { const out: { hang: string; habit: Habit; common: number }[] = []; for (let k = 0; k < n; k++) { const d = new Dice(q.id, k, side, 247); if (side && (!wide || d.chance(0.4))) { out.push(undefined as never); continue; } if (k > 1 && out[k - 1] && d.chance(trade ? 0.12 : 0.34)) { out.push(out[k - 1]); continue; } const hang = d.chance(trade ? 0.2 : 0.75) ? house : d.weigh(HANGS); out.push({ hang, habit: d.chance(trade ? 0.36 : 0.6) ? d.weigh(USES[hang]) : d.weigh(trade ? TRADE : WORK), common: d.next() }); } return out; });
  return (x, y, z) => {
    let k = 0; while (k + 1 < n && levels[k + 1] < y + 0.35) k++; const one = new Dice(q.id, x * 3, y * 2, z * 3, 249), own = one.next();
    if (homes) { const flat = new Dice(q.id, k, Math.round(x / 5), Math.round(z / 5), 249); return seedOf(flat.weigh(HOMES), flat.next(), own); }
    if (hotel) return seedOf(one.weigh([[60, stay], [14, "shut"], [14, "bare"], [8, "lit"]] as const), all, own);
    if (!k) return seedOf(one.weigh([[4, "lit"], [3, "bare"], [2, "film"]] as const), all, own);
    const firm = firms[x - q.x + (z - q.z) * 0.37 > 0 ? 1 : 0][k] ?? firms[0][k];
    // Somebody always does otherwise.
    return one.chance(0.09) ? seedOf(one.weigh([[3, "bare"], [3, "lit"], [2, "stacked"], [2, firm.hang === "upright" ? "upright" : "rollers"]] as const), one.next(), own) : seedOf(firm.habit, firm.common, own);
  };
}
const breadth = (q: Building) => { let a = Infinity, c = -Infinity; for (const p of q.polygons) for (let i = 0; i < p[0].length; i += 2) { a = Math.min(a, p[0][i]); c = Math.max(c, p[0][i]); } return c - a; };
