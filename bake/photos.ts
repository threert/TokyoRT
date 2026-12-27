// The photographs and paintings in advertisements (bake/photos, all CC0): what each may sell, what in it must stay when it is cut,
// where it is calm enough for words, and in what ink. Shared by the pictures (signs.ts) and the boards (city/adverts.ts).
import { PHOTO } from "./layers.ts";

export type Photo = { id: string; /** Width by height. */ aspect: number; /** What it goes with. */ of: string[]; /** Its middle: shares of the width from the left and of the height from above. */ at: [number, number]; /** The side that has room for words. */ room?: "t" | "b" | "l" | "r"; /** Their colour. */ ink: number; layer: number };
const W = 0xffffff, K = 0x20242a;
export const PHOTOS: Photo[] = ([
  ["latte", 1.501, "coffee", 0.5, 0.5, "", K], ["espresso", 1.501, "coffee", 0.4, 0.45, "r", W], ["iced", 1.501, "coffee", 0.45, 0.6, "", W],
  ["burger", 1.332, "food burger", 0.45, 0.5, "", W], ["gyoza", 1.501, "food gyoza", 0.52, 0.5, "l", K], ["ladle", 0.666, "food ramen", 0.5, 0.72, "t", 0x5a3210], ["soup", 0.666, "food curry", 0.55, 0.55, "", K], ["noodles", 1, "food ramen", 0.4, 0.55, "", K], ["pizza", 1.502, "food italian", 0.5, 0.5, "", K],
  ["cake", 0.666, "sweet", 0.5, 0.6, "t", W], ["macaron", 1.506, "sweet", 0.5, 0.5, "", K], ["cocktail", 1.499, "drink", 0.45, 0.5, "", W], ["orange", 1.501, "water fruit", 0.45, 0.5, "", W], ["lemon", 1.501, "water", 0.5, 0.5, "", W], ["soda", 0.66, "drink water", 0.5, 0.45, "t", W], ["spritz", 1.501, "drink", 0.5, 0.45, "", K],
  ["kinkaku", 1.509, "travel", 0.55, 0.45, "", W], ["torii", 1.501, "travel", 0.4, 0.5, "", W], ["cherry", 1.504, "travel face", 0.5, 0.5, "", W], ["chair", 1.501, "home", 0.5, 0.5, "", K], ["kitchen", 1.501, "home", 0.5, 0.55, "", K], ["sofa", 1.4, "home", 0.5, 0.5, "", K],
  ["alps", 1.778, "travel water", 0.5, 0.6, "t", W], ["palms", 1.501, "travel", 0.5, 0.6, "l", K], ["wave", 1.778, "travel health", 0.45, 0.5, "", W], ["dog", 1.501, "pet", 0.4, 0.5, "r", 0x5a3a1c], ["cat", 1.504, "pet", 0.4, 0.62, "t", K], ["kitten", 1.501, "pet", 0.4, 0.5, "", W],
  ["turntable", 1.501, "phone", 0.45, 0.5, "", W], ["grado", 1.501, "phone", 0.5, 0.5, "l", K], ["roses", 0.666, "face health", 0.4, 0.75, "t", 0x6b2140], ["tulips", 1.501, "face health", 0.35, 0.5, "r", W], ["balloon", 1.494, "travel bank", 0.3, 0.6, "r", W], ["plane", 1.497, "travel", 0.6, 0.5, "", K], ["clouds", 1.335, "travel bank", 0.5, 0.6, "", W],
  ["skyline", 1.506, "bank home", 0.5, 0.65, "t", 0x123a44], ["nightcity", 1.501, "bank film", 0.5, 0.5, "", W], ["freeway", 1.501, "car film", 0.5, 0.6, "", W], ["desert", 1.778, "car travel", 0.5, 0.6, "t", W], ["pencils", 1.494, "school", 0.5, 0.6, "", W], ["library", 1.501, "school", 0.5, 0.5, "", W],
  ["bamboo", 0.75, "travel health", 0.5, 0.5, "", W], ["maple", 1.501, "travel", 0.5, 0.5, "", W], ["fuji", 1.501, "travel bank", 0.5, 0.52, "t", W], ["turtle", 1.333, "travel water", 0.45, 0.5, "", W],
  ["redfuji", 1.484, "art", 0.6, 0.5, "", W], ["utamaro", 0.683, "art", 0.5, 0.35, "", K], ["redon", 0.735, "art", 0.5, 0.6, "", W], ["renoir", 0.796, "art", 0.5, 0.35, "", W], ["vangogh", 1.003, "art", 0.45, 0.4, "", W], ["bosschaert", 0.838, "art", 0.5, 0.4, "", W], ["waterlilies", 2.151, "art", 0.5, 0.5, "", W], ["rainbridge", 0.672, "art", 0.5, 0.6, "", K],
] as [string, number, string, number, number, "" | "t" | "b" | "l" | "r", number][]).map(([id, aspect, of, x, y, room, ink], i) => ({ id, aspect, of: of.split(" "), at: [x, y], room: room || undefined, ink, layer: PHOTO + i }));
export const photo = (id: string): Photo => PHOTOS.find(p => p.id === id)!;
/** The part of a photograph that fills a place `r` times as wide as high, as uv has it: left, below, right, above. */
export function cut(p: Photo, r: number, zoom = 1): [number, number, number, number] {
  const U = Math.min(1, r / p.aspect) / zoom, V = Math.min(1, p.aspect / r) / zoom, x = Math.max(U / 2, Math.min(1 - U / 2, p.at[0])), y = Math.max(V / 2, Math.min(1 - V / 2, 1 - p.at[1])); return [x - U / 2, y - V / 2, x + U / 2, y + V / 2];
}
/** Exhibitions: the picture on the poster, what it is called, the painter. */
export const SHOWS: [string, string, string][] = [["redfuji", "北斎　赤い富士", "HOKUSAI"], ["utamaro", "歌麿　まなざし", "UTAMARO"], ["redon", "ルドン　花の夢", "REDON"], ["renoir", "ルノワール　少女たち", "RENOIR"], ["vangogh", "ゴッホ　最後の夏", "VAN GOGH"], ["bosschaert", "花の静物画　三百年", "STILL LIFE"], ["waterlilies", "モネ　水の庭", "MONET"], ["rainbridge", "広重　雨の江戸", "HIROSHIGE"]];
