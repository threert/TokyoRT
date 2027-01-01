// The shops behind the glass: a room with its floor, walls and ceiling, furnished for its trade and lit by its own lamps.
import { dumplingShop } from "../../src/glazing.ts";
import { panelsOnBooks } from "./book-light.ts";
import { diningFinish, requestDining } from "./dining-light.ts";
import { foodSlips } from "./food-slips.ts";
import { boutiqueFinish,storeFinish } from "./portal.ts";
import { smallKitchen } from "./eatery.ts";
import { tavern } from "./tavern.ts";
import { EMISSIVE, INDOOR, layer, POSTERS } from "../layers.ts";
import { look, type Builder, type Frame, type Look, type V3 } from "./build.ts";
import type { Dice } from "./data.ts";
import { pictured } from "../kit/interior.ts";
import { caseShade,windowShade } from "./display-light.ts";
import { collection, fashionShop } from "./fashion.ts";
import { goodsOf, showroom, type ShopWindow } from "./merchandise.ts";
import { cuisine } from "./samples.ts";
import { footwear,shoeShop } from "./shoes.ts";
import { watchShop } from "./watches.ts";
import { restaurant } from "./restaurant.ts";
import { capsuleShop } from "./capsules.ts";
import { mobiles } from "./mobiles.ts";
import { cafeKind,cafePlan } from "./cafe-plan.ts";
import { cafe,cafeFinish } from "./cafe.ts";
import { studio } from "./studio.ts";
import { contactPatches, serviceOf, studioPlan } from "./studio-plan.ts";
import { pharmacy } from "./pharmacy.ts";
import { ceilingRows, shopLining } from "./retail-light.ts";
import { exhibitionHall, museumFinish } from "./exhibition.ts";
import { diningRoom } from "./meal-counter.ts";
import { florist } from "./florist.ts";
import { giftShop } from "./gifts.ts";
import { accessoryShop } from "./accessories.ts";
import { emptyUnit,floorGuide } from "./ground-lobby.ts";
import { takeaway, coffeeFinish } from "./takeaway.ts";

/** What a shop's room is painted with. Behind glass it is dark by day: ceilings left black or open, walls of wood, brick and deep colours, so that the lamps
 *  and the goods stand out. White all over are those who sell by the piece under tubes, and clinics. */
export function tones(trade: string, d: Dice): { floor: Look; side: Look; back: Look; top: Look } {
  const paint = (l: number[]) => look(d.pick(l), INDOOR, 0.9), wood = () => look(d.pick([0x9a7249, 0x6d4a31, 0x54382a, 0x7d5a3c]), layer.wood, 0.55), deep = [0x2b2a29, 0x3a3733, 0x4b4640, 0x33363a], cast = look(0x6f6a64, layer.concreteWorn, 0.7);
  if (trade === "food") return { floor: d.chance(0.5) ? wood() : cast, side: d.weigh([[2, paint([0xc9aa80, 0x9c6a50, 0x8a6a48])], [1.6, wood()], [1, paint([0x5b2f28, 0x3f4a44, 0x4a3a30])], [0.8, paint([0xddccb0, 0xe4d9c4])]] as const), back: d.chance(0.55) ? wood() : paint([0x6a4a38, 0x9c6a50, 0x3a3431]), top: d.chance(0.72) ? paint(deep) : paint([0xcfc6b4]) };
  if (trade === "clothes" || trade === "salon") return { floor: d.weigh([[2, wood()], [2, cast], [1, look(0xa8a59d, layer.concrete, 0.6)]] as const), side: d.weigh([[1.4, paint([0x8c857a, 0x6e6a63])], [1.2, paint(deep)], [1.3, wood()], [1.1, paint([0xdedbd2])]] as const), back: d.weigh([[2, paint(deep)], [1.4, wood()], [1, paint([0xbdb6a8, 0x7f3f35, 0x2f4550])]] as const), top: d.chance(0.68) ? paint(deep) : paint([0xdedbd2]) };
  if (trade === "books") return { floor: wood(), side: d.chance(0.6) ? wood() : paint([0xbfb7a6]), back: paint([0x6b5a48, 0x8c857a]), top: d.chance(0.5) ? paint(deep) : paint([0xdedbd2]) };
  if (trade === "goods") return { floor: look(d.pick([0xc9c7c0, 0xaaa79f]), layer.granite, 0.3), side: paint([0xd8d5cc, 0xc4c0b6]), back: paint([0xcfccc3, 0x9aa39c]), top: d.chance(0.35) ? paint(deep) : paint([0xe3e1da]) };
  return { floor: look(d.pick([0x9a948a, 0x7d7a74, 0x6a6f74]), layer.granite, 0.4), side: d.chance(0.45) ? wood() : paint([0xb9b3a6, 0xa5a79f, 0x8d9698]), back: d.chance(0.4) ? wood() : paint([0x9b9789, 0x5f6b70]), top: d.chance(0.4) ? paint(deep) : paint([0xd4d1c8]) };
}

export type Trade = "goods" | "food" | "clothes" | "office" | "books" | "salon";
// Generated names must fit the room and stock supplied by the kit.
const NAMES: Record<Trade, string[]> = {
  goods: ["薬局", "コンビニ", "ドラッグ", "マート", "雑貨", "100円均一", "食品", "日用品", "酒店", "DRUG", "MARKET", "スーパー", "食料品", "ミニマート", "ストア"],
  food: ["居酒屋", "焼鳥", "ラーメン", "寿司", "焼肉", "中華", "酒場", "串揚げ", "うどん", "そば処", "定食", "洋食", "珈琲", "喫茶", "お好み焼", "韓国料理", "立ち飲み", "餃子", "もつ鍋", "カレー", "BAR", "CAFE", "DINING", "とんかつ", "天ぷら", "牛丼"],
  clothes: ["古着", "洋品店", "紳士服", "VINTAGE", "TAILOR", "靴", "帽子", "きもの", "WEAR", "ジーンズ"],
  office: ["不動産", "歯科", "法律事務所", "旅行", "英会話", "鍼灸院", "眼科", "クリニック", "税理士", "整体", "占い", "質"],
  books: ["書店", "古書", "BOOKS", "まんが", "文具"], salon: ["美容室", "理容", "SALON", "ネイル", "写真館"],
};
const SURNAMES = ["さくら", "みやび", "大和", "一番", "松", "鶴亀", "福", "寿", "月", "空", "山", "結", "楽", "日和", "小町", "まるや", "たけし", "こばと", "すずめ", "ふじ", "天", "龍", "金", "銀", "本店", "中央"];
export function trading(d: Dice, kind?: Trade): { trade: Trade; name: string } {
  const trade = kind ?? d.weigh([[3, "goods"], [3.4, "food"], [2, "clothes"], [0.9, "office"], [0.8, "books"], [0.8, "salon"]] as const), word = d.pick(NAMES[trade]);
  return { trade, name: d.chance(0.45) ? word : /^[A-Z]/.test(word) ? `${word} ${d.pick(["TOKYO", "PLUS", "88", "No.9", "ONE"])}` : d.chance(0.5) ? word + d.pick(SURNAMES) : d.pick(SURNAMES) + word };
}
/** What a name on a board is likely to sell. */
export function tradeOf(text: string): Trade | undefined {
  // Specific terms precede substrings (e.g. a shoe retailer containing
  // マート). Keep the survey spelling for the board and the placement trace.
  const name = text.normalize("NFKC").toUpperCase();
  if (footwear(name) || /\b(ZARA|LEVI'S|ANAP|BALENCIAGA)\b|服飾|洋服/.test(name)) return "clothes";
  if (/銀行|信金|信用金庫|\bJTB\b|医院|診療所|弁護士|税理士|ホテル|\bHOTEL\b/.test(name)) return "office";
  if (cuisine(name) || cafeKind(name)) return "food";
  if (/スターバックス|レストラン|バーガー|マクドナルド|コーヒー|パーラー|吉野家|もんじゃ|スパゲッティ|\b(COFFEE|UDON|GRILL|DINING|BURGER|CAFE|RESTAURANT)\b/.test(name)) return "food";
  if (goodsOf(name)!=="market") return "goods";
  if (/カメラ|家電|電機|電器|コンタクト|メガネ|眼鏡|薬店|薬品|ドラッグ|ファミリーマート|セブン[・ー-]?イレブン|ローソン/.test(name)) return "goods";
  if (/書籍|古本|本屋/.test(name)) return "books";
  for (const k of Object.keys(NAMES) as Trade[]) if (NAMES[k].some(n => text.includes(n))) return k;
  // Keep the trade of an existing survey sign when its specific stock is unavailable.
  if (/青果|金券|携帯|電器|おもちゃ|花/.test(text)) return "goods";
}

export type Rooms = ((x: number, z: number) => boolean)[];
type Wall = { x: number; z: number; tx: number; tz: number; nx: number; nz: number };
/** The hall behind the doors of a stair: a stone floor, a lift, letter boxes, a notice, a light that never goes out. (u, w): the middle and
 *  the width of its doors. False if there is no room for it. */
export function hall(b: Builder, f: Wall, u: number, w: number, y: number, h: number, d: Dice, free: (x: number, z: number) => boolean, rooms: Rooms): boolean {
  const near = 0.17, half = w / 2 + 0.20, at = (a: number, c: number): [number, number] => [f.x + f.tx * a - f.nx * c, f.z + f.tz * a - f.nz * c]; let D = 0.9;
  while (D < 3.6 && [-half - 0.05, 0, half + 0.05].every(a => { const p = at(u + a, D + 0.6); return free(...p) && !rooms.some(r => r(...p)); })) D += 0.3; if (D < 1.4) return false;
  rooms.push((x, z) => { const dx = x - f.x, dz = z - f.z, a = dx * f.tx + dz * f.tz - u, c = -(dx * f.nx + dz * f.nz); return Math.abs(a) < half + 0.15 && c > 0 && c < D + 0.2; });
  const P = (a: number, c: number, v: number): V3 => { const [x, z] = at(u + a, c); return [x, y + v, z]; }, L = -half, R = half, T: V3 = [f.tx, 0, f.tz], N: V3 = [f.nx, 0, f.nz], UP: V3 = [0, 1, 0];
  const floor = look(d.pick([0xb9b3a8, 0x8d8a86, 0xd3cec4, 0x6b6763]), layer.granite, 0.28), wall = d.pick([look(0xb9b09e, INDOOR, 0.9), look(0x8f8a80, layer.granite, 0.35), look(0xa39a8a, layer.tile45x95, 0.45), look(0x8a6a4c, layer.wood, 0.55), look(0xcfccc3, INDOOR, 0.9)]), top = look(d.pick([0xcfccc4, 0x4b4640]), INDOOR, 0.9), steel = look(0xb6babc, layer.metal, 0.32, 0.8), dark = look(0x232527, layer.paint, 0.5);
  b.inside(() => {
    b.quad(P(L, near, 0), P(R, near, 0), P(R, D, 0), P(L, D, 0), floor); b.quad(P(L, D, h), P(R, D, h), P(R, near, h), P(L, near, h), top); b.quad(P(L, D, 0), P(R, D, 0), P(R, D, h), P(L, D, h), wall); b.quad(P(L, near, 0), P(L, D, 0), P(L, D, h), P(L, near, h), wall); b.quad(P(R, D, 0), P(R, near, 0), P(R, near, h), P(R, D, h), wall);
    for (const s of [L, R]) { const e = Math.sign(s); b.quad(...(e < 0 ? [P(s, near, 0), P(-w / 2, near, 0), P(-w / 2, near, h), P(s, near, h)] : [P(w / 2, near, 0), P(s, near, 0), P(s, near, h), P(w / 2, near, h)]).reverse() as [V3, V3, V3, V3], wall); }
    // The lift, at the back: two leaves of steel in a frame, a number over it, a button beside it that glows.
    const back: Frame = { o: P(0, D, 0), x: T, y: UP, z: N }, c = half > 0.85 ? d.pick([-1, 1]) * (half - 0.66) : 0; b.plate(back, c, 1.06, 1.08, 2.16, 0, 0.03, 0.006, 0.004, dark); for (const e of [-1, 1]) b.plate(back, c + e * 0.225, 1.04, 0.443, 2.06, 0.03, 0.036, 0.003, 0.002, steel);
    b.plate(back, c, 2.24, 0.24, 0.09, 0, 0.02, 0.006, 0.003, dark); b.quad(P(c - 0.03, D - 0.021, 2.215), P(c + 0.03, D - 0.021, 2.215), P(c + 0.03, D - 0.021, 2.265), P(c - 0.03, D - 0.021, 2.265), look(0xff7a2a, EMISSIVE, 0.5, 0.7)); b.plate(back, c + 0.68 * (c > 0 ? -1 : 1), 1.08, 0.08, 0.2, 0, 0.012, 0.01, 0.003, steel); b.plate(back, c + 0.68 * (c > 0 ? -1 : 1), 1.08, 0.028, 0.028, 0.012, 0.016, 0.012, 0.002, look(0xffb14a, EMISSIVE, 0.4, 0.6));
    // Letter boxes in rows on one side, a board of notices on the other.
    const s = d.chance(0.5) ? 1 : -1, sideOf = (e: number): Frame => ({ o: P(e * half, (near + D) / 2, 0), x: [-e * -f.nx, 0, -e * -f.nz], y: UP, z: [-e * f.tx, 0, -e * f.tz] }), long = D - near - 0.3, n = Math.max(2, Math.min(5, Math.floor(long / 0.3))), tone = look(d.pick([0xc3c6c6, 0x8f9698, 0xd9d2c0, 0x5d6468]), layer.metal, 0.4, 0.6), S = sideOf(s);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = (i - (n - 1) / 2) * 0.295, v = 0.92 + k * 0.17; b.plate(S, a, v, 0.285, 0.16, 0, 0.13, 0.004, 0.003, tone); b.plate(S, a, v + 0.045, 0.21, 0.022, 0.13, 0.133, 0.003, 0.001, dark); if (d.chance(0.8)) b.plate(S, a - 0.05, v - 0.03, 0.1, 0.03, 0.13, 0.1315, 0.002, 0.0005, look(0xf4f2ea, layer.paint, 0.6)); }
    const O = sideOf(-s); b.plate(O, 0, 1.45, Math.min(0.9, long), 0.62, 0, 0.02, 0.006, 0.004, look(0x3f6a50, layer.paint, 0.85)); for (let i = 0; i < 4; i++) if (d.chance(0.8)) b.plate(O, (i - 1.5) * Math.min(0.21, long / 4.4), 1.45 + d.range(-0.08, 0.08), Math.min(0.18, long / 5), d.range(0.2, 0.27), 0.02, 0.0215, 0.002, 0.0005, look(d.pick([0xf8f7f2, 0xf8f7f2, 0xf6e9a8, 0xe0ecf5]), layer.paint, 0.8));
    // Light from the ceiling: the lamp itself, and what rays are told of it.
    b.quad(P(-0.42, D * 0.45, h - 0.012), P(-0.42, D * 0.45 + 0.24, h - 0.012), P(0.42, D * 0.45 + 0.24, h - 0.012), P(0.42, D * 0.45, h - 0.012), look(0xfff0d8, EMISSIVE, 0.5, 0.62));
  });
  b.glows.sheet([Float32Array.from([P(-half * 0.8, near + 0.2, h - 0.03), P(half * 0.8, near + 0.2, h - 0.03), P(half * 0.8, D - 0.2, h - 0.03), P(-half * 0.8, D - 0.2, h - 0.03)].flat())], look(0xfff0dc, EMISSIVE, 0.5, 0.44), 0, true);
  if (D > 2 && d.chance(0.6)) { const [x, z] = at(u + (c0(d) ? 1 : -1) * (half - 0.24), D - 0.3); b.put("prop.pot", x, y, z, 0, { tint: 0xb9b2a4 }); b.put("leaf.mound1", x, y + 0.27, z, 1.3, { s: 0.55, sy: 1.5 }); }
  return true;
}
const c0 = (d: Dice) => d.chance(0.5);
export type ShopPlan = { left: number; right: number; depth: number };
/** Measure the bay before choosing its door. An occupied shop can reach
 *  20 cm across its edge. Probing beyond that edge into the neighboring
 *  tenant used to collapse the entire room to the depth of a display. */
export function shopPlan(f: Wall, u0: number, u1: number, free: (x: number,z: number) => boolean, rooms: Rooms): ShopPlan | undefined {
  const at = (u: number, w: number): [number,number] => [f.x+f.tx*u-f.nx*w, f.z+f.tz*u-f.nz*w];
  const within = (u: number) => [0.27,0.5,0.78].every(w => free(...at(u,w)));
  while (u1-u0 > 0.5 && !within(u1+0.05)) u1 -= 0.1;
  while (u1-u0 > 0.5 && !within(u0-0.05)) u0 += 0.1;
  if (u1-u0 <= 0.5) return;
  const probes = [u0+0.22, u0+(u1-u0)*0.35, u0+(u1-u0)*0.65, u1-0.22];
  let depth = 0.7;
  while (depth < 7) {
    const next = depth+0.4;
    // An opposite frontage also needs a doorway and a back wall. Avoid
    // using all of a narrow building for the first tenant along the street.
    if (depth >= 1.9 && !free(...at((u0+u1)/2,next+2.2))) break;
    // Leave 45 cm for the windows of the wall behind this shop.
    if (!free(...at(u0-0.02,next+0.45)) || !free(...at(u1+0.02,next+0.45))) break;
    if (probes.some(u => {
      const p = at(u,next+0.45);
      return !free(...p) || rooms.some(r => r(...p) || r(...at(u,next)));
    })) break;
    depth = next;
  }
  return { left: u0, right: u1, depth };
}

/** A rectangular bay may stop at an acute corner or a neighbouring
 * stair. Probe a narrower continuation behind the central aisle. The
 * two wings stay at their original depth. Include the buffer beside every
 * existing room, even if the new probes straddle a narrow partition. */
export function rearAisle(f: Wall, shop: ShopPlan, passage:[number,number], free:(x:number,z:number)=>boolean, rooms:Rooms){
  const [a,c]=passage, mid=(a+c)/2, half=(c-a)/2;
  if (shop.depth<1.9 || half<.5) return;
  const fits=(u:number,w:number)=>{
    const x=f.x+f.tx*u-f.nx*w,z=f.z+f.tz*u-f.nz*w;
    return free(x,z) && !rooms.some(r=>r(x,z));
  };
  let best:ShopPlan|undefined, value=0;
  for (const margin of [1.0,.68,.38,.18]){
    const l=a-margin,r=c+margin;
    if (l<shop.left+.88 || r>shop.right-.88) continue;
    const trial=shopPlan(f,l,r,free,rooms);
    if (!trial || trial.left>l+.01 || trial.right<r-.01 || trial.depth<shop.depth+1.45) continue;
    const n=Math.ceil((r-l+.2)/.19);
    let depth=shop.depth;
    depthBand: while(depth<trial.depth-.05){
      const next=Math.min(depth+.2,trial.depth);
      for (let i=0;i<=n;i++){
        const u=l-.10+(r-l+.20)*i/n;
        if (!fits(u,next) || !fits(u,next+.22)) break depthBand;
      }
      depth=next;
    }
    const score=(depth-shop.depth)*(r-l);
    if (depth>=shop.depth+1.45 && score>value && fits(mid,depth+.4)){
      best={left:l,right:r,depth}; value=score;
    }
  }
  return best;
}

/** Test both jambs before falling back to a display window. The door is
 *  recessed 20 cm and opens onto a 90 cm wide passage. */
export function shopAccess(plan: ShopPlan | undefined, left: number, right: number, width: number, preferLeft: boolean) {
  if (!plan || plan.depth < 1.45 || right-left < width) return;
  const first = left, last = right-width;
  for (const start of preferLeft ? [first,last] : [last,first]) {
    const center = start+width/2;
    if (center-0.45 >= plan.left && center+0.45 <= plan.right) return start;
  }
}

/** Furnishes the space behind a wall and records the occupied depth. */
export function room(b: Builder, f: Wall, plan: ShopPlan | undefined, y: number, h: number, trade: Trade, d: Dice, rooms: Rooms, lighting = 1, window?: ShopWindow) {
  if (!plan) return;
  const { left:u0, right:u1, depth:D } = plan, W = u1-u0;
  const at = (u: number, w: number): [number, number] => [f.x + f.tx * u - f.nx * w, f.z + f.tz * u - f.nz * w], near = 0.27;
  const recess=window?.recess;
  rooms.push((x,z)=>{
    const dx=x-f.x,dz=z-f.z,u=dx*f.tx+dz*f.tz,w=-(dx*f.nx+dz*f.nz);
    if (w<=0 || u<=u0-.2 || u>=u1+.2) return false;
    return w<D+.2 || (!!recess && u>recess.left-.2 && u<recess.right+.2 && w<recess.depth+.2);
  });
  const P = (u: number, w: number, v: number): V3 => { const [x, z] = at(u, w); return [x, y + v, z]; }, turn = Math.atan2(-f.tz, f.tx);
  const show=window?.exhibition;
  const passive=window?.tenant==="vacant"||window?.tenant==="basement";
  const meal=trade==="food" && window && !window.takeaway ? cuisine(window.name,window.tenant) : undefined;
  const coffee=trade==="food" && window && !show && !meal && !window.takeaway ? cafeKind(window.name,window.tenant) : undefined;
  const use=window?.tenant;
  const diner=trade==="food" && !show && !meal && !coffee && !window?.takeaway &&
    (use==="burgers" || use==="sushi" || use==="diner")?use:undefined;
  const small=trade==="food" && window && !window.surveyed && !passive && !show && !window.takeaway && !meal && !coffee ?
    smallKitchen(window.name,use) : undefined;
  const localLight=b.walkLighting && trade==="food" && window && !window.surveyed && !window.takeaway && !show && !meal && !diner && !small && !coffee && !passive && !recess && D-near>=1.6 && dumplingShop(window.name);
  const firstFixture=b.placed.length, firstPanel=b.pos.length/3;
  const litWindow=b.walkLighting && trade==="clothes" && window && !recess && !window.takeaway && !show && !passive &&
    !footwear(window.name,use) && D-near>1.43 && (collection(window.name)==="denim"||collection(window.name)==="tailor");
  const tables=coffee||diner||small ? cafePlan(plan,coffee??(diner==="burgers"||small==="standing"?"coffee":"kissaten"),window?.passage) : undefined;
  const service = trade === "salon" && window ? serviceOf(window.name,window.tenant) : undefined;
  const kicks=window && trade==="clothes" && footwear(window.name,window.tenant);
  const stock=window && trade==="goods"?goodsOf(window.name,window.tenant):undefined;
  const finish = stock==="capsules" ?
    {floor:look(0xb48459,layer.wood,.52),side:look(0x454447,INDOOR,.57),
      back:look(0x332e30,INDOOR,.61),top:look(0x282935,INDOOR,.48)} : show ? museumFinish(show) : window?.takeaway ? coffeeFinish : tones(trade, d);
  const portal=window&&storeFinish(window.name,use);
  const { floor, side, back, top } = coffee?cafeFinish(coffee):portal?boutiqueFinish(portal):finish;
  b.inside(() => {
    const setup=service && studioPlan(plan,window?.passage,service,window?.panes);
    const line=trade==="clothes" && window&&!kicks?collection(window.name):undefined;
    const shading=service && setup ? contactPatches(service,setup.stations,setup.waiting) :
      line&&line!=="shoes"&&window ? windowShade(plan,window,!!portal||line==="coat"||line==="vintage",line==="hats") :
      window&&(stock==="jewels"||stock==="optics")?caseShade(plan,window):tables?.shading;
    const finish={floor,side,back,top};
    shopLining(b,P,u0,u1,near,D,h,localLight||litWindow?diningFinish(finish,!!litWindow):finish,window,shading);
    // Back of the front wall, over the window.
    b.quad(P(u1, near, h - 0.35), P(u0, near, h - 0.35), P(u0, near, h), P(u1, near, h), side);
    const skirt=look(0x4a4038,layer.paint,.6);
    for (const [l,r,z] of recess?[[u0,recess.left,D],[recess.right,u1,D],[recess.left,recess.right,recess.depth]]:[[u0,u1,D]])
      b.quad(P(l,z-.01,0),P(r,z-.01,0),P(r,z-.01,.08),P(l,z-.01,.08),skirt);
    if (!show && !meal && !kicks && !window?.takeaway && !recess && (!stock||stock==="market"||stock==="care"||stock==="devices"||stock==="capsules") && D > 1.6 && d.chance(0.7)) for (let i = 0; i < 1 + d.int(3); i++) { const s = d.range(0.5, 0.9), u = d.range(u0 + 0.1, Math.max(u0 + 0.11, u1 - s - 0.1)), v = d.range(1.2, 1.5), k = d.int(POSTERS); if (!service && !coffee && !diner && !small && !portal && !passive && !(trade==="clothes"&&window)) b.quad(P(u, D - 0.02 - i * 0.003, v), P(u + s, D - 0.02 - i * 0.003, v), P(u + s, D - 0.02 - i * 0.003, v + s), P(u, D - 0.02 - i * 0.003, v + s), pictured(k), k, [0, 0, 1, 1]); }
  });
  if(window?.tenant==="vacant"){
    emptyUnit(b,{...f,o:[f.x,y,f.z]},plan,h);
    return;
  }
  // Its lamps are small and many; for rays the ceiling shines as they do together.
  const [hue, power] = trade === "food" ? [0xffc58c, 0.33] : trade === "goods" ? [0xf3f6ff, 0.36] : trade === "clothes" ? [0xffe6c8, 0.39] : [0xf6f4ec, 0.35];
  // A fraction of the track heads' power reaches the ceiling via
  // the stock and walls. The rest is sent from the actual apertures.
  if(!localLight)ceilingRows(b,P,u0,u1,near,D,h,hue,power*lighting*(litWindow?.27:recess?.80:1));
  if (recess) ceilingRows(b,P,recess.left,recess.right,D,recess.depth,h,0xffeddb,power*.55*lighting);
  if(window?.tenant==="basement"){
    floorGuide(b,{...f,o:[f.x,y,f.z]},plan,h,window);
    return;
  }
  if (show) {
    exhibitionHall(b,{ ...f, o:[f.x,y,f.z] },plan,h,show,window?.passage);
    return;
  }
  if (window?.takeaway) {
    takeaway(b,{ ...f, o:[f.x,y,f.z] },plan,h,window.passage);
    return;
  }
  // Shelves have their back board behind their origin: against a wall it would come out in the shop on the other side.
  const board = /^in\.(wall|liquor|books|covers)/;
  let occupied = false;
  const gross = Math.max(window?.leaseWidth ?? W, W);
  const put = (piece: string, u: number, w: number, r = 0, o: Parameters<Builder["put"]>[5] & { v?: number } = {}) => { if (occupied) return; const [x, z] = at(u, w), off = board.test(piece) ? 0.025 : 0; b.put(piece, x + Math.sin(turn + r) * off, y + (o.v ?? 0), z + Math.cos(turn + r) * off, turn + r, off && D - near < 0.6 ? { sz: 0.86, ...o } : o); };
  const OUT = 0, IN = Math.PI, RIGHT = Math.PI / 2, LEFT = -Math.PI / 2;
  // Put the same dishes on the back wall as in the window. Each slip
  // has a different UV, including in old installations with a common kit.
  const strips=(x:number)=>{
    if(window?.surveyed||occupied)return;
    foodSlips(b,window?.name??"",h,2*Math.min(x-u0,u1-x),(u,v)=>P(x+u,D-.034,v));
  };
  // Merchants order stock for the whole unit. A return pier can hide
  // part of that stock, but must never change the following tenants.
  type Place = (piece:string, t:number) => void;
  const fill = (piece:string|string[], a:number, c:number, step:number, set:Place, allowance=0) => {
    const n=Math.floor((c-a)/step+.02), total=allowance ? Math.floor((c-a+allowance)/step+.02) : n;
    const previous=occupied;
    for (let i=0;i<total;i++) {
      occupied=previous || i>=n;
      set(typeof piece==="string" ? piece : d.pick(piece), a+(i+.5)*(c-a)/Math.max(1,n));
    }
    occupied=previous;
  };
  const across=(piece:string|string[],a:number,c:number,step:number,set:Place)=>fill(piece,a,c,step,set,gross-W);
  const lamps = (piece: string, stepU: number, stepW: number, tint?: number) => { const n = Math.max(1, Math.round(W / stepU)), m = Math.max(1, Math.round((D - near) / stepW)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) put(piece, u0 + (i + 0.5) * W / n, near + (litWindow && !j ? .115 : (j + 0.5) * (D - near) / m), 0, { v: h, tint }); };
  const deep = D - near;
  if (trade === "goods") {
    lamps("in.panel", 1.7, 1.5); if (deep > 2.5) put("in.cassette", (u0 + u1) / 2 + 0.35, near + deep * 0.4, 0, { v: h });
    if (window && stock==="flowers"){
      florist(b,{...f,o:[f.x,y,f.z]},plan,h,window);
      return;
    }
    if (window && (stock==="bakery"||stock==="treats")){
      giftShop(b,{...f,o:[f.x,y,f.z]},plan,h,window,stock==="bakery");
      return;
    }
    if (window && (stock==="jewels"||stock==="optics")){
      accessoryShop(b,{...f,o:[f.x,y,f.z]},plan,h,window,stock);
      return;
    }
    if (window && stock==="watches") {
      watchShop(b,{...f,o:[f.x,y,f.z]},plan,h,window);
      return;
    }
    if (window && stock==="capsules") {
      capsuleShop(b,{...f,o:[f.x,y,f.z]},plan,h,window);
      return;
    }
    if (window && stock==="phones") {
      mobiles(b,{...f,o:[f.x,y,f.z]},plan,h,window);
      return;
    }
    if (window && stock==="devices") {
      showroom(b, { ...f, o:[f.x,y,f.z] }, plan, h, window, d);
      return;
    }
    if (window && stock==="care") {
      pharmacy(b, { ...f, o:[f.x,y,f.z] }, plan, h, window);
      return;
    }
    if (deep < 1.3) { across(["in.wall", "in.wall2"], u0 + 0.05, u1 - 0.05, 1.21, (p, t) => put(p, t, D)); return; }
    across(d.chance(0.5) ? "in.fridge" : ["in.wall", "in.wall2"], u0 + 0.5, u1 - 0.5, 1.21, (p, t) => put(p, t, D, OUT, p === "in.fridge" ? { sx: 1.3 } : {}));
    fill(["in.wall", "in.wall2"], near + 0.6, D - 0.75, 1.21, (p, t) => { put(p, u0, t, RIGHT); if (W > 2.6 && t > 2.6) put(p === "in.wall" ? "in.wall2" : "in.wall", u1, t, LEFT); });
    if (W > 2.6 && (!window?.passage || window.passage[1] < u1 - 1.2)) put("in.counter", u1 - 0.8, near + 1.3, LEFT);
    const rows = Math.floor((W - 1.9) / 1.75); for (let i = 0; i < Math.floor((gross-1.9)/1.75); i++) fill(["in.gondola", "in.gondola2"], near + 0.9, D - 1.5, 1.21, (p, t) => { if(i>=rows)return; const u = u0 + 1.55 + (i + 0.5) * (W - 2.6) / rows; if (t < 3 && u > u1 - 1.9) return; put(p, u, t, RIGHT); });
  } else if (trade === "food") {
    if(diner && tables && window){
      diningRoom(b,{...f,o:[f.x,y,f.z]},plan,window,h,diner,tables);
      if(deep>1.1)lamps(diner==="burgers"?"in.panel":"in.spots",2.35,2.21);
      return;
    }
    if(meal && window) {
      restaurant(b,{...f,o:[f.x,y,f.z]},plan,h,window,meal);
      lamps("in.spots",2.4,2.1);
      return;
    }
    const flip = d.chance(0.5), a = flip ? u1 : u0, s = flip ? -1 : 1, shade = d.pick([0x2a2a2c, 0xa33327, 0x3c5a48, 0xd8c39a]), low = Math.min(0, h - 2.75);
    if(small && tables && window){
      // This stock used to be furnished by the common counter below.
      // Preserve its only additional draw when the space is shallow.
      if(deep<1.05)d.chance(.6);
      const plane={...f,o:[f.x,y,f.z] as V3};
      if(small==="pub"||small==="standing")tavern(b,plane,plan,window,h,tables,small==="standing");
      else diningRoom(b,plane,plan,window,h,small,tables);
      if(deep>1.1)lamps("in.spots",2.61,2.73);
      return;
    }
    if (coffee && tables && window) {
      // Reserve the draw for stock in a shallow window. The following
      // shop uses the same random sequence.
      if(deep<1.05)d.chance(.6);
      cafe(b,{...f,o:[f.x,y,f.z]},plan,h,coffee,tables,window);
      if (deep>1.1) lamps("in.spots",2.66,2.95);
      return;
    }
    if (deep < 1.05) { const n = Math.max(1, Math.floor((W - 0.1) / 1.21)), rack = d.chance(0.6); for (let i = 0; i < n; i++) { const t = u0 + (i + 0.5) * W / n; if (rack ? i % 3 !== 2 : i % 3 === 1) put("in.liquor", t, D, OUT); else strips(t); } lamps("in.pendant", 1.4, 9, shade); return; }
    if (deep < 1.6) { fill("in.bar", u0 + 0.1, u1 - 0.1, 1.5, (p, t) => put(p, t, D - 0.5, OUT)); lamps("in.pendant", 1.2, 9, shade); return; }
    fill("in.liquor", near + 0.7, D - 0.1, 1.21, (p, t) => put(p, a, t, s > 0 ? RIGHT : LEFT));
    fill("in.bar", near + 0.6, D - 0.5, 1.5, (p, t) => { put(p, a + s * 1.25, t, s > 0 ? RIGHT : LEFT); put("in.pendant", a + s * 1.35, t, 0, { v: h + low * 0, tint: shade }); for (const k of [-0.4, 0.4]) put("in.stool", a + s * 1.95, t + k, 0); });
    strips((u0+u1)/2); if (W > 3.4) { const o = flip ? u0 : u1, n = Math.floor((W - 2.9) / 1.1); for (let i = 0; i < Math.max(1, n); i++) fill("in.table", near + 0.3, D - 0.2, 1.85, (p, t) => { put(p, o - s * (0.65 + i * 1.15), t, 0); put("in.pendant", o - s * (0.65 + i * 1.15), t, 0, { v: h, tint: shade }); }); if(!window?.surveyed)foodSlips(b,window?.name??"",h,Math.min(1.2,deep-.14),
      (u,v)=>P(o-s*.03,near+Math.min(1.4,deep*.5)-s*u,v),true); }
    lamps("in.spots", 2.6, 2.6);
    if(localLight)requestDining(b,b.placed.slice(firstFixture),firstPanel,P,u0,u1,near,D,h,lighting);
  } else if (trade === "clothes") {
    lamps("in.spots", 1.5, 1.5); const racks = ["in.rack", "in.rack2", "in.rack3"], cloth = [0x2e3a4d, 0xb9a88a, 0x7a2f2a, 0xe6e1d6, 0x46504a, 0x1e1e20];
    if(kicks){ shoeShop(b,{...f,o:[f.x,y,f.z]},plan,h,window);return; }
    if(window){
      const front={...f,o:[f.x,y,f.z] as V3};
      if(collection(window.name)==="shoes")shoeShop(b,front,plan,h,window);
      else {
        const vertex=b.pos.length/3,index=b.idx.length;
        fashionShop(b,front,plan,h,window);
        if(litWindow)requestDining(b,b.placed.slice(firstFixture),firstPanel,P,u0,u1,near,D,h,lighting,
          {vertex,index,limit:b.idx.length});
      }
      // Keep the earlier stream of draws for the neighbouring tenant.
      occupied=true;
    }
    across("in.mannequin", u0 + 0.4, u1 - 0.4, 0.95, (p, t) => { if (deep > 0.8 && d.chance(0.72)) put(p, t, near + 0.45, d.range(-0.5, 0.5), { tint: d.pick(cloth) }); });
    if (deep < 1.6) { const sz = Math.min(1, (deep - 0.06) / 0.52); across(racks, u0 + 0.1, u1 - 0.1, 1.3, (p, t) => put(p, t, D - 0.03 - 0.26 * sz, 0, { sz })); return; }
    fill(racks, near + 0.9, D - 0.2, 1.35, (p, t) => { put(p, u0 + 0.35, t, RIGHT); if (gross > 2.4) { const rack=d.pick(racks); if (W>2.4) put(rack,u1-.35,t,LEFT); } }); across(racks, u0 + 0.9, u1 - 0.9, 1.35, (p, t) => put(p, t, D - 0.3));
    if (W > 3.4) fill("in.folded", near + 1.1, D - 1.1, 1.7, (p, t) => put(p, (u0 + u1) / 2, t, RIGHT));
  } else if (trade === "books") {
    lamps("in.panel", 1.7, 1.6);
    const passage = window?.passage;
    if (!window?.externalDisplay) fill("in.covers", u0 + 0.1, u1 - 0.1, 1.21, (p, t) => {
      if (deep > 1.8 && (!passage || t+0.67<passage[0] || t-0.67>passage[1])) put(p, t, near + 0.55, OUT);
    });
    across("in.books", u0 + 0.3, u1 - 0.3, 1.21, (p, t) => put(p, t, D)); fill("in.books", near + 0.9, D - 0.3, 1.21, (p, t) => { put(p, u0, t, RIGHT); if (W > 2.4) put(p, u1, t, LEFT); });
    const n = Math.floor((W - 1.4) / 1.5);
    for (let i = 0; i < n; i++) fill("in.books", near + 1.4, D - 1.2, 1.21, (p, t) => {
      const u = u0 + 0.7 + (i + 0.5) * (W - 1.4) / n;
      if (passage && t<3.65 && u>passage[0]-0.33 && u<passage[1]+0.33) return;
      put(p, u, t, RIGHT); put(p, u, t, LEFT);
    });
    if(b.walkLighting && window && !passive && !recess && deep>=.64 && deep<2.3)
      panelsOnBooks(b.placed.slice(firstFixture));
  } else {
    lamps("in.panel", 2.0, 1.8); const office = trade === "office"; if (deep > 2.4) put("in.cassette", (u0 + u1) / 2, near + deep * 0.55, 0, { v: h });
    if (service) {
      // Use the same adjacent leases' sequence for seating, accent and
      // shelf positions as the ordinary waiting room. A tenant can change
      // its interior without reseeding the rest of the street.
      const upholstered = deep >= 1.7 ? d.pick([0x7a8c94, 0x8a5a48, 0x4c5a50, 0xcabda2]) : 0x7a8c94;
      const warm = deep >= 1.7 && d.chance(.5), colours: number[] = [];
      if (deep > 3) across("in.books", u0+.3, u1-.3, 1.21, (_, t) => {
        colours.push(d.chance(.6) ? Math.floor((t-u0)*3) : 0);
      });
      studio(b,{...f,o:[f.x,y,f.z]},plan,h,service,window?.passage,upholstered,warm,colours,window?.panes);
      return;
    }
    if (office) across("in.notices", u0 + 0.1, u1 - 0.1, 1.45, (p, t) => { if (d.chance(0.28)) put(p, t, near + 0.02); });
    if (deep < 1.0) { fill("in.notices", u0 + 0.1, u1 - 0.1, 1.45, (p, t) => put(p, t, D - 0.02)); return; }
    if (deep < 1.7) { put("in.sofa", (u0 + u1) / 2, D - 0.45, OUT, { tint: 0x7a8c94 }); return; }
    put("in.sofa", u0 + 0.5, near + 1.3, RIGHT, { tint: d.pick([0x7a8c94, 0x8a5a48, 0x4c5a50, 0xcabda2]) }); put("prop.pot", u1 - 0.4, near + 0.4, 0, { tint: 0xe0ddd4 }); if (d.chance(0.5)) put("in.covers", u0 + 0.05, near + 2.7, RIGHT);
    if (deep > 2.6) fill("in.counter", u0 + 0.9, u1 - 0.2, 1.62, (p, t) => put(p, t, near + 2.1)); if (deep > 4) fill("in.desk", u0 + 0.3, u1 - 0.3, 1.6, (p, t) => put(p, t, near + 3.4, IN)); if (deep > 3) across("in.books", u0 + 0.3, u1 - 0.3, 1.21, (p, t) => { if (d.chance(0.6)) put(p, t, D); });
  }
}
