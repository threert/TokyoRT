// Where one can go, what the places are called, and the flight that shows the city: x and z in metres from Shinjuku station,
// x to the east, z to the south.
export type Place = { name: string; x: number; z: number; /** Metres over the ground. */ up: number; /** Heading in degrees, 0 north, 90 east. */ turn: number; tilt?: number };
/** Keys 1 to 9 and 0. */
export const PLACES: Place[] = [
  { name: "渋谷 Shibuya", x: 13, z: 3341, up: 0, turn: 92, tilt: 4 },
  { name: "センター街 Center-gai", x: -190, z: 3285, up: 0, turn: 100, tilt: 3 },
  { name: "キャットストリート Cat Street", x: 353, z: 2675, up: 0, turn: 20 },
  { name: "原宿 Harajuku", x: 490, z: 2290, up: 0, turn: 20, tilt: 2 },
  { name: "新宿 Shinjuku", x: 139.5, z: -447, up: 0, turn: 272, tilt: 3 },
  { name: "銀座 Ginza", x: 5931.3, z: 1949.7, up: 0, turn: 42, tilt: 2 },
  { name: "東京駅 Tokyo Station", x: 5905, z: 935, up: 0, turn: 86, tilt: 4 },
  { name: "秋葉原 Akihabara", x: 6560, z: -780, up: 0, turn: 350, tilt: 6 },
  { name: "東京タワー Tokyo Tower", x: 4300, z: 3640, up: 60, turn: 311, tilt: 12 },
  { name: "東京湾から Over the bay", x: 9795, z: 1342, up: 330, turn: 250, tilt: -3 },
];
/** A pavement outside the film area. The map gives it its own shortcut. */
export const streetStops: Place[] = [
  { name: "青山 Aoyama", x: 1241, z: 2650, up: 0, turn: 294, tilt: 3 },
];
/** Metres over the ground where the city has no streets yet: from there its blocks look like what they stand for. */
export const ALOFT = 190;
/** Quarters of the town, by their middle. */
const AREAS: [string, number, number][] = [
  ["新宿 Shinjuku", 0, 0], ["歌舞伎町 Kabukichō", 200, -555], ["西新宿 Nishi-Shinjuku", -723, 11], ["大久保 Ōkubo", -45, -1265], ["高田馬場 Takadanobaba", 298, -2552], ["代々木 Yoyogi", 136, 721], ["千駄ヶ谷 Sendagaya", 977, 932], ["明治神宮 Meiji Shrine", -100, 1480], ["原宿 Harajuku", 199, 2152], ["表参道 Omotesandō", 1067, 2707], ["渋谷 Shibuya", 0, 3339], ["恵比寿 Ebisu", 868, 4760], ["青山 Aoyama", 2125, 1875], ["六本木 Roppongi", 2785, 2973], ["麻布 Azabu", 3300, 3728], ["赤坂 Akasaka", 3300, 1786], ["四谷 Yotsuya", 2667, 399], ["市ヶ谷 Ichigaya", 3183, -155], ["神楽坂 Kagurazaka", 3572, -1265], ["飯田橋 Iidabashi", 4024, -1376], ["九段 Kudan", 4566, -599], ["皇居 Imperial Palace", 4729, 488], ["永田町 Nagatachō", 3933, 1509], ["霞が関 Kasumigaseki", 4476, 1753], ["虎ノ門 Toranomon", 4431, 2507], ["芝公園 Shiba", 4060, 3439], ["新橋 Shimbashi", 5226, 2585], ["浜松町 Hamamatsuchō", 5118, 3805], ["銀座 Ginza", 5832, 1986], ["築地 Tsukiji", 6347, 2674], ["丸の内 Marunouchi", 5742, 932], ["八重洲 Yaesu", 6375, 1032], ["日本橋 Nihonbashi", 6691, 621], ["神田 Kanda", 6366, -244], ["秋葉原 Akihabara", 6564, -976], ["本郷 Hongō", 5380, -2041], ["月島 Tsukishima", 7550, 2840], ["勝どき Kachidoki", 6917, 3395], ["門前仲町 Monzen-Nakachō", 8635, 1953], ["豊洲 Toyosu", 8635, 3839], ["お台場 Odaiba", 6827, 6945], ["品川 Shinagawa", 3463, 6779], ["目黒 Meguro", 1383, 6168], ["中目黒 Nakameguro", -136, 5059], ["池袋 Ikebukuro", 940, -4427], ["中野 Nakano", -3129, -1775], ["上野 Ueno", 6917, -2685], ["浅草 Asakusa", 8698, -2796], ["押上 Oshiage", 9964, -2274], ["両国 Ryōgoku", 8363, -710],
];
/** What a place is called. */
export const area = (x: number, z: number): string => { let name = "", best = Infinity; for (const [n, a, b] of AREAS) { const d = Math.hypot(a - x, b - z); if (d < best) { best = d; name = n; } } return best < 2600 ? name : "東京 Tokyo"; };
/** x, z, metres over the ground, and metres a second. Round the whole of it in some four minutes, and on from the start. */
export const FLIGHT: [number, number, number, number][] = [
  // Shinjuku: Yasukuni-dori, the station, the platforms of Yoyogi.
  [340, -376, 9, 14], [240, -391, 6, 12], [180, -409, 4, 12], [138, -426, 3.5, 12], [80, -444, 4, 12], [22, -455, 7, 13], [-28, -440, 16, 16], [-52, -390, 17, 20], [-48, -300, 22, 26], [-30, -200, 48, 34], [-38, -60, 100, 42], [-36, 120, 168, 48], [0, 230, 180, 52], [66, 350, 130, 56], [120, 600, 80, 64],
  // The shrine's wood, Harajuku, and down the street to the crossing of Shibuya.
  [120, 1000, 120, 90], [160, 1500, 160, 110], [160, 2100, 150, 105], [70, 2700, 120, 74], [28, 3080, 74, 44], [28, 3190, 44, 28], [28, 3260, 24, 18], [20, 3310, 13, 14], [16, 3338, 10, 14], [50, 3342, 12, 18], [105, 3341, 34, 28], [170, 3341, 66, 40],
  // Over Aoyama and Roppongi to the tower.
  [300, 3320, 120, 64], [700, 3200, 200, 110], [1700, 2950, 250, 145], [2800, 2650, 270, 145], [3700, 2550, 270, 120], [4240, 2820, 230, 90], [4420, 3260, 175, 64], [4330, 3640, 160, 60], [4520, 3860, 160, 66], [4900, 3560, 170, 90],
  // Ginza along its main street, then the station.
  [5290, 2820, 130, 80], [5580, 2350, 90, 54], [5697, 2204, 60, 36], [5795, 2091, 30, 24], [5893, 1977, 12, 16], [5945, 1919, 7, 13], [5990, 1867, 6, 13], [6035, 1815, 8, 16], [6108, 1730, 20, 26], [6206, 1617, 70, 46], [6330, 1420, 130, 64], [6290, 1130, 215, 64], [6060, 870, 225, 60], [5760, 850, 150, 64],
  // The moats of the palace, Kanda, Akihabara.
  [5400, 640, 110, 84], [5250, 200, 130, 96], [5600, -250, 160, 96], [6100, -480, 150, 76], [6480, -640, 100, 50], [6620, -860, 110, 44], [6480, -1080, 185, 60],
  // Home over the houses.
  [6000, -1200, 190, 105], [5000, -1050, 230, 150], [3900, -800, 230, 150], [2900, -560, 190, 140], [1900, -470, 130, 110], [1200, -440, 90, 76], [800, -330, 72, 50], [660, -285, 48, 36], [560, -302, 26, 24], [480, -323, 15, 18], [410, -346, 11, 15], [340, -376, 9, 14],
];
