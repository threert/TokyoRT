import type { Place } from "../src/places.ts";

// Additional starting positions across the survey. These are also the first
// neighborhoods in the optional, replaceable part of an installation.
export const stops: Record<string, Place> = {
  asakusa: { name: "浅草 Asakusa", x: 8863, z: -2458.16, up: 0, turn: 34.7, tilt: 3.2 },
  ikebukuro: { name: "池袋 Ikebukuro", x: 1054.58, z: -4166.71, up: 0, turn: 34.9, tilt: 3.2 },
  sangenjaya: { name: "三軒茶屋 Sangenjaya", x: -2993.57, z: 5171.43, up: 0, turn: 267.4, tilt: 3.2 },
  kiba: { name: "木場 Kiba", x: 9657.67, z: 2230.58, up: 0, turn: 92.8, tilt: 3.2 },
  nakano: { name: "中野 Nakano", x: -3019.55, z: -1757.75, up: 0, turn: 268.1, tilt: 3.2 },
  ueno: { name: "上野 Ueno", x: 6935.15, z: -2543.86, up: 0, turn: 28.6, tilt: 3.2 },
  shinagawa: { name: "品川 Shinagawa", x: 3370.01, z: 6851.13, up: 0, turn: 174.7, tilt: 3.2 },
  ariake: { name: "有明 Ariake", x: 8493.93, z: 6296.25, up: 0, turn: 236.7, tilt: 3.2 },
  nakanosakaue: { name: "中野坂上 Nakano-sakaue", x: -1623.6, z: -813.47, up: 0, turn: 276.7, tilt: 3.2 },
  shimokitazawa: { name: "下北沢 Shimokitazawa", x: -2789.07, z: 2944.18, up: 0, turn: 51.1, tilt: 3.2 },
  nakameguro: { name: "中目黒 Nakameguro", x: -152.68, z: 5014.37, up: 0, turn: 316.3, tilt: 3.2 },
  kinshicho: { name: "錦糸町 Kinshicho", x: 10397.49, z: -695.32, up: 0, turn: 86.5, tilt: 3.2 },
};

// Survey footpaths covered by the optional launch cache.
export const walks = ["渋谷センター街", "竹下通り"];

// A 60 m sidewalk, also used for the out-and-back stress test.
export const sidewalk = [[-194.67, 3293.36], [-248.91, 3267.8]];

// Waypoints in survey metres for the installation's continuous road walk.
export const loop: [x: number, z: number][] = [
  [13, 3341], [-190, 3285], [353, 2675], [490, 2290], [-8, -432], [386, -499],
  [1668, -615], [6560, -780], [5950, 905], [5931, 1950], [4500, 2600], [1241, 2650], [13, 3341],
];
