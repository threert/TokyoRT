// One sheet for equipment labels, category headers and original point-of-sale
// graphics. No photographs or brand artwork are stored in this sheet.
import { pathOf } from "./city/text.ts";
import { cards, type Card } from "./retail-cards.ts";

const white = "#fffefa", ink = "#202730", red = "#c82d29", blue = "#145598", yellow = "#ffdc36";
const rect = (x: number,y: number,w: number,h: number,c: string,r=0) =>
  '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'" rx="'+r+'"/>';
const oval = (x: number,y: number,r: number,c: string,v=r) =>
  '<ellipse cx="'+x+'" cy="'+y+'" rx="'+r+'" ry="'+v+'" fill="'+c+'"/>';
const line = (d: string,c: string,w=0) =>
  '<path d="'+d+'" '+(w ? 'fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round"':'fill="'+c+'"')+'/>';
const txt = (s: string,x: number,y: number,w: number,h: number,c: string,f=1) =>
  '<path d="'+pathOf(s,x,y,w,h,f)+'" fill="'+c+'"/>';
const door = (tint: string,right: boolean) => {
  const cx = right ? 83 : 173;
  return rect(0,0,256,112,white)+rect(9,9,238,94,tint,8)+
    line(right ? "M140 45H185V25L231 56L185 87V67H140Z" : "M116 45H71V25L25 56L71 87V67H116Z",white)+
    txt("自動",cx,43,95,45,white)+txt("AUTO",cx,81,90,21,white,3);
};
const hazard = (msg: string, hand: boolean) =>
  rect(0,0,128,112,white)+rect(7,7,114,98,yellow,6)+line("M64 9L99 69H29Z",ink)+line("M64 18L91 64H37Z",yellow)+
  (hand ? line("M48 54L52 50L58 54V39H63V50H66V35H71V51H75V40H79V55L74 61H58Z",ink)
    : rect(60,32,8,18,ink,2)+oval(64,56,4,ink))+txt(msg,64,86,98,24,ink);
const bar = (word: string,small: string,key: string,hue: string) =>
  rect(0,0,512,96,hue)+rect(13,10,72,76,white,6)+txt(key,49,49,50,51,hue)+
  txt(word,212,48,226,52,white)+txt(small,415,55,148,20,white,3);
const price = (demo: boolean) =>
  rect(0,0,256,112,white)+rect(0,0,256,35,demo?blue:red)+
  txt(demo?"お試しください":"店頭販売価格",128,20,207,21,white)+
  (demo ? txt("展示品",128,70,148,42,ink) :
    txt("税込",37,78,43,20,ink)+txt("89,800",138,70,150,44,red)+txt("円",231,78,22,21,red));
function audio() {
  const mint="#68e7cd",dark="#131e2f";
  let o = rect(0,0,256,512,dark)+txt("音を、まとう。",128,75,214,38,white,5)+txt("AIR   /   02",128,31,118,14,mint);
  for (let i=0;i<18;i++) o+=oval(128,249,119-i*4,i%2 ? dark : "#27435c");
  o += line("M36 264C10 75 246 75 220 264",mint,18)+line("M36 264C10 75 246 75 220 264",white,5);
  for (const x of [49,207]) {
    o+=oval(x,274,39,dark,62)+oval(x,268,34,"#a3c5cc",56)+oval(x,267,28,"#364055",53)+
      oval(x,263,20,mint,45)+oval(x,258,17,"#9efdef",41);
  }
  return o+txt("LISTEN",128,382,174,45,white)+txt("ワイヤレスヘッドホン",128,424,185,18,mint)+
    rect(24,456,208,31,mint)+txt("店頭で試聴できます",128,472,174,15,dark);
}
function camera() {
  let o = rect(0,0,256,512,"#efe9dd")+rect(0,0,256,56,"#d43d25")+
    txt("新製品　体験会",128,32,192,25,white)+txt("街を撮ろう",128,102,213,42,ink,2)+txt("PHOTO   WALK",128,147,165,16,red)+
    rect(15,207,226,155,ink,14)+rect(15,200,226,36,"#59626a",8)+rect(40,187,37,14,"#303a3f")+
    rect(105,175,83,33,ink,6)+rect(29,247,19,94,"#384549",5)+rect(194,214,29,13,white);
  ["#11141a","#8a9196","#17191f","#45474b","#091524","#274f61","#47887e","#162536"].forEach((c,i)=>o+=oval(143,288,[87,79,76,66,64,53,40,25][i],c));
  return o+oval(119,266,13,"#d5eee7")+oval(172,308,7,"#69a492")+txt("ミラーレス一眼",128,413,182,24,ink)+
    rect(24,443,208,43,red)+txt("カメラ売場へ",128,465,165,23,white);
}
function care(shampoo: boolean) {
  const hue=shampoo?"#075047":"#992650", bg=shampoo?"#c0ded2":"#f8d4dd", light=shampoo?"#e9f3ec":"#fff4f0";
  let o=rect(0,0,256,512,bg)+oval(129,238,120,light,157);
  for (let i=0;i<9;i++) {
    const x=18+(i*79)%218,y=131+(i*31)%200;
    o+=oval(x,y,8+i%4*3,white)+oval(x+2,y+2,5+i%4*3,bg);
  }
  o+=txt(shampoo?"髪と、わたし。":"うるおう季節",128,66,204,36,hue,5)+txt(shampoo?"BOTANICAL":"SKIN  CARE",128,106,158,16,hue,3);
  for(const [x,y,k] of [[74,187,0],[154,227,1]]) {
    const c=k ? hue : white, type=k ? white : hue;
    o+=oval(x+12,361,48,"#28203126",9)+rect(x-21,y-37,42,50,hue,3)+
      rect(x-35,y,70,355-y,c,14)+rect(x-28,y+7,6,333-y,"#ffffff59",3)+
      oval(x+3,y+40,17,bg)+line("M"+(x-6)+" "+(y+44)+"q5 -21 18 -7q-5 17 -18 7",hue)+
      txt(shampoo?"LEAF":"SOFT",x,y+74,57,14,type)+txt("TOKYO",x,y+94,42,7,type,3);
  }
  return o+txt(shampoo?"ヘアケア特集":"化粧水と乳液",128,414,205,30,hue,2)+
    rect(29,450,198,34,hue,17)+txt(shampoo?"シャンプー・トリートメント":"スキンケア売場へ",128,467,177,15,white);
}

export function retailArt() {
  const art: Record<Card,string> = {
    redL:door(red,false),redR:door(red,true),blueL:door(blue,false),blueR:door(blue,true),
    hands:hazard("ひきこみ注意",true), step:hazard("足もと注意",false),
    noSmoke:rect(0,0,128,112,white)+oval(64,44,36,red)+oval(64,44,29,white)+
      rect(41,45,39,7,ink)+rect(82,45,5,7,ink)+line("M40 20L88 68",red,7)+txt("店内禁煙",64,92,99,17,ink),
    push:rect(0,0,128,112,white)+rect(9,9,110,94,blue)+txt("押",64,45,67,55,white)+txt("PUSH",64,86,83,20,white),
    price:price(false), sample:price(true),
    cosmetics:bar("化粧品","COSMETICS","01","#aa3c68"),
    care:bar("ヘアケア","HAIR CARE","02","#116572"),
    essentials:bar("日用品","DAILY GOODS","03","#325e98"),
    guides:bar("売場案内","FLOOR GUIDE","i","#305556"),
    handsets:bar("スマートフォン","MOBILE","1F","#13529e"),
    displays:bar("テレビ","TV & VIDEO","1F","#a92b21"),
    audio:audio(),camera:camera(),pure:care(false),hair:care(true),
  };
  return (Object.keys(cards) as Card[]).map(key=>{
    const [x,y,w,h] = cards[key];
    return '<svg x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" overflow="hidden">'+art[key]+'</svg>';
  }).join("");
}
