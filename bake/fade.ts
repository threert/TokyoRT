// What years of daylight do to a colour. Red and yellow pigments break down first, blue and green ones (phthalocyanines) hardly, soot
// and titanium white not at all: red goes to salmon, a print to blue. A pigment that is half gone lets the square root of the light through
// that it used to (Beer–Lambert), so it is the densities that shrink, and not the colour that is mixed with grey.
import type { Dice } from "./city/data.ts";

/** Parts of the density that are gone after a dose of 1, as exponents: what takes red, green and blue light, and black. */
export const LOSS = [0.2, 1, 1.05, 0.04] as const;
/** What a thing is made of: the dose after ten years that face south. */
export const MAKE = { /** Cast acrylic, enamel. */ board: 0.42, /** Ink on film under a clear coat. */ print: 0.5, /** Dyed canvas. */ canvas: 0.6, /** A banner's polyester: it is thrown away after a year, and looks it. */ flag: 0.5 } as const;

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export function faded(hex: number, dose: number): number {
  if (dose <= 0) return hex;
  const d = [16, 8, 0].map(s => -Math.log(Math.max(lin((hex >> s & 255) / 255), 0.0025))), black = Math.min(...d);
  return [16, 8, 0].reduce((o, s, i) => o | Math.round(255 * Math.min(1, srgb(Math.exp(-black * Math.exp(-LOSS[3] * dose) - (d[i] - black) * Math.exp(-LOSS[i] * dose))))) << s, 0);
}
/** The daylight a thing has had. `south`: the way it faces, 1 south, -1 north, where only the sky reaches it. Most are a few years old, some have hung there
 *  since the house was new. */
export const dose = (make: keyof typeof MAKE, south: number, d: Dice): number => MAKE[make] * (0.66 + 0.34 * south) * d.next() ** 1.7 * 1.5;
