// Approximate above-ground footprints in the street survey. "mouth" points to
// the open end of each staircase. The station labels follow the map. Cold air
// outlets and clear roof depths are construction estimates, not a station plan.
import type { PlanPoint } from "./crossings.ts";

export type Entrance = {
  station: string; exit: string; back: PlanPoint; mouth: PlanPoint;
  width: number; stack?: boolean;
};
export const entrances: Entrance[] = [
  { station: "渋谷", exit: "A6a", back: [-40.6, 3323.02], mouth: [-24.76, 3321.96], width: 3.26 },
  { station: "渋谷", exit: "A6b", back: [-7.75, 3318.68], mouth: [2.69, 3317.82], width: 3.16, stack: true },
  { station: "渋谷", exit: "A7a", back: [35.89, 3333.14], mouth: [23.91, 3330.84], width: 2.97 }
];

export type Arcade = { left: PlanPoint; right: PlanPoint; text: string; height: number };
export const arcades: Arcade[] = [
  { left: [-24.25, 3317.67], right: [-17.31, 3312.58], text: "渋谷センター街", height: 5.95 }
];

// Paths inferred for the street scene, never a navigation survey. Endpoints
// are on existing warning pads. The short section past the corner bookshop
// follows the sight line in Syced's September 2024 photograph. Intermediate
// points join the two crossings on the mapped walk, clear of the stair and tree.
export const guidanceLines: PlanPoint[][] = [[
  [-90.22,3326.41], [-90.63,3323.2], [-71,3322.37], [-55,3319.95],
  [-44,3319.41], [-38.32,3317.22], [-34.9,3316.14], [-30.5,3315.79], [-26.3,3315.3],
  [-22.59,3317.56], [-21.19,3321.95], [-22.35,3327.57]
]];

/** signal face given by the direction toward the other kerb. The second
 * point of a vehicle head is across the approach from the stop line. */
export type Signal = { base: PlanPoint; toward: PlanPoint; arm?: number; notice?: string };
export const signals: Signal[] = [
  { base: [-0.66, 3322.38], toward: [8.1, 3363.45], arm: 0.88 },
  { base: [-0.55, 3322.71], toward: [15.1, 3354.7], notice: "sign.ahead" },
  { base: [7.22, 3315.52], toward: [19.2, 3324.48], notice: "sign.limit40" },
  { base: [-18.95, 3326.63], toward: [-26.7, 3345.46], notice: "sign.ahead" },
  { base: [-29.77, 3327.46], toward: [31.63, 3345.37], arm: 1.09 },
  { base: [-30.21, 3347.22], toward: [-23.34, 3328.67] },
  { base: [-15.87, 3350.51], toward: [6.62, 3359.99] },
  { base: [8.61, 3363.16], toward: [-14.52, 3355.48] },
  { base: [12.39, 3359.86], toward: [-4.08, 3326.11] },
  { base: [20.53, 3353.96], toward: [27.28, 3336.72] },
  { base: [20.17, 3354.31], toward: [13.65, 3316.25], arm: 1.05 },
  { base: [20.85, 3329.30], toward: [5.50, 3321.4] },
  { base: [31.05, 3336.05], toward: [25.06, 3352.2], notice: "sign.ahead" },
  { base: [31.36, 3336.29], toward: [-30.62, 3334.1], arm: 1.14 }
];

// A pair of festival flags on a lantern, facing the approach. Heights and
// positions are estimates. The exhibition subjects are illustrative.
export type Lantern = { at: PlanPoint; toward: PlanPoint; height: number; art: string; name: string };
export const lanterns: Lantern[] = [
  { at: [-11.06, 3322.19], toward: [-6.82, 3351.17], height: 6.24, art: "rainbridge", name: "浮世絵展" },
  { at: [-16.91, 3315.74], toward: [-9.16, 3326.57], height: 5.86, art: "redfuji", name: "浮世絵展" },
  { at: [-23.67, 3318.46], toward: [-12.82, 3333.3], height: 5.86, art: "rainbridge", name: "浮世絵展" },
  { at: [-43.01, 3323.21], toward: [-40.43, 3356.19], height: 6.27, art: "redfuji", name: "浮世絵展" }
];
