// The material layers, shared by the bake and the shader: what a surface is made of, and how many metres one repeat is.
// A vertex names a layer in `surf.a`; its colour is the vertex's tint, the texture only modulates it.
export const LAYERS = [
  ["paint", 1.0], ["concrete", 3.0], ["concreteWorn", 2.5], ["plaster", 2.0], ["lithin", 2.0],
  ["tile45x95", 0.5], ["tile45", 0.5], ["tileNicho", 0.94], ["tileBorder", 0.92], ["brick", 1.99],
  ["granite", 0.52], ["siding", 1.96], ["corrugated", 2.0], ["asphalt", 3.0], ["asphaltWorn", 3.0],
  ["paverBlock", 1.8], ["paverSlab", 1.8], ["stonePave", 1.8], ["gravel", 2.6], ["sheet", 2.0],
  ["wood", 1.4], ["soil", 2.0], ["bark", 1.0], ["metal", 1.0], ["leaf", 1.0], ["roofTile", 1.0],
  ["barkZelkova", 1.8], ["barkCamphor", 1.8], ["barkCherry", 1.6],
] as const;
/** Paving, scanned: how many stones lie side by side and one behind the other in a picture, and whether every other row is moved by half a stone. */
export const STONES = { paverBlock: [9, 18, 1], paverSlab: [6, 6, 0], stonePave: [3, 6, 1] } as const;
export type Layer = (typeof LAYERS)[number][0];
export const layer = Object.fromEntries(LAYERS.map(([n], i) => [n, i])) as Record<Layer, number>;
/** Layers past the textures: surfaces with a shader of their own. */
export const GLASS = 40, EMISSIVE = 41, SIGN = 42, SHOPGLASS = 43, MARKING = 44, /** Walls seen from far off, their windows drawn by the shader. */ FACADE = 45, /** Lenses of vehicles: dark by day, lit at night. */ BEAM = 46, /** Windows of a train: people inside, seen when it is dark. */ CABIN = 47, /** Paint that lamps shine on at night, as strong as `extra` says. */ FLOOD = 48, /** The crown of a tree from afar. */ TUFT = 49, /** Roads and pavements from afar: lamps light them at night. */ STREET = 50, /** Paint on the walls of rooms: no rain ever ran down it. */ INDOOR = 51;
/** Close displays have a fixed light strip. The two UVs carry diffuse
 * transfer from that strip and access to the opening, respectively. */
export const CASE_WAX=52, CASE_PLATE=53, CASE_WOOD=54, CASE_DECK=55, CASE_STRIP=56;
/** Wood, paint or tile receiving light from fixed, individually placed
 * room lamps. The fourth paint byte holds the finish (low 6 bits),
 * whether lit by spotlights (bit 6) and whether a floor (bit 7).
 * On floors paint.r is the local board direction modulo a half-turn. */
export const DINING=57;
/** What is behind a window, by the first four bits of its seed: nothing, lamps, blinds all let down to about one height or each to its own,
 *  slats one above the other and the same turned open, slats that stand, all of it closed, whitened panes, an empty room, curtains, lace,
 *  cupboards and boxes against the glass, blackened panes, paper on a grid of wood, tables under warm lamps. */
export const HABITS = ["bare", "lit", "roller", "rollers", "slats", "tilted", "upright", "shut", "film", "empty", "drapes", "lace", "stacked", "dark", "paper", "dine"] as const;
export type Habit = (typeof HABITS)[number];
/** Added to a layer: the colour is multiplied by the instance's. */
export const TINTED = 128;
/** Pictures (signs.ts): posters first, then sheets of small things, each a grid. */
export const POSTERS = 36;
/** From here on: advertisements for great boards, one mark on a calm ground. */
export const CALM = 24;
export const SHEETS = { packs: 36, bottles: 37, spines: 38, covers: 39, menus: 40, notices: 41, packs2: 42, /** Chalked by hand, four by two. */ boards: 43, /** Cards with a price, four by eight: the upper half shouts, the lower half is for the edge of a shelf. */ prices: 44 } as const;
/** Then the photographs of photos.ts, as they were taken but for their shape. */
export const PHOTO = 45;
/** Leaves of the kit that rays meet as they are, the same crown for all trees of a kind, and not as part of a cell's shell. */
export const crowned = (name: string, size: readonly number[]): boolean => name.startsWith("leaf") && size[1] >= 2.3;
