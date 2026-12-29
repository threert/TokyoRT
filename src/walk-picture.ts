import type { PictureOptions } from "./picture.ts";

/** Eye-level camera for the opt-in walking views. A shallower toe
 * separates the apron from the contact shadow. Less edge enhancement
 * avoids a pale fringe around fine dark frames and backlit wire. The
 * longer shoulder leaves separation between sunlit plaster and its trim.
 * A caller can override individual values without changing the city. */
export const walkPicture = {
  key: .247, adapt: .7, contrast: 1.47, black: .009, white: 4.2, shoulder: .93,
  crisp: .46, local: .135, lift: .23, from: 1.83, each: .42, saturation: .95,
  faint: 1.18, warm: -.056, tint: .008, even: .072, cast: .34, shade: .27,
  deep: .6, grain: .24, blots: .35, balance: .61, glow: .047,
} satisfies PictureOptions;
