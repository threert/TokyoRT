// What people wear. Each cloth is dyed in its own few colours: wool for an office is black, navy or grey, denim is
// indigo, a shirt is pale. A colour that stands more often in a list is worn by more people.
const WOOL = [0x1c1d21, 0x1c1d21, 0x232a3a, 0x232a3a, 0x2b3444, 0x35373c, 0x4a4c52, 0x3a322d];
const DENIM = [0x27344f, 0x27344f, 0x3b4f73, 0x56708f, 0x1f2126, 0x1f2126, 0x8fa3b8];
const SHIRT = [0xd9d8d3, 0xd9d8d3, 0xc4ccd6, 0xa9b8ca, 0x23252b, 0x6b7078, 0xb9a68a, 0x5c6b58];
const COAT = [0x1e1f23, 0x1e1f23, 0x2a3040, 0x46484d, 0x77787a, 0xa08c6e, 0xb9aa91, 0x4b4f3e, 0x54352c];
const LEISURE = [0x1e1f23, 0x1e1f23, 0x2a3040, 0x55585e, 0x8d8f91, 0xcfcdc6, 0x4f5542, 0x6b3a35, 0x3f5b6e, 0xa58a5c];
/** By the word that a model's name starts with. */
const CLOTHS: [RegExp, readonly number[]][] = [[/^suit_/, WOOL], [/^denim_/, DENIM], [/^shirt_/, SHIRT], [/^(coat|boots|jacket)_/, COAT]];
/** The colours in which a model's clothes come. */
export const cloth = (name: string): readonly number[] => CLOTHS.find(([is]) => is.test(name))?.[1] ?? LEISURE;

/** A colour from `colours` by a number from 0 to 1: the first from there on that nobody in `beside` wears, if there is one. */
export function dye(colours: readonly number[], dice: number, beside: readonly number[] = []): number {
  const first = Math.floor(dice * colours.length) % colours.length;
  for (let i = 0; i < colours.length; i++) { const c = colours[(first + i) % colours.length]; if (!beside.includes(c)) return c; }
  return colours[first];
}
