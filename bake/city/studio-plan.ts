import type { SalesArea } from "./merchandise.ts";
export type Service = "nails" | "hair" | "photo";
export type WindowPanes = {start:number;pitch:number;count:number}[];

/** Give a short name a clear sightline through one light of the window.
 * A shopper can still move across a mullion. The centre of the word
 * should not be behind one when the shop is viewed straight on. */
export function namePosition(a:number,c:number,width:number,preferred:number,windows?:WindowPanes) {
  let best=preferred,score=Infinity;
  if(!windows)return preferred;
  for(const {start,pitch,count} of windows)for(let i=0;i<count;i++){
    const l=Math.max(a,start+pitch*i+.12),r=Math.min(c,start+pitch*(i+1)-.12);
    if(r-l<width)continue;
    const x=Math.max(l+width/2,Math.min(r-width/2,(l+r)/2));
    const value=Math.abs(x-preferred)-Math.min(.125,r-l-width);
    if(value<score){best=x;score=value;}
  }
  return best;
}

export function casePanels(area:SalesArea,windows?:WindowPanes) {
  const a=area.left+.087,c=area.right-.087;
  const middle=(area.left+area.right)*.5;
  const bays:{x:number;width:number}[]=[];
  const insert=(l:number,r:number,n:number)=>{
    const w=(r-l)/n;
    for(let i=0;i<n;i++)bays.push({x:l+(i+.5)*w,width:w-.042});
  };
  const target=namePosition(a,c,Math.min(.91,c-a),middle,windows);
  let title=-1;
  if(windows?.length)for(const g of windows)for(let j=0;j<g.count;j++){
    const l=Math.max(a,g.start+j*g.pitch),r=Math.min(c,g.start+(j+1)*g.pitch);
    if(r-l<.37)continue;
    const selected=title<0 && target>l && target<r;
    if(selected)title=bays.length;
    insert(l,r,selected || r-l<1.45 || g.count>4 ? 1 : 2);
  }
  if(title<0 || bays.length>7){
    bays.length=0;
    insert(a,c,Math.max(1,Math.min(7,Math.floor((c-a)/.803))));
    title=bays.length>>1;
  }
  return {bays,title};
}

export function serviceOf(name: string,tenant?:import("./tenants.ts").Tenant): Service | undefined {
  if(tenant==="hair"||tenant==="nails"||tenant==="photo")return tenant;
  const s = name.normalize("NFKC");
  if (/ネイル|マニキュア|\bNAILS?\b/i.test(s)) return "nails";
  if (/写真館|写真室|フォトスタジオ|\bPHOTO STUDIO\b/i.test(s)) return "photo";
  if (/美容室|美容院|理容|理髪|床屋|ヘアサロン|\b(?:HAIR|SALON|BARBER)\b/i.test(s)) return "hair";
}

export type Station = { x: number; depth: number; halfWidth: number; halfDepth: number };
type Interval = [number, number];

/** Local contact footprints on the real shop floor. Radii include
 * penumbra. The pedestal of a seat and its cushion cast different shadows. */
export type Footprint = { x:number; depth:number; rx:number; rz:number; strength:number };
export type Lounge = { x:number; side:number; seats:number; first:number; desk?:number };
export function contactPatches(kind:Service,stations:Station[],waiting?:Lounge) {
  const patches:Footprint[]=[];
  const add=(x:number,depth:number,rx:number,rz:number,strength:number)=>patches.push({x,depth,rx,rz,strength});
  for(const s of stations) {
    const {x,depth:d}=s;
    if(kind==="nails") {
      for (const v of [d-.617,d+.62]){
        add(x+.065,v,.39,.39,.42);
        add(x+.065,v,.57,.55,.12);
      }
      add(x,d,.87,.65,.22);
      add(x-.42,d,.34,.46,.45);
    } else if(kind==="hair") {
      add(x,d,.52,.52,.51);
      add(x,d,.66,.82,.17);
      add(x+.46,d,.31,.38,.28);
    } else {
      add(x,d,.46,.46,.51);
      for(const u of [x-.539,x+.539])add(u,d-.43,.36,.36,.42);
    }
  }
  if(waiting){
    const {x,seats,first,desk}=waiting;
    add(x,first-.525,.37,.348,.53);
    for(let i=0;i<seats;i++)add(x,first+.574*i,.49,.54,.51);
    if(desk!==undefined)add(desk,2.01,.755,.507,.58);
  }
  return patches;
}

export function floorShade(patches:Footprint[],x:number,d:number) {
  let shade=1;
  for(const p of patches) {
    const r=((x-p.x)/p.rx)**2+((d-p.depth)/p.rz)**2;
    if (r<1)shade*=1-p.strength*(1-r)**2;
  }
  return shade;
}

/** Looking through the window, positive x goes to the right. The whole
 * door stays clear up to 1.6 m inside, then an aisle at least 90 cm wide
 * goes through the service bays. Even a display-only frontage has an aisle. */
export function studioPlan(room: SalesArea, passage: Interval | undefined, kind: Service, windows?:WindowPanes) {
  const {left, right, depth} = room, mid = (left + right) * .5;
  const l = left + .10, r = right - .10;
  const through = passage && passage[1] > l && passage[0] < r ? passage : undefined;
  const center = through ? Math.max(l + .45, Math.min(r - .45, (through[0] + through[1]) * .5)) : l + .45;
  const lane: Interval = [center - .45, center + .45];
  const skip: Interval = through ? [Math.min(lane[0],through[0]),Math.max(lane[1],through[1])] : lane;
  const bays = (gap: Interval): Interval[] => ([[l, Math.min(gap[0] - .06, r)], [Math.max(gap[1] + .06, l), r]] as Interval[])
    .filter(([a,b]) => b-a > .28).sort(([a,b],[c,d]) => (d-c)-(b-a));
  const front = bays(skip), inside = bays(lane);
  const stations: Station[] = [];
  if (kind === "nails") {
    // Each table, the pull-out drawer and the two occupied chairs.
    let at = .54;
    for(let index=0; index<2 && at+1.88 <= depth-.41; index++) {
      const free = (at < 1.6 ? front : inside).find(([a,b]) => b-a >= 1.22);
      if (!free) { at = 1.68; continue; }
      const [a,b] = free;
      stations.push({x:(a+b)*.5, depth:at+.94, halfWidth:.61, halfDepth:.94});
      at += 2.42;
    }
  } else if (kind === "hair" && depth >= 2.48) {
    // Opposite a mirror: chair base, trolley and foot rest. The ends of
    // the mirrors also determine how many customers a shop can seat.
    const available = depth - 1.85 < 1.6 ? front : inside;
    for (const [a,b] of available) {
      const count = Math.min(3-stations.length, Math.floor((b-a)/1.28));
      for (let i=0; i<count; i++) stations.push({x:a+(i+.5)*(b-a)/count,depth:depth-.95,halfWidth:.62,halfDepth:.88});
    }
  } else if (kind === "photo" && depth >= 2.52) {
    const available = depth - 2 < 1.6 ? front : inside;
    const free = available.find(([a,b]) => b-a >= 1.57);
    if (free) stations.push({x:(free[0]+free[1])*.5,depth:depth-1.05,halfWidth:.78,halfDepth:.94});
  }
  const band = front.find(([a,b])=>b-a>=.62);
  // A narrow price card fits beside the door. At the first desk leave the
  // half metre nearest to the glass free from a standing board.
  const width=band?Math.min(.88,band[1]-band[0]-.04):0;
  const display = band && depth >= .97 ? {
    x:namePosition(band[0],band[1],width,(band[0]+band[1])*.5,windows), width,
    floating: stations.some(s=>s.depth-s.halfDepth < 1.12)
  } : undefined;
  // Waiting customers sit against a side wall. Allow 86 cm between the
  // last seat and the stylist, and a metre between seat and reception.
  let waiting:Lounge|undefined;
  if (kind!=="nails" && stations.length && band) {
    const [a,c]=band, gap=c-a, side=a===l?1:-1;
    const first=1.755;
    const back=Math.min(...stations.map(s=>s.depth-s.halfDepth))-.86;
    const seats=Math.min(4,1+Math.floor((back-first-.287)/.574));
    if(gap>=1.18 && seats>=1)waiting={
      x:side===1?a+.325:c-.325, side, first,seats,
      desk:gap>=2.72&&seats>=2?(side===1?c-.514:a+.514):undefined
    };
  }
  return {mid, stations, lane, display, waiting};
}
