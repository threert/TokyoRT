import type { Trade } from "./interior.ts";

export type Tenant=Trade|"coffee"|"ramen"|"broil"|"pasta"|"hair"|"nails"|"photo"|"phones"|"devices"|"care"|"watches"|"shoes"|"burgers"|"sushi"|"bakery"|"flowers"|"optics"|"jewels"|"vacant"|"basement"|"treats"|"diner";
export type Observation={x:number;z:number;kind:Tenant;floor?:string;name?:string};
export type Occupant=[index:number,text:string,xDecimetres:number,zDecimetres:number,kind:Tenant,caption?:string];
export type Register={version:1;attribution:string;tiles:Record<string,Occupant[]>};

const shops:Record<string,Tenant>={
  supermarket:"goods",convenience:"goods",general:"goods",variety_store:"goods",department_store:"goods",
  greengrocer:"goods",deli:"goods",alcohol:"goods",wine:"goods",beverages:"goods",health_food:"goods",
  butcher:"goods",seafood:"goods",confectionery:"treats",pastry:"bakery",bakery:"bakery",chocolate:"treats",ice_cream:"treats",
  electronics:"devices",computer:"devices",camera:"devices",mobile_phone:"phones",telecommunication:"phones",
  chemist:"care",cosmetics:"care",drugstore:"care",perfumery:"care",optician:"optics",florist:"flowers",
  books:"books",stationery:"books",newsagent:"books",copyshop:"office",beauty:"salon",hairdresser:"hair",
  photographer:"photo",photo:"photo",clothes:"clothes",fashion:"clothes",tailor:"clothes",sports:"clothes",
  shoes:"shoes",bag:"clothes",boutique:"clothes",jewelry:"jewels",watches:"watches",estate_agent:"office",
  travel_agency:"office",ticket:"office",insurance:"office",laundry:"office",dry_cleaning:"office"
};
export function tagTenant(t:Record<string,string>):Tenant|undefined {
  if(t.disused==="yes"||t.construction==="yes")return;
  if(t.shop==="vacant")return "vacant";
  if(t.shop==="beauty"&&/(?:^|;)(?:nail|nails|nail_salon)(?:$|;)/.test(t.beauty))return "nails";
  if(Object.hasOwn(shops,t.shop))return shops[t.shop];
  if(t.amenity==="pharmacy")return "care";
  if(t.amenity==="cafe")return "coffee";
  if(/^(?:restaurant|fast_food|food_court|pub|bar|izakaya|biergarten|ice_cream)$/.test(t.amenity)){
    for(const word of t.cuisine?.split(";")??[])switch(word.trim()){
      case "ramen":return "ramen";
      case "yakitori":return "broil";
      case "pasta":return "pasta";
      case "sushi":return "sushi";
      case "burger":return "burgers";
      case "coffee_shop":return "coffee";
    }
    return /^(?:pub|bar|izakaya|biergarten)$/.test(t.amenity)?"food":"diner";
  }
  if(t.office&&t.office!=="no"||t.tourism==="hotel"||/^(?:bank|clinic|dentist|doctors|hospital|post_office|bureau_de_change|language_school|travel_agency)$/.test(t.amenity))
    return "office";
  if(t.amenity==="library")return "books";
}

/** Join by the compiler's exact label before considering distance.
 * A sign can move sideways when a wall is crowded. A 14 m point search
 * plus a small lateral shift permits 16 m. Refuse conflicting candidates
 * and any explicit floor other than ground. A basement-only sign may
 * indicate a downstairs entrance, never a shop on the street floor. */
function inRange(sign:{x:number;z:number},p:Observation){
  return (sign.x-p.x)**2+(sign.z-p.z)**2<=16**2;
}
function groundLevel(p:Observation){
  return p.floor===undefined||p.floor.split(";").some(f=>/^\s*0(?:\.0+|-[1-9]\d*)?\s*$/.test(f));
}
export function matchTenant(sign:{x:number;z:number},list?:Observation[]):Tenant|undefined {
  let match:Tenant|undefined,basement=false;
  for(const p of list??[]){
    if(!inRange(sign,p))continue;
    if(p.floor?.trim()==="-1"){basement=true;continue;}
    if(!groundLevel(p))continue;
    if(match&&match!==p.kind)return;
    match=p.kind;
  }
  return match??(basement?"basement":undefined);
}

/** The binary survey label is still the key. Restore a longer caption
 * for typesetting only when the same extract gives a unique expansion.
 * In particular never infer a missing suffix from a chain name. */
export function fullCaption(sign:{x:number;z:number;text:string},kind:Tenant,list?:Observation[]){
  if(!sign.text.endsWith("…") || sign.text.length!==16 || kind==="basement")return;
  const names=new Set<string>();
  for(const p of list??[]){
    if(!inRange(sign,p)||!groundLevel(p)||p.kind!==kind)continue;
    if(!p.name || p.name.length<=16 || p.name.length>48 || /[\r\n\t]/.test(p.name))return;
    if(p.name.slice(0,15)+"…"!==sign.text)return;
    names.add(p.name);
  }
  return names.size===1?[...names][0]:undefined;
}

export function tenantTrade(kind:Tenant):Trade{
  switch(kind){
    case "office":case "vacant":case "basement":return "office";
    case "shoes":case "clothes":return "clothes";
    case "hair":case "nails":case "salon":case "photo":return "salon";
    case "books":return "books";
    case "coffee":case "food":case "ramen":case "broil":case "pasta":
    case "sushi":case "burgers":case "diner":return "food";
    default:return "goods";
  }
}

export function applyRegister(signs:{text:string;x:number;z:number;tenant?:Tenant;caption?:string}[],entries?:Occupant[]){
  for(const [i,text,x,z,kind,caption] of entries??[]){
    const s=signs[i];
    if(s&&s.text===text&&Math.round(s.x*10)===x&&Math.round(s.z*10)===z){
      s.tenant=kind;
      if(caption && text.endsWith("…") && caption.slice(0,15)+"…"===text)s.caption=caption;
    }
  }
}
