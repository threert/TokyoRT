// Original illustrations and point-of-sale lettering. They are baked
// once and can be sampled on switches, boxes or the lip of a shelf.
import {pathOf} from "./city/text.ts";
import {labels,switches,servings,type PrintLabel} from "./shop-cards.ts";
const paper="#fff6de",white="#fff",black="#191f29",ink="#172d44",lime="#c0e448",
  red="#bd3a29",orange="#ff6337",brown="#7f3c1b",leaf="#418058",blue="#295aac";
const rect=(x:number,y:number,w:number,h:number,c:string,r=0)=>
  '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>';
const path=(d:string,c:string)=>'<path d="'+d+'" fill="'+c+'"/>';
const word=(s:string,x:number,y:number,w:number,h:number,c:string,f=1)=>path(pathOf(s,x,y,w,h,f),c);
const spot=(x:number,y:number,r:number,c:string,q=r)=>
  '<ellipse cx="'+x+'" cy="'+y+'" rx="'+r+'" ry="'+q+'" fill="'+c+'"/>';
const row=(n:number,f:(i:number)=>string)=>Array.from({length:n},(_,i)=>f(i)).join("");
const bars=(t:number,n:number)=>row(n,i=>rect(t+i*4,72,((i*i+6*i+4)%7)/3+.94,42,black));
function bowl(i:number){
  const d=i%5;
  return spot(64,42,47,ink,28)+spot(64,38,48,white,29)+spot(64,38,41,[brown,"#b77132","#964420","#a25e23","#d5a452"][d],23)+
    row(6,j=>spot(82-j*1.6,26+4*j,12-j%3,"#ffcc55",1.7))+
    path("M74 29L69 8L88 4L92 22Z","#213a26")+
    row(d===2?4:2,j=>spot(39+(j%2)*15,31+Math.floor(j/2)*15,11,"#eba87c",8)+spot(39+(j%2)*15,31+Math.floor(j/2)*15,7,brown,5))+
    row(d===1?2:1,j=>spot(51+j*21,49,11,paper,9)+spot(51+j*21,49,6,"#ffa321",6))+
    row(i===15?14:5,j=>spot(36+j*11%52,36+(j*7%17),3,j%2?leaf:"#a9ce60"));
}
function keyFace(i:number){
  const t=switches[i];
  if(i>=15)return rect(0,0,128,112,i>19?red:ink)+bowl(i)+word(t,64,83,113,23,white);
  const fg=i===0?red:i>=10?ink:black;
  return rect(0,0,128,112,i>=10?"#f2dfa6":white)+rect(7,8,114,23,fg,2)+
    word(i>=10?"追加":i>=5?"トッピング":i>=2?"ご飯":"操作",64,19,94,17,white,3)+
    word(t,64,62,107,40,fg);
}
function runner(){
  const lines=row(24,i=>path("M0 "+(164+i*17)+" L384 "+(i*17-91)+" v6 L0 "+(170+i*17)+"Z",i%3?"#1e3d46":"#30535d"));
  const shoe=path("M18 304Q20 287 45 281L105 279L207 196L237 190L269 231L302 226L319 190L341 178L346 295Q265 322 180 325H39Z",white)+
    path("M18 305L350 284L348 312L313 327L70 337L25 324Z",black)+
    path("M21 301L89 299L247 285L346 268L350 298L288 317L77 326L27 316Z",paper)+
    path("M28 291L118 272L211 194L226 211L187 279L98 305L25 306Z",orange)+
    path("M340 186L306 232L274 240L245 284L344 271Z",orange)+
    path("M115 296L204 253L178 284L235 250L224 290Z",blue)+
    path("M237 207Q273 248 325 184Q316 252 267 237Z",black)+
    row(4,i=>path("M"+(131+i*19)+" "+(248-i*15)+"l25 19 -8 7 -25 -20Z",paper))+
    row(11,i=>rect(55+i*24,315-i*1.16,8,13,black,1))+
    rect(285,278,45,17,lime,7)+rect(63,306,34,6,orange,3);
  return rect(0,0,384,560,ink)+lines+word("MOVE",192,78,331,82,lime,0)+
    word("NEW COLLECTION",192,144,277,25,white,3)+
    '<g transform="rotate(-12 192 275)">'+shoe+'</g>'+
    rect(32,412,321,3,lime)+word("RUNNING",192,459,312,46,white)+word("ランニング シューズ",192,513,301,25,lime);
}
export function shopArt(){
  const items:Partial<Record<PrintLabel,string>>={
    runner:runner(),
    barcode:rect(0,0,256,136,white)+word("RUN / 26.5",128,40,215,39,ink)+bars(21,53),
    pair:rect(0,0,256,136,white)+word("COURT / 24.0",128,40,213,39,ink)+bars(25,50),
    ticket:rect(0,0,256,136,"#c1e6c6")+word("食券",128,46,154,56,ink)+word("お選びください",128,102,207,27,ink,3),
    pickup:rect(0,0,256,136,ink)+word("取出口",128,43,201,49,white)+path("M39 83H217L128 122Z",lime),
    run:rect(0,0,256,136,ink)+word("RUN",128,51,170,65,lime)+word("ランニング",128,102,167,24,white),
    court:rect(0,0,256,136,orange)+word("COURT",128,51,197,60,white)+word("コート",128,102,133,24,white),
    street:rect(0,0,256,136,black)+word("STREET",128,51,214,58,white)+word("ストリート",128,102,175,24,lime),
    clock:rect(0,0,256,136,paper)+word("腕時計",128,42,151,44,ink)+word("WATCH",128,95,207,32,brown,3)
  };
  for(let i=0;i<switches.length;i++)items[`switch${i}`]=keyFace(i);
  const names=[...servings.ramen,...servings.pasta,...servings.broil];
  names.forEach((name,i)=>{
    const c=i<6?red:i<12?leaf:black;
    items[`sample${i}`]=rect(0,0,170,64,paper)+rect(7,7,9,50,c)+word(name,94,32,132,34,black);
  });
  return (Object.keys(labels) as PrintLabel[]).map(k=>{
    const [x,y,w,h]=labels[k]!;
    if(!items[k])throw Error("Missing label "+k);
    return '<svg x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" overflow="hidden">'+items[k]+'</svg>';
  }).join("");
}
