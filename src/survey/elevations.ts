// An elevation is an observation, not a building identifier. The two ends are
// the PLATEAU wall chord, left to right when seen from the street. Positions
// on it are metres from the left end and metres above the building datum.
// Estimates from public views, including out-of-date tenants. No photo pixels,
// logo artwork or ad frames are distributed. See docs/streets.md for sources.
export type Band = "lobby" | "cafe" | "shelves" | "window" | "mirror" | "fin" | "panel" | "frame" | "tile" | "louvre";
export type Story = [top: number, use: Band, tint?: number];
/** A real use for the ground floor, and an illustrative exhibition.
 * Printed material belongs to the game. The programme changes in life. */
export type Exhibition = {
  hall: string; title: string; subtitle: string; prints: [string, string, string];
  ink: number; accent: number;
};
export type Lettering = {
  text: string; at: [u: number, height: number]; size: [width: number, height: number];
  ink: number; panel?: number; font?: number; vertical?: boolean; depth?: number;
  /** Face a second street at a corner. */ yaw?: number;
  /** Lightbox, projecting letters, or a roof hoarding. */
  mount?: "light" | "roof" | "paint" | "letters";
  /** Distances along the unrolled face, from the left of the main wall.
   * A straight return on the preceding wall is joined by a circular corner. */
  wrap?: { radius: number; degrees: number; subline?: string; trim?: number };
};
export type Entrance = {
  /** Clear span of the ground opening on the chord, in metres. */
  opening: [number, number]; name: string; roman?: string;
  /** Height at the rear, projection from the wall, colour. */
  shade: [number, number, number];
  display?: "periodicals";
};
export type ShutterEnd = {
  /** Right end of the ground-floor frontage reserved for the return. */
  width: number; name: string; shade: Entrance["shade"];
};
export type Display = {
  at: [u: number, height: number]; size: [width: number, height: number];
  /** Centre depth measured at the surface of the display. */ depth: number;
  yaw?: number; bow?: number; seed: number; still?: boolean; grid?: number;
  /** One of the illustrated campaigns, if present in the current sign pack. */
  program?: string;
};
export type Elevation = {
  building: string;
  from: [number, number]; to: [number, number]; base: number;
  pitch: number; bands: Story[];
  /** Additional left/right returns on a chamfer. */
  returns?: [number, number]; bow?: number; depth?: number;
  frame?: number; door?: number; brace?: boolean; canopy?: [from: number, to: number, height: number];
  signs?: Lettering[]; displays?: Display[];
  entrance?: Entrance; shutterEnd?: ShutterEnd;
  exhibition?: Exhibition;
  takeaway?: boolean;
};

export const elevations: Elevation[] = [
  {
    // QFRONT, square. The stock splits into an entrance, café, and media wall.
    building: "QFRONT", from: [-15.60, 3311.41], to: [1.32, 3309.38], base: 15.1,
    pitch: 0.97, returns: [0.45, 1.58], bow: 0.83, depth: 0.22, frame: 0x9aa6ab,
    door: 13.7, brace: true,
    // Ground-floor event / pop-up space. Echo the fictional woodblock
    // festival on the street flags, using the existing museum plates.
    exhibition: {
      hall: "SIPS", title: "浮世絵展", subtitle: "EDO IN PRINT",
      prints: ["redfuji", "rainbridge", "utamaro"], ink: 0x182530, accent: 0xc4472e
    },
    bands: [[5.3, "lobby"], [11.75, "cafe"], [12.55, "louvre"], [14.51, "window"], [16.3, "mirror", 0x8396ab],
      [21, "mirror"], [25.1, "mirror"], [29.3, "mirror"], [33.1, "mirror"], [37.1, "mirror"],
      [40.0, "mirror"], [40.8, "louvre"], [44, "frame"], [48, "frame"], [52.13, "frame"]],
    signs: [
      { text: "S T A R B U C K S", at: [5.59, 7.07], size: [8.6, 0.85], ink: 0xe6eceb, depth: 1.33 },
      { text: "TSUTAYA", at: [15.06, 6.04], size: [4.47, 0.95], ink: 0xf6fdff, panel: 0x344355, depth: 1.34 },
      { text: "▼", at: [17.99, 6.04], size: [1.18, 0.95], ink: 0xffdf38, panel: 0x16387c, depth: 1.34 },
      { text: "", at: [18, 9.12], size: [1.11, 3.54], ink: 0xffffff, panel: 0x21191b, depth: 1.34 },
      { text: "1F", at: [18, 8.29], size: [0.66, 0.42], ink: 0xfeffff, depth: 1.36 },
      { text: "↓", at: [18, 7.72], size: [0.43, 0.52], ink: 0xfeffff, depth: 1.36 },
      { text: "Time based   CAFE", at: [14.45, 13.87], size: [7.25, 0.47], ink: 0xffffff, depth: 1.29, font: 3 },
      { text: "歩きながらのスマホ操作は危険です", at: [9.02, 18.85], size: [17.23, 0.81], ink: 0xc3d0d7, font: 3, depth: 1.29 },
      { text: "QFRONT", at: [16.15, 39.4], size: [3.72, 0.53], ink: 0xffffff, depth: 1.12 },
      { text: "Yakult", at: [9.12, 34.13], size: [12.46, 3.96], ink: 0xd41f38, panel: 0xebeff1, depth: 1.33, mount: "light" },
      { text: "SHIBUYA TSUTAYA", at: [11.07, 3.7], size: [5.2, 0.52], panel: 0x13232d, ink: 0xf7fbff, depth: 0.66 }
    ],
    displays: [
      { at: [9.0, 24.42], size: [13.06, 7.38], depth: 1.16, bow: 0.39, grid: 13, seed: 0.38, program: "soda" },
      { at: [14.8, 9.13], size: [5.31, 3.48], depth: 1.38, seed: 0.82, program: "photo.cherry" },
      { at: [3.46, 3.33], size: [5.82, 2.87], depth: 0.54, seed: 0.45, program: "dusk" }
    ]
  },
  {
    // The two side walls have different exposures and different shops.
    building: "QFRONT", from: [-29.96, 3297.52], to: [-15.60, 3311.41], base: 15.1,
    pitch: 0.98, depth: 0.18, frame: 0x9da9b0, door: 6.5,
    bands: [[5.3, "shelves"], [11.75, "cafe"], [12.55, "louvre"], [16.3, "window"],
      [21, "mirror"], [25.1, "mirror"], [29.3, "mirror"], [33.1, "mirror"], [37.1, "mirror"], [40.8, "mirror"], [44, "frame"], [48, "frame"], [52.13, "frame"]],
    signs: [{ text: "TSUTAYA", at: [8.11, 4.15], size: [7.05, 1.18], ink: 0xfcfdfd }],
    displays: [{ at: [9.8, 25.62], size: [15.7, 10.9], depth: 0.39, seed: 0.59, grid: 16 }]
  },
  {
    building: "QFRONT", from: [1.32, 3309.38], to: [5.26, 3290.60], base: 15.1,
    pitch: 1.03, frame: 0xa2abb0, depth: 0.21, door: 4.25,
    takeaway: true,
    bands: [[5.3, "cafe"], [11.75, "window"], [12.55, "louvre"], [16.3, "fin"], [21, "fin"], [25.1, "fin"], [29.3, "fin"],
      [33.1, "fin"], [37.1, "fin"], [39.73, "fin"]],
    signs: [
      { text: "STARBUCKS", at: [4.32, 3.72], size: [6.6, 1.16], ink: 0xffffff, panel: 0x153730 },
      { text: "SHIBUYA", at: [17.79, 18.56], size: [1.9, 9.2], ink: 0xeaf4f9, panel: 0x102c57, vertical: true }
    ]
  },
  {
    // The fluted building receding up the hill.
    building: "Seibu", from: [5.15, 3290.16], to: [14.15, 3246.20], base: 15.6, pitch: 1.37, frame: 0x9ba0a3,
    bands: [[5.0, "lobby"], [6.15, "panel", 0xa5a6a7], [10.1, "fin"], [14.45, "fin"], [18.8, "fin"],
      [23.15, "fin"], [27.5, "fin"], [31.78, "fin"]],
    signs: [{ text: "西武渋谷店", at: [2.23, 6.62], size: [1.46, 8.74], ink: 0x434c58, panel: 0xdaddd9, vertical: true }]
  },
  {
    // Daiseido corner. The broadcast display spans the chamfer and wraps
    // toward the bookshop on the other side of the same building.
    building: "Daiseido", from: [-36.07, 3314.83], to: [-34.84, 3309.13], base: 15.3, pitch: 0.85,
    frame: 0x676766, door: 3.21, depth: 0.09,
    // Eye-height fit from the two public corner photographs. The signs,
    // book covers and notices are redrawn in the common type and art kit.
    entrance: { opening: [1.09, 5.28], name: "大盛堂書店", roman: "TAISEIDO",
      shade: [3.69, 1.03, 0x144980], display: "periodicals" },
    bands: [[4.46, "shelves"], [7.11, "panel", 0xa4a8a4], [15.13, "tile", 0x746862],
      [17.73, "tile", 0x888786], [25.89, "panel", 0x871a38], [27.99, "panel", 0xb5b29d]],
    signs: [
      { text: "大盛堂書店", at: [0.98, 5.15], size: [8.55, 2.25], ink: 0x154987, panel: 0xe8eaeb, depth: 0.39, font: 2,
        wrap: { radius: 0.93, degrees: 71.4, subline: "BOOKS  TAISEIDO", trim: 0x922639 } },
      { text: "なんでも", at: [2.62, 13.36], size: [5.43, 2.65], ink: 0x101319, panel: 0xdbe1de, depth: 0.36, font: 5 },
      { text: "やってる", at: [2.62, 10.99], size: [5.43, 2.12], ink: 0x101319, panel: 0xdbe1de, depth: 0.36, font: 5 },
      { text: "DMM", at: [2.62, 8.64], size: [5.43, 2.52], ink: 0x111721, panel: 0xdbe1de, depth: 0.36, font: 0 },
      { text: "Rakuten", at: [0.94, 25.48], size: [9.55, 1.42], ink: 0xfefaf5, panel: 0x9f1034, yaw: 30, depth: 0.89 },
      { text: "VISION", at: [0.94, 17.37], size: [8.84, 0.52], ink: 0xf7f7f3, panel: 0x7a1837, yaw: 30, depth: 0.83, font: 3 },
      { text: "サロンパス", at: [0.8, 31.6], size: [9.18, 4.58], ink: 0xf4f5e4, panel: 0x1b9741, mount: "roof", yaw: 30, depth: -0.35 },
      { text: "Hisamitsu", at: [0.8, 36.12], size: [9.18, 4.32], ink: 0xf8f9f5, panel: 0x19608c, mount: "roof", yaw: 30, depth: -0.35 }
    ],
    displays: [{ at: [0.94, 21.12], size: [10.43, 6.68], depth: 1.41, bow: 0.86, yaw: 30, seed: 0.164, program: "voyage" }]
  },
  {
    building: "Daiseido", from: [-67.3, 3318.34], to: [-36.07, 3314.83], base: 15.3, pitch: 1.38,
    frame: 0x66716d, door: 13.7,
    shutterEnd: { width: 4.40, name: "大盛堂書店", shade: [3.69, 1.01, 0x144980] },
    bands: [[3.88, "shelves"], [5, "panel", 0x67665d], [7.56, "window"], [8.2, "panel", 0x61736a],
      [10.85, "window"], [11.6, "panel", 0x657f71], [14.8, "window"], [15.52, "panel", 0x61716b], [16.78, "window"]],
    signs: [
      { text: "うなぎ 松川", at: [14.41, 4.73], size: [8.41, 1.05], ink: 0x191b20, panel: 0xe5e7dd, font: 5 },
      { text: "カラオケ", at: [5.51, 10.18], size: [1.24, 10.7], vertical: true, ink: 0xffffff, panel: 0xa51932 },
      { text: "和風料理", at: [16.58, 8.21], size: [4.61, 1.43], ink: 0x343844, panel: 0xe9ede8, font: 6 },
      { text: "もんじゃ", at: [19.04, 24.16], size: [2.29, 8.75], vertical: true, ink: 0x202321, panel: 0xe6ded3, font: 4, depth: 0.85 },
      { text: "お好み焼", at: [12.88, 18.64], size: [12.08, 2.36], ink: 0x362d27, panel: 0xe9dfcb, font: 4, depth: 0.44 },
      { text: "三千里薬局", at: [22.9, 22.51], size: [1.76, 6.93], vertical: true, ink: 0xf5f6f4, panel: 0x98252f },
      { text: "クスリ", at: [24.59, 11.42], size: [3.7, 13.91], vertical: true, ink: 0xe7dfdf, panel: 0xbc2438 },
      { text: "", at: [28.79, 11.14], size: [4.58, 7.28], ink: 0xffffff, panel: 0x22272a },
      { text: "龍角散", at: [8.64, 31.83], size: [7.43, 5.4], ink: 0xf6f5ec, panel: 0x0b6183, font: 6, mount: "roof", yaw: -17, depth: -2.13 },
      { text: "のど飴", at: [16.24, 31.83], size: [7.43, 5.4], ink: 0xf6f5ec, panel: 0x912642, font: 6, mount: "roof", yaw: -17, depth: -4.44 }
    ],
    displays: [{ at: [11.94, 23.61], size: [12.7, 7.29], depth: 0.85, seed: 0.92, program: "diner", still: true }]
  },
  {
    // Department store. Long upper ribbons follow the west wall. The base has
    // clear shop glass and the upper posters mount on individual steel frames.
    building: "Magnet", from: [36.59, 3268.7], to: [25.72, 3320.39], base: 14.8, pitch: 1.33, frame: 0x444851,
    bands: [[4.9, "lobby"], [6.5, "mirror", 0x202632], [8.8, "mirror", 0x262d36],
      [10.74, "panel", 0xa6aaad], [12.3, "mirror", 0x202c35], [17.45, "panel", 0xb5b9bb],
      [18.64, "mirror", 0x25303d], [22.96, "panel", 0xb4b5b6], [24.13, "mirror", 0x222e3c],
      [28.34, "panel", 0xbbbdbf], [29.53, "mirror", 0x27333c], [31.14, "panel", 0xbbbdbf]],
    door: 39.1,
    signs: [
      { text: "MAGNET", at: [46.84, 9.82], size: [7.43, 1.04], ink: 0xb51225, depth: 0.41 },
      { text: "by SHIBUYA109", at: [46.86, 8.97], size: [4.01, 0.35], ink: 0x912232, depth: 0.41 },
      { text: "星乃珈琲店", at: [36.65, 4.03], size: [7.62, 1.09], ink: 0xfff4d0, panel: 0x352319, font: 5 },
      { text: "MEN'S  STYLE", at: [22.8, 7.51], size: [9.69, 1.27], ink: 0xe0dede, panel: 0x1b2028 },
      { text: "銀行", at: [9.9, 3.64], size: [6.85, 1.14], ink: 0xffffff, panel: 0x8e1823 },
      { text: "渋谷", at: [48.29, 24.35], size: [2.75, 2.79], ink: 0xffffff, panel: 0x942831, font: 4 }
    ],
    displays: [
      { at: [32.57, 16.13], size: [8.45, 6.81], depth: 0.72, still: true, seed: 0.824, program: "photo.turntable" },
      { at: [40.66, 16.13], size: [7.31, 6.81], depth: 0.72, still: true, seed: 0.872, program: "photo.grado" },
      { at: [48.29, 17.39], size: [2.79, 10.8], depth: 0.76, still: true, seed: 0.333, program: "photo.redon" }
    ]
  },
  {
    building: "Magnet", from: [27.08, 3321.98], to: [33.62, 3328.4], base: 14.8, pitch: 1.01,
    bow: 0.88, frame: 0x91979a, door: 2.7,
    bands: [[4.49, "lobby"], [5.17, "panel", 0x909aa1], [10.38, "panel", 0x1384ac],
      [11.2, "louvre"], [16.11, "panel"], [17.23, "mirror"], [21.6, "panel"], [22.78, "mirror"],
      [27.51, "panel"], [28.59, "mirror"], [31.16, "frame"]],
    signs: [
      { text: "天津甘栗", at: [0.36, 7.62], size: [0.86, 5.15], vertical: true, ink: 0xffffff, panel: 0xa11b2c },
      { text: "STARTS", at: [4.96, 5.67], size: [6.83, 0.71], ink: 0xffffff, panel: 0x0874a0, depth: 1.37 },
      { text: "STARTS", at: [4.96, 10.03], size: [6.83, 0.71], ink: 0x127795, panel: 0xf0f0ea, depth: 1.37 },
      { text: "街に咲く", at: [3.42, 20.87], size: [5.58, 12.8], vertical: true, panel: 0xc4c75d, ink: 0x18291a, font: 6, depth: 1.38, mount: "paint" },
      { text: "TOKYO LIVE", at: [3.42, 13.44], size: [5.58, 2.22], ink: 0x1f231d, panel: 0xc4c75d, depth: 1.38, font: 2 },
      { text: "SHIBUYA", at: [3.42, 11.88], size: [5.58, 0.85], ink: 0xf6fdff, panel: 0x513d62, depth: 1.38 }
    ],
    displays: [{ at: [4.96, 7.85], size: [6.75, 3.53], depth: 1.37, bow: 0.19, seed: 0.027, program: "photo.wave" }]
  },
  {
    building: "Magnet", from: [33.62, 3328.40], to: [49.28, 3329.83], base: 14.8, pitch: 1.48, frame: 0x454f58, door: 8.21,
    bands: [[4.23, "cafe"], [8.36, "mirror"], [12.32, "mirror"], [16.28, "mirror"], [20.23, "mirror"],
      [24.2, "mirror"], [28.16, "mirror"], [31.17, "mirror"], [35.21, "mirror"], [37.1, "mirror"]],
    signs: [
      { text: "MAGNET", at: [9.2, 7.3], size: [10.84, 1.41], ink: 0xf4f5f6, panel: 0x131b2c },
      { text: "銀座コージーコーナー", at: [6.96, 3.92], size: [8.5, 0.73], ink: 0xede1c3, panel: 0x471f1b, font: 3 },
      { text: "SHIBUYA", at: [8.35, 26.7], size: [10.48, 1.91], panel: 0x151a20, ink: 0xff2836, font: 2 }
    ],
    displays: [{ at: [8.36, 18.52], size: [10.24, 13.42], depth: 0.84, seed: 0.48 }]
  },
  {
    // Centre Gai roof signs look down the lane, across the chamfer below.
    building: "Center Gai", from: [-66.69, 3267.19], to: [-62.79, 3259.72], base: 16.10,
    pitch: 1.41, frame: 0x777e88,
    bands: [[4, "shelves"], [8.1, "window"], [11.9, "window"], [15.95, "window"],
      [20.5, "panel", 0x757d87], [33.7, "panel", 0x9fa9af]],
    signs: [
      { text: "", at: [1.56, 40.15], size: [16.52, 10.58], ink: 0xffffff, panel: 0xe5e8e9, mount: "roof", yaw: 28, depth: -0.65 },
      { text: "IKEA", at: [1.56, 40.15], size: [12.44, 5.87], ink: 0xffdb25, panel: 0x154276, mount: "paint", yaw: 28, depth: -0.37 },
      { text: "", at: [2.71, 27.38], size: [9.85, 11.88], ink: 0xffffff, panel: 0x99a3b2, mount: "roof", yaw: 20, depth: 1.87 },
      { text: "C N", at: [2.71, 29.16], size: [7.54, 3.36], ink: 0x17212d, mount: "paint", font: 3, yaw: 20, depth: 1.94 },
      { text: "○", at: [2.71, 25.55], size: [2.18, 2.18], ink: 0xf2f4f5, panel: 0x252c37, yaw: 20, depth: 2.11 }
    ]
  },
  {
    building: "Dogenzaka", from: [-73, 3319.65], to: [-69.65, 3287.76], base: 15.5,
    pitch: 2.51, frame: 0x515f6c,
    bands: [[4.2, "lobby"], [7.3, "louvre"], [11, "window"], [14.5, "window"], [18, "window"],
      [21.5, "window"], [25.1, "window"], [28.5, "window"], [31.3, "panel", 0xbdbab2]],
    signs: [
      { text: "", at: [1.72, 38.09], size: [10.36, 11.03], ink: 0x273956, panel: 0xd9dae0, mount: "roof", yaw: 21, depth: 0.48 },
      { text: "UC", at: [1.72, 39.68], size: [7.15, 5.56], ink: 0xfafaff, panel: 0x243a62, mount: "paint", font: 3, yaw: 21, depth: 0.77 },
      { text: "VISA", at: [3.71, 34.41], size: [4.06, 1.18], ink: 0x142f6a, mount: "paint", yaw: 21, depth: 1.47 },
      { text: "渋谷", at: [1.09, 9.71], size: [1.23, 4.44], ink: 0xf9f9ea, panel: 0x242547, vertical: true, depth: 0.67 }
    ]
  },
  {
    building: "Dogenzaka", from: [-94.21, 3315.91], to: [-73, 3319.65], base: 15.5,
    pitch: 1.72, frame: 0x585f67,
    bands: [[5.8, "lobby"], [8.8, "mirror"], [9.5, "panel"], [12.8, "window"], [16.5, "window"],
      [19.9, "window"], [23.5, "window"], [27, "window"], [30.6, "window"],
      [31.3, "panel", 0x7a746b]],
    signs: [
      { text: "SHIBUYA", at: [7.46, 6.89], size: [10.51, 0.92], ink: 0xf4f4f0, panel: 0x263a47 },
      { text: "←", at: [17.71, 22.87], size: [4.34, 3.85], ink: 0x15161a, panel: 0xfce341, depth: 0.46 }
    ]
  },
  {
    // The machine room is set back 16 m on the stepped part of the roof.
    building: "Dogenzaka", from: [-88.54, 3316.91], to: [-87.11, 3306.56], base: 46.8,
    pitch: 1.49, frame: 0x7f8d92, bands: [[8.1, "panel", 0xabb0ae], [11.6, "louvre"], [20.62, "panel", 0xacaeab]]
  },
  // The department store has a metal-clad round stair core. PLATEAU
  // represents the curve as separate chords. Cladding courses line up.
  ...drum(),
  {
    building: "Shibuya 109", from: [-172.29, 3354.27], to: [-132.25, 3340.47], base: 16.20,
    pitch: 1.98, frame: 0x626a77,
    bands: [[4.83, "lobby"], [6.3, "mirror", 0x282a30], [8.23, "panel", 0xabb1b7], [17.03, "panel"],
      [25.83, "panel"], [32.0, "panel"]],
    signs: [
      { text: "渋谷", at: [25.2, 16.8], size: [8.9, 17.8], ink: 0xcbb699, panel: 0x201b28, vertical: true, mount: "paint" },
      { text: "SHIBUYA  109", at: [32, 4.93], size: [9.4, 1.27], ink: 0xfff1e3, panel: 0x182333 }
    ]
  }
];

function drum(): Elevation[] {
  const points: [number, number][] = [[-130.99, 3336.76], [-129.93, 3335.29],
    [-129.32, 3333.62], [-129.20, 3331.85], [-129.58, 3330.08], [-131.00, 3328.12]];
  const signs: Lettering[] = [
    { text: "109", at: [0.48, 46.06], size: [7.78, 3.86], ink: 0xe44079, depth: 0.33, font: 2 },
    { text: "SHIBUYA", at: [0.48, 43.44], size: [6.66, 0.72], ink: 0xa53b58, depth: 0.27 },
    { text: "", at: [0.48, 23.58], size: [10.23, 15.48], ink: 0xe4e5ee, panel: 0x201c2e, depth: 0.32, mount: "paint" },
    { text: "星あかり", at: [0.48, 28.32], size: [8.62, 1.9], ink: 0xe4ccc0, depth: 0.43, font: 6 },
    { text: "NIGHT VIEW", at: [0.48, 26.47], size: [6.48, 0.72], ink: 0x9aadcc, depth: 0.43, font: 3 }
  ];
  return points.slice(1).map((to, i) => ({
    building: "Shibuya 109", from: points[i], to, base: 16.2, pitch: 1.9, depth: 0.068, frame: 0x70767e,
    bands: [[4.83, "mirror"], [5.37, "louvre"], [14.8, "panel", 0x949dab], [15.2, "louvre"],
      [31.5, "panel", 0x979fa8], [41.08, "panel", 0xb3b9c3], [41.63, "louvre"],
      [49.75, "panel", 0x979ca4]], signs: i === 2 ? signs : undefined
  }));
}
