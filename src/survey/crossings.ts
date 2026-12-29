// Public streets, in the same metre grid as the building survey. Measurements are estimates.
// Each pair of points spans the first to last stripe centres. Width is across
// the walking direction. Skew is the longitudinal offset per metre to the right.
// The diagonal and splay are fitted to views across Hachiko square. The other arms use
// the mapped kerbs and approximate widths. See docs/streets.md for provenance and error.
export type PlanPoint = [number, number];
export type Walkway = { /** Connects a station plaza and a shopping street. */ transfer?: boolean; a: PlanPoint; b: PlanPoint; width: number; bars: number; paint: number; skew?: number };
export type JunctionPlan = {
  name: string;
  extent: [number, number, number, number];
  paths: Walkway[];
  /** Part of the paved corner in the coarse survey that belongs to the carriageway. */
  splay: PlanPoint[][];
  /** Stop lines and painted islands. */
  lines: [PlanPoint, PlanPoint, number][];
};
export const junctionPlans: JunctionPlan[] = [{
  name: "Shibuya Station",
  extent: [-31.5, 3315, 31.5, 3366],
  paths: [
    { a: [-4.083, 3326.108], b: [15.117, 3354.665], transfer: true, width: 10.4, bars: 34, paint: 0.521, skew: 0.0607 },
    { a: [5.5, 3321.4], b: [18.95, 3324.14], width: 9.2, bars: 15, paint: 0.49 },
    { a: [27.28, 3336.72], b: [25.06, 3352.2], width: 7.8, bars: 17, paint: 0.48 },
    { a: [-14.52, 3355.48], b: [6.62, 3359.99], width: 7.1, bars: 23, paint: 0.49 },
    { a: [-23.34, 3328.67], b: [-26.7, 3345.46], width: 7.0, bars: 19, paint: 0.48 }
  ],
  splay: [[[8.7, 3351.6], [20.8, 3350], [23.5, 3352.3], [20.5, 3353.7], [12.6, 3359.1], [9.2, 3362.5]]],
  lines: [
    [[13.05, 3315.6], [20.21, 3317.06], 0.43],
    [[30.95, 3345.4], [29.9, 3352.67], 0.43],
    [[-3.55, 3363.2], [7.15, 3365.47], 0.43],
    [[-28.91, 3327.54], [-30.62, 3336.07], 0.43],
    [[-21.64, 3361.11], [-15.9, 3363.85], 0.43],
    [[13.81, 3334.26], [15.56, 3328.6], 0.16],
    [[15.56, 3328.6], [18.24, 3335.21], 0.16],
    [[18.24, 3335.21], [13.81, 3334.26], 0.16],
    [[14.46, 3332.14], [15.9, 3330.94], 0.19],
    [[15.9, 3330.94], [17.25, 3332.76], 0.19]
  ]
}];
