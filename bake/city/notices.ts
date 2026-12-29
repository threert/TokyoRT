// Printed material at arm's length. A tenant can have a menu, opening
// times, a listing display or price cards. Keep it off the door itself.
import { windowTickets } from "../menu.ts";
import { cafeKind } from "./cafe-plan.ts";
import { INDOOR, SHEETS } from "../layers.ts";
import { cellOf, pictured } from "../kit/interior.ts";
import { look, type Builder, type V3 } from "./build.ts";
import { Dice } from "./data.ts";
import type { Trade } from "./interior.ts";
import type { Facet } from "./mass.ts";
import { write } from "./text.ts";
import { goodsOf } from "./merchandise.ts";
import { hasPrint, paper as printCard } from "./paper.ts";

type Notice = "prices" | "menus" | "listings" | "hours";
const grocery = /ストア|スーパー|コンビニ|マート|MARKET/i;
const bar = /居酒屋|焼鳥|串揚げ|酒場|立ち飲み|もつ鍋/;
const clinic = /クリニック|歯科|眼科|医院|診療/;

/** A long frontage can carry several advertisements in one campaign.
 *  The words must still apply to the shop at this window. */
export function slogans(trade: Trade, name: string,tenant?:import("./tenants.ts").Tenant): readonly string[] {
  switch (trade) {
    case "goods": return /薬局|ドラッグ|DRUG/i.test(name) ? ["くすり","日用品","特売"] : ["お買得","本日特売","新発売"];
    case "food":
      if (bar.test(name)) return [/焼鳥/.test(name) ? "焼鳥" : "一品料理", "生ビール", "営業中"];
      if (cafeKind(name,tenant)) return ["コーヒー","ひと休み","喫茶"];
      if (/うどん|そば/.test(name)) return [/うどん/.test(name) ? "うどん" : "そば","ランチ","営業中"];
      if (/BAR/i.test(name)) return ["OPEN","お酒"];
      return ["おすすめ","営業中","名物"];
    case "clothes": return /古着|VINTAGE/i.test(name) ? ["古着","新入荷","SALE"] : ["SALE","新作入荷","おすすめ"];
    case "office": return clinic.test(name) ? ["診療案内","初診受付"] : /不動産/.test(name) ? ["賃貸","物件情報","売買"] : ["ご案内","受付"];
    case "books": return /古書|古本/.test(name) ? ["古書","入荷"] : ["新入荷","おすすめ"];
    case "salon": return /美容|理容/.test(name) ? ["カット","ご予約"] : ["ご予約","受付"];
  }
}

/** Display text with prices or hours only for invented tenants. */
export function noticeFor(trade: Trade, name: string, surveyed: boolean): Notice | undefined {
  if (surveyed) return;
  if (trade === "goods" && grocery.test(name)) return "prices";
  if (trade === "food" && bar.test(name)) return "menus";
  if (trade === "office" && /不動産/.test(name)) return "listings";
  if (trade === "office") return;
  return "hours";
}

type Window = { start: number; span: number; panes: number; top: number; trade: Trade;
  tenant?:import("./tenants.ts").Tenant; name: string; surveyed: boolean; byLeft: boolean; entrance: boolean };
export function windowNotice(b: Builder, f: Facet, y: number, shop: Window) {
  const { start, span, panes, trade, name } = shop;
  // A single campaign on the far side of fixed glazing. Leave an
  // unobstructed sightline from both the door and the adjacent pane.
  if (trade === "goods" && goodsOf(name,shop.tenant) === "care" && hasPrint(b) && span>=0.76 && shop.top>=2.1) {
    const r = new Dice(f.x,f.z,start,373);
    const end = shop.byLeft ? start+span*panes : start;
    const width = Math.min(0.413,span*0.35);
    const x = end+(shop.byLeft ? -1:1)*(0.131+width*0.5);
    const z = -0.26, v = Math.min(1.54,shop.top-0.61);
    const at = (u: number,h: number): V3 => [f.x+u*f.tx+z*f.nx, y+h, f.z+u*f.tz+z*f.nz];
    b.inside(()=>printCard(b,at,r.chance(0.5)?"pure":"hair",x,v,width,width*2));
    return;
  }
  const style = noticeFor(trade, name, shop.surveyed);
  if (!style || span < 0.84 || style === "hours" && !shop.entrance) return;
  const d = new Dice(f.x, f.z, start, y, 641);
  if (style === "hours" ? !d.chance(0.38) : style === "menus" && !d.chance(0.72)) return;
  const center = start + span * (shop.byLeft ? 0.5 : panes-0.5);
  // Adjacent to the door, at eye height. The glass is at -0.245 m.
  // The upper limit leaves the hardware at the head of the pane free.
  const width = Math.min(span-0.2, style === "hours" ? 0.44 : style === "prices" ? d.range(0.54,0.76) : 0.64);
  const height = style === "hours" ? 0.25 : style === "prices" ? width*0.5 : width*0.89;
  const x = center + (shop.byLeft ? -1 : 1) * Math.max(0,(span-width)/2-d.range(0.15,0.27));
  const top = Math.min(shop.top-0.24,d.range(1.56,1.85));
  const z = -0.255, bottom = top-height;
  const at = (u: number, v: number, w: number): V3 => [f.x+u*f.tx+w*f.nx, y+v, f.z+u*f.tz+w*f.nz];
  const paper = look(0xf3eee0, INDOOR, 0.87), dark = look(0x252a2c, INDOOR, 0.76);
  const plate = (l: number, r: number, lo: number, hi: number, depth: number, m: typeof paper, uv?: [number,number,number,number]) =>
    b.quad(at(l,lo,depth),at(r,lo,depth),at(r,hi,depth),at(l,hi,depth),m,m.cavity,uv);
  const l = x-width/2, r = x+width/2;
  if (style === "hours") {
    const evening = /BAR/i.test(name);
    const time = evening ? "18:00-24:00" : trade === "food" ? (cafeKind(name) ? "8:00-20:00" : "11:00-22:00") :
      d.pick(["10:00-20:00","11:00-19:00","10:30-19:30"]);
    const ink = look(d.pick([0x223d41,0x233450,0x622b26,0x282726]), INDOOR, 0.73);
    plate(l,r,bottom,top,z,paper);
    plate(l,r,top-0.105,top,z+0.001,ink);
    const plane = { o: at(0,0,z+0.003), tx:f.tx,tz:f.tz,nx:f.nx,nz:f.nz };
    write(b,plane,"OPEN",x,top-0.053,width-0.08,0.068,{ font:3, look:paper, raise:0 });
    write(b,plane,time,x,bottom+0.072,width-0.045,0.078,{ font:3, look:dark, raise:0 });
  } else if (style === "prices") {
    const i = d.int(4), j = d.int(4);
    plate(l,r,bottom,top,z,pictured(SHEETS.prices,0,0.68),[i/4+0.002,j/8+0.002,(i+1)/4-0.002,(j+1)/8-0.002]);
  } else {
    plate(l-0.016,r+0.016,bottom-0.016,top+0.016,z-0.003,dark);
    if(style==="menus"){
      const stock=pictured(SHEETS.menus,0,.76);
      const slips=windowTickets(name,d.int(3));
      // Include all four independent slips on the same backing board.
      for(const [i,uv] of slips.entries())plate(l+width*i/4,l+width*(i+1)/4,bottom,top,z,stock,uv);
    }
    else plate(l,r,bottom,top,z,pictured(SHEETS.notices,0,0.81),cellOf("notices",d,3,2));
  }
  // Short strips of paper tape hold the two upper corners.
  for (const u of [l+0.042,r-0.042]) plate(u-0.031,u+0.031,top-0.013,top+0.014,z+0.005,paper);
}
