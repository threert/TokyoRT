// The film, shot by shot. A bar of its music (film/music.py) is 128 frames.
import type { Weather } from "../src/clock.ts";

/** Eye: x, z and metres over the ground there; the point it looks at, the same way; the lens in degrees. */
export type Key = [number, number, number, number, number, number, number?];
export type Shot = {
  name: string; bars: number; keys: Key[];
  /** Time of day at the start and the end. */ hour: [number, number]; /** How it goes between them: shares of the shot, and the hour there. */ hours?: [number, number][]; weather?: Partial<Weather>; wet?: number; /** Goes over to another weather after so many bars. */ turn?: [number, Partial<Weather>]; /** The same, more than once. */ turns?: [number, Partial<Weather>][]; /** The weather as it is at some shares of the shot, and how wet the streets are; in between it goes from one to the next. */ sky?: [number, Omit<Weather, "name"> & { wet: number }][];
  /** Bars at the end in which the camera stands. */ hold?: number; /** Radius of the round of road before a low camera into which no car drives. */ clear?: number; /** Starts slowly, ends slowly. */ ease?: [boolean, boolean]; /** The camera keeps to the ground between the keys. */ walk?: boolean;
  /** Follows a car: metres behind it, to its right and over the ground, first and last. */ car?: { kind: number; tint?: number; from: [number, number, number]; to: [number, number, number] };
  /** Seconds into the round of the traffic lights at the start. */ signal?: number; people?: number; /** Metres round the camera in which they walk. */ reach?: number; cars?: number; exposure?: number; near?: number;
};
const CLEAR = { cover: 0.34, rain: 0, mist: 1 }, RAIN = { cover: 1, rain: 0.9, mist: 3.2 };
/** Over the bay, with the tower and Fuji in one line behind it. */
const line = (t: number, up: number, fov: number): Key => [4067 + 0.939 * t, 3440 - 0.344 * t, up, 4067 - 0.939 * 9000, 3440 + 0.344 * 9000, 330, fov];
export const SHOTS: Shot[] = [
  // In one piece from the street of the reference picture to all of the city, from morning into the night.
  { name: "take", bars: 20, hour: [7.1, 17.66], hours: [[0, 7.1], [0.3, 7.35], [0.5, 9.5], [0.74, 15.7], [0.87, 17.1], [1, 17.66]], weather: { ...CLEAR, cover: 0.3, mist: 0.12 }, turn: [7, { mist: 0.5 }], ease: [true, true], signal: 58, people: 800, reach: 110, cars: 420,
    keys: [[13, 3341, 1.5, 80, 3343.5, 8.2, 29], [17, 3341.2, 1.8, 82, 3343.5, 8.4, 31], [25, 3341.6, 5, 95, 3344, 12, 38], [33, 3342, 19, 130, 3345, 17, 46], [28, 3342, 62, 320, 3350, 36, 50], [-40, 3340, 165, 900, 3362, 60, 50], [-240, 3330, 370, 2300, 3384, 90, 50], [-650, 3300, 720, 4000, 3380, 120, 49], [-1250, 3220, 1180, 5600, 2700, 60, 48]] },
  { name: "crossing", bars: 2, hour: [21, 21.05], weather: { cover: 1, rain: 0.9, mist: 2.2 }, wet: 1, keys: [[17, 3325, 6.4, -25, 3345, 2.6, 50], [11.5, 3328.5, 4.4, -26, 3346, 3.4, 52]], signal: 62, people: 1900, reach: 80 },
  { name: "neon", bars: 2, hour: [21.2, 21.3], weather: { cover: 1, rain: 0.75, mist: 1.8 }, wet: 1, keys: [[198.5, -517.5, 1.6, 208, -577, 6.5, 44], [203.1, -532, 1.6, 212.4, -591, 6.5, 44]], walk: true, people: 900, reach: 90 },
  { name: "dive", bars: 6, hour: [5.4, 5.72], exposure: 1.15, weather: { ...CLEAR, cover: 0.42 }, keys: [[2000, 6500, 1750, 5900, 1970, 0, 48], [3950, 4240, 980, 5905, 1965, 0, 50], [5230, 2747, 300, 5915, 1955, 0, 54], [5697, 2204, 96, 5925, 1946, 0, 57], [5847, 2030, 27, 5934, 1938, 3, 60], [5888.5, 1982, 10.5, 5944, 1931, 3.4, 60], [5910, 1957.5, 4.4, 5952, 1927.5, 2.7, 59], [5932.7, 1950.2, 1.7, 5954.6, 1925.6, 2.5, 56]], ease: [true, true], people: 1300 },
  { name: "dawn", bars: 2, hour: [6.0, 6.35], weather: { ...CLEAR, cover: 0.3, mist: 0.7 }, keys: [line(6100, 330, 21), line(5200, 300, 23), line(4300, 270, 25)], ease: [false, false] },
  { name: "ginza", bars: 3, hour: [14.2, 14.3], weather: CLEAR, keys: [[5931.3, 1949.7, 1.6, 5953, 1925.5, 2.5, 50], [5939.3, 1940.7, 1.6, 5962, 1915, 2.6, 50]], walk: true, people: 1300, reach: 90 },
  { name: "drive", bars: 3, hour: [13.6, 13.9], weather: CLEAR, keys: [[5912, 1960, 1.5, 5945, 1925, 1.5, 48]], car: { kind: 0, tint: 0x8c0812, from: [-5.6, 2.2, 1.05], to: [5.4, 2.7, 0.95] } },
  { name: "scramble", bars: 2, hour: [11.6, 11.9], weather: CLEAR, keys: [[44, 3372, 30, -8, 3334, 0, 50], [27, 3361, 19, -11, 3333, 0, 52], [9, 3348, 2.6, -17, 3331, 1.3, 55]], ease: [false, true], signal: 60, people: 2400, reach: 78 },
  { name: "end", bars: 2, hour: [18.05, 18.25], weather: { ...CLEAR, cover: 0.3, mist: 0.8 }, keys: [line(5400, 420, 30), line(5700, 470, 32)], ease: [false, true] },
];
/** More of them, for another cut. */
export const SPARE: Shot[] = [
  { name: "tower", bars: 4, hour: [7.0, 7.5], weather: { ...CLEAR, mist: 0.9 }, keys: [[4560, 3880, 90, 4067, 3440, 170, 46], [4260, 3990, 150, 4060, 3430, 190, 46], [3900, 3900, 200, 4090, 3420, 200, 48], [3690, 3640, 240, 4500, 3200, 190, 52]], ease: [true, false] },
  { name: "skyline", bars: 2, hour: [15.5, 15.6], weather: CLEAR, turn: [0, { cover: 1, rain: 0, mist: 2.2 }], keys: [[-150, 1500, 210, -640, -60, 110, 40], [-420, 1420, 205, -660, -60, 112, 40]] },
  { name: "rain", bars: 2, hour: [16.4, 16.5], weather: RAIN, wet: 1, keys: [[5929.5, 1954.5, 1.5, 5952, 1927, 2.6, 46], [5932.5, 1950.5, 1.5, 5954, 1925, 2.6, 46]], walk: true, people: 1300 },
  { name: "puddle", bars: 2, hour: [17.0, 17.1], weather: RAIN, wet: 1, keys: [[34, 3366, 0.35, -10, 3336, 5, 50], [28, 3361, 0.9, -12, 3335, 5, 50]], signal: 57, people: 1500, reach: 70 },
  { name: "sundown", bars: 4, hour: [15.9, 18.9], weather: { cover: 0.46, rain: 0, mist: 0.55 }, wet: 0.7, keys: [[6750, 2250, 340, 0, 4900, 60, 42], [6300, 2400, 310, -400, 5000, 80, 42]] },
  { name: "bridge", bars: 2, hour: [19.0, 19.1], weather: CLEAR, keys: [[6700, 6750, 160, 5727, 5880, 60, 40], [6480, 6780, 130, 5700, 5850, 60, 40]] },
];
/** A day in Shibuya in twenty seconds, five for each: morning, a shower, the sun under the clouds, the lamps. Cut to bars of a second. */
const FIVE = 300 / 128;
export const DAY: Shot[] = [
  { name: "morning", bars: FIVE, hour: [7.2, 11.6], sky: [[0, { cover: 0.2, rain: 0, mist: 1.1, wet: 0 }], [1, { cover: 0.3, rain: 0, mist: 0.6, wet: 0 }]], keys: [[-7, 3320.5, 3.1, -36, 3303.5, 3.3, 52], [-37, 3301, 3.1, -66, 3283, 3.4, 52]], people: 2400, reach: 90 },
  { name: "shower", bars: FIVE, hour: [13.2, 14.6], sky: [[0, { cover: 0.45, rain: 0, mist: 0.8, wet: 0 }], [0.45, { cover: 1, rain: 0.25, mist: 2.2, wet: 0.5 }], [1, { cover: 1, rain: 0.9, mist: 3, wet: 1 }]], signal: 81, cars: 140, keys: [[15, 3352, 0.95, -20, 3325, 4.6, 52], [9.5, 3349, 0.7, -24, 3325, 4.2, 52]], people: 3000, reach: 80 },
  { name: "gold", bars: FIVE, hour: [15.9, 17.2], sky: [[0, { cover: 0.72, rain: 0, mist: 1.5, wet: 1 }], [0.6, { cover: 0.3, rain: 0, mist: 1.2, wet: 0.95 }], [1, { cover: 0.26, rain: 0, mist: 1.1, wet: 0.9 }]], signal: 68, cars: 140, keys: [[46, 3372, 30, -30, 3322, 6, 54], [31, 3356, 14, -24, 3327, 4, 53], [15, 3347.5, 3.4, -22, 3330, 3.6, 52]], ease: [false, true], people: 3000, reach: 90 },
  { name: "lamps", bars: FIVE, hour: [17.35, 18.7], sky: [[0, { cover: 0.5, rain: 0, mist: 1.0, wet: 0.95 }], [1, { cover: 0.6, rain: 0, mist: 1.2, wet: 0.95 }]], keys: [[-25.5, 3305.5, 3.1, -56, 3288, 3.4, 50], [-37.5, 3297, 3.1, -70, 3279.5, 3.5, 50], [-49, 3289, 3.1, -82, 3271.5, 3.6, 50]], people: 2400, reach: 90 },
];
export const shotOf = (name: string): Shot => { const s = [...SHOTS, ...SPARE, ...DAY].find(s => s.name === name); if (!s) throw new Error(`no shot ${name}`); return s; };
