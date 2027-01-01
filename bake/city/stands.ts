// Which cars stand about, in lots, on drives and at the kerb, and in what colours: as often as one meets them in Tokyo.
import { cafeKind } from "./cafe-plan.ts";
import { serviceOf } from "./studio-plan.ts";
import { Dice } from "./data.ts";

const KINDS = [[3, "car.carry"], [3.2, "car.nv"], [2.6, "car.fit"], [1.6, "car.march"], [1.6, "car.swift"], [0.9, "car.axela"], [1.6, "car.eclass"], [0.9, "car.audi"], [2, "car.cx"], [0.15, "car.eighties"]] as const, HOMES = [[2.2, "car.fit"], [1.4, "car.march"], [1.4, "car.swift"], [0.9, "car.axela"], [2, "car.cx"], [1.2, "car.eclass"], [0.8, "car.audi"], [1.8, "car.carry"], [0.4, "car.eighties"]] as const;
const LONG: Record<string, number> = { "car.carry": 3.4, "car.nv": 4.4, "car.fit": 4, "car.march": 3.8, "car.swift": 3.9, "car.axela": 4.5, "car.eclass": 4.9, "car.audi": 4.5, "car.cx": 4.6, "car.eighties": 4.7 };
const PAINT = [[34, 0xe9e9e6], [18, 0x16181b], [14, 0xb9bdc0], [10, 0x5e6367], [6, 0x1d3557], [4, 0x8f1d1b], [3, 0x5b4636], [3, 0x31493c], [2, 0xc9b98f], [2, 0x7fa0b4]] as const, WORK = [[70, 0xeeeeea], [14, 0xb9bdc0], [8, 0x16181b], [4, 0x8fb0bd], [4, 0x2c3e57]] as const;
export type Stand = { piece: string; tint: number; /** Metres. */ long: number };
export function parkedCar(d: Dice, home = false): Stand {
  const piece = d.weigh(home ? HOMES : KINDS), work = piece === "car.nv" || piece === "car.carry"; return { piece, tint: d.weigh(work ? WORK : PAINT), long: LONG[piece] };
}

/** Match the text printed on the eight boards in bake/signs.ts. Some
 *  trades have no matching board. Leave their pavement for a display. */
export function boardOf(trade: string, name: string,tenant?:import("./tenants.ts").Tenant): string | undefined {
  if (trade === "salon" && serviceOf(name,tenant) === "hair") return "prop.aboard4";
  if (trade !== "food") return;
  if (tenant==="ramen"||/らーめん|ラーメン|金伝丸/.test(name)) return "prop.aboard7";
  if (cafeKind(name,tenant)) return "prop.aboard2";
  if (/菓子|ケーキ|cake/i.test(name)) return "prop.aboard6";
  if (tenant==="sushi"||/寿司|鮮魚|海鮮/.test(name)) return "prop.aboard1";
  if (/居酒屋|焼鳥|とりいちず|酒場|立ち飲み|串揚げ|もつ鍋|bar/i.test(name)) return "prop.aboard5";
  if (/定食|洋食|カレー|食堂|dining/i.test(name)) return "prop.aboard";
}
