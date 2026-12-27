// What a part is made of. The number is the paint that a sculpted part carries.
import { BEAM, CABIN, EMISSIVE, GLASS, SHOPGLASS, TINTED, layer, type Layer } from "./layers.ts";

export type Mat = { tint: [number, number, number]; layer: number; rough: number; extra: number };
/** `metal` goes into the vertex's spare byte, where glass and lamps keep other things. */
const mat = (hex: number, l: Layer | number, rough: number, metal = 0, tinted = false): Mat => ({
  tint: [hex >> 16 & 255, hex >> 8 & 255, hex & 255], layer: (typeof l === "number" ? l : layer[l]) + (tinted ? TINTED : 0), rough: Math.round(rough * 255), extra: Math.round(metal * 255),
});

export const MATS = {
  /** Window frames: the instance chooses silver, bronze, black or white. */
  frame: mat(0xffffff, "metal", 0.42, 0.55, true),
  glass: mat(0x20282c, GLASS, 0.06),
  frosted: mat(0xb9c4c4, "paint", 0.35),
  gasket: mat(0x18191a, "paint", 0.8),
  tint: mat(0xffffff, "paint", 0.5, 0, true),
  tintGloss: mat(0xffffff, "paint", 0.22, 0, true),
  tintMetal: mat(0xffffff, "metal", 0.45, 0.7, true),
  tintConcrete: mat(0xffffff, "concrete", 0.9, 0, true),
  white: mat(0xe6e5df, "paint", 0.45), cream: mat(0xdcd6c4, "paint", 0.5), grey: mat(0x9a9d9e, "paint", 0.5), dark: mat(0x3a3c3e, "paint", 0.5), black: mat(0x161718, "paint", 0.45),
  red: mat(0xb3201c, "paint", 0.38), orange: mat(0xd8571a, "paint", 0.45), yellow: mat(0xe0ab14, "paint", 0.45), green: mat(0x1d6b45, "paint", 0.45), blue: mat(0x1c4f9c, "paint", 0.42), sky: mat(0x7fa9c4, "paint", 0.45), brown: mat(0x4c3425, "paint", 0.5),
  galvanised: mat(0xa9aeb1, "metal", 0.5, 0.75), stainless: mat(0xc3c6c8, "metal", 0.26, 1), steel: mat(0x6e7274, "metal", 0.48, 0.8), iron: mat(0x47443f, "metal", 0.62, 0.6), copper: mat(0xa8683e, "metal", 0.45, 0.8), rust: mat(0x6a3f27, "metal", 0.85, 0.2),
  concrete: mat(0xb4b1a8, "concrete", 0.9), concreteDark: mat(0x8f8c84, "concreteWorn", 0.92), stone: mat(0xa9a6a0, "granite", 0.6),
  wood: mat(0x86603f, "wood", 0.7), woodDark: mat(0x46332a, "wood", 0.65), bark: mat(0x6b5f54, "bark", 0.95), soil: mat(0x4a3b2e, "soil", 0.95),
  rubber: mat(0x202122, "paint", 0.85), cable: mat(0x17181a, "paint", 0.6), cloth: mat(0xffffff, "plaster", 0.95, 0, true), clothWhite: mat(0xe9e8e4, "plaster", 0.95),
  leaf: mat(0xffffff, "leaf", 0.6, 0, true), porcelain: mat(0xe9e6dc, "paint", 0.15),
  lampWarm: mat(0xffc98a, EMISSIVE, 0.4, 0.6), lampWhite: mat(0xeaf2ff, EMISSIVE, 0.4, 0.6), lampRed: mat(0xff2a1a, EMISSIVE, 0.4, 0.5), lampGreen: mat(0x1de0a0, EMISSIVE, 0.4, 0.5), lampAmber: mat(0xffa412, EMISSIVE, 0.4, 0.05), lampOff: mat(0x2c1512, "paint", 0.2), lampTint: mat(0xffffff, EMISSIVE + TINTED, 0.4, 0.5),
  cabin: mat(0x10161a, CABIN, 0.05), carPaint: mat(0xffffff, "paint", 0.17, 0, true), carGlass: mat(0x0b0e10, "paint", 0.05), headlamp: mat(0xd5dbe0, BEAM, 0.08, 0.95), tailLamp: mat(0x8e0f0c, BEAM, 0.1, 0.5), lampTintless: mat(0xfff0c8, EMISSIVE, 0.3, 0.6), cabLamp: mat(0xe8e2d0, EMISSIVE, 0.4, 0.42), lampAmberBright: mat(0xffa020, EMISSIVE, 0.4, 0.6),
  shopGlass: mat(0x1c2326, SHOPGLASS, 0.05),
  // Only for what moves: added at the end, as the numbers of the others are in the parts that are built.
  runningLamp: mat(0xe3ecff, BEAM, 0.1, 0.45), rimDark: mat(0x5c6066, "metal", 0.35, 0.8), lampScreen: mat(0xbcd4ff, EMISSIVE, 0.2, 0.32),
  /** Carved: the instance chooses the stone. */ tintStone: mat(0xffffff, "granite", 0.66, 0, true),
  /** Of a wall of glass: its room's floor is where the part begins. The shader knows it by its red. */ glassHigh: mat(0xff282c, GLASS, 0.06),
  /** Brown board that boxes are folded from, and the white foam that fish comes in. */ card: mat(0xa98359, "paint", 0.88), foam: mat(0xe9ebe8, "plaster", 0.8),
} satisfies Record<string, Mat>;
const names = Object.keys(MATS) as (keyof typeof MATS)[];
/** The paint number of each material, for `Field.paint`. */
export const P = Object.fromEntries(names.map((n, i) => [n, i + 1])) as Record<keyof typeof MATS, number>;
export const matOf = (paint: number): Mat => MATS[names[paint - 1]] ?? MATS.grey;
