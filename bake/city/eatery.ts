import type { Tenant } from "./tenants.ts";

/** These are stock and service choices inferred for generated small
 * shops. A known tenant type always takes priority over a name match. */
export function smallKitchen(name:string,tenant?:Tenant) {
  if(tenant)return;
  const s=name.normalize("NFKC");
  if(/カレー|咖喱/.test(s))return "curry";
  if(/寿司|鮨|すし/.test(s))return "sushi";
  if(/定食|食堂|御膳|牛丼/.test(s))return "diner";
  if(/立ち?飲み?|立呑|立ち呑/.test(s))return "standing";
  if(/お好み焼|鉄板焼/.test(s))return "grill";
  if(/居酒屋|酒場|酒処|串揚|串カツ|焼鳥|焼き鳥/.test(s))return "pub";
}
export type SmallKitchen=ReturnType<typeof smallKitchen>;
