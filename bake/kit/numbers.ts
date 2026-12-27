// What tells one vehicle from another of its kind: its number plates, and on a truck whose it is. Both are pictures (signs.ts), many on a
// sheet, and each vehicle shows the one that its own number picks (src/material.ts). Layers of the pictures, after all that came before.
export const PLATES = 98, FIRMS = 99;
/** Plates stand four in a row and eight rows high. The first row of each kind, from above, and how many it has: private ones white, small cars yellow, those for hire green. */
export const KINDS = [[0, 4], [4, 2], [6, 2]] as const;
/** Firms are stripes, one over the other: metres on the side of a truck. */
export const STRIPE = { count: 8, wide: 4.24, high: 0.53 };
/** Added to the colour of a car that takes passengers for money: it has a green plate, whatever its kind has (src/stream.ts hands it on to the shader). */
export const HIRED = 0x1000000;
