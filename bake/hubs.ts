/** Where the city is busiest: middle, radius in metres, and how busy, 0 to 1. */
export const HUBS: { name: string; x: number; z: number; r: number; busy: number }[] = [
  { name: "Shibuya", x: -3, z: 3338, r: 260, busy: 1 }, { name: "Shinjuku", x: 40, z: -330, r: 420, busy: 1 }, { name: "Kabukicho", x: 120, z: -470, r: 300, busy: 1 }, { name: "Ginza", x: 5924, z: 1948, r: 420, busy: 0.95 }, { name: "Sukiyabashi", x: 5745, z: 1960, r: 250, busy: 1 },
  { name: "Akihabara", x: 6600, z: -960, r: 380, busy: 1 }, { name: "Tokyo Station", x: 6022, z: 928, r: 420, busy: 0.8 }, { name: "Ikebukuro", x: 905, z: -4390, r: 380, busy: 0.95 }, { name: "Ueno", x: 6905, z: -2590, r: 320, busy: 0.9 }, { name: "Asakusa", x: 8696, z: -2796, r: 420, busy: 0.8 },
  { name: "Shinagawa", x: 3453, z: 6779, r: 350, busy: 0.75 }, { name: "Harajuku", x: 200, z: 1950, r: 420, busy: 0.95 }, { name: "Roppongi", x: 2600, z: 2960, r: 350, busy: 0.8 }, { name: "Shimbashi", x: 5270, z: 2560, r: 300, busy: 0.85 },
];
