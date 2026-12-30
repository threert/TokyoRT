// What can be fetched and baked by name: npm run data -- <area>, npm run bake -- <area> <part>.
import { filmCells } from "../src/zones.ts";

type Box = [x0: number, z0: number, x1: number, z1: number];
export type Area = { /** First and last row, first and last column of the squares of about a kilometre, inside the first-level mesh 5339. */ squares: [number, number, number, number]; /** Megabytes of memory that compiling them takes. */ heap: number; about: string };
export const AREAS: Record<string, Area> = {
  shibuya: { squares: [38, 41, 55, 57], heap: 8000, about: "Shibuya, Harajuku and what is round them, 12 squares" },
  centre: { squares: [38, 43, 55, 62], heap: 22000, about: "the middle of Tokyo, 48 squares: a computer with 32 GB of memory" },
};
/** Cells of 64 m, from the first to the last in x and in z. The first is even and the last odd: four cells take the place of one block. */
export const PARTS: Record<string, { boxes: Box[]; about: string }> = {
  bridge: { boxes: [[0, 50, 3, 53]], about: "16 cells round the railway bridge at Shibuya" },
  street: { boxes: filmCells, about: "400 cells from Shibuya to Harajuku, 1.6 km²: those of the film" },
};
const code = (r: number, c: number) => `5339${Math.floor(r / 10)}${Math.floor(c / 10)}${r % 10}${c % 10}`;
export const codes = ([r0, r1, c0, c1]: Area["squares"]): string[] => { const l: string[] = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) l.push(code(r, c)); return l; };
/** South, west, north and east, in degrees: a square is 30 seconds high and 45 seconds wide. */
export const degrees = ([r0, r1, c0, c1]: Area["squares"]): [number, number, number, number] => [106 / 3 + r0 / 120, 139 + c0 / 80, 106 / 3 + (r1 + 1) / 120, 139 + (c1 + 1) / 80];
export const area = (name: string): Area => { const a = AREAS[name]; if (!a) { console.error(`There is no area "${name}". There are:\n${Object.entries(AREAS).map(([n, a]) => `  ${n.padEnd(9)} ${a.about}`).join("\n")}`); process.exit(1); } return a; };

/** The centre and twelve surveys sharing its origin, in stable building-number order. */
export const RINGS: Box[] = [];
for (let c = 51; c <= 66; c += 4) RINGS.push([44, 48, c, c + 3], [34, 37, c, c + 3]);
for (const [a, b] of [[51, 54], [63, 66]]) RINGS.push([38, 40, a, b], [41, 43, a, b]);
export const TOKYO = ["centre", ...RINGS.map(([r, , c]) => `ring_${r}_${c}`).sort()];
