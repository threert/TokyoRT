// Original neighbourhood festival and exhibition banners. The printed
// subject carries through to the exhibition window and its floor guide.
import { pathOf } from "./city/text.ts";
import { prints, type Print } from "./market-labels.ts";
const ink="#1b2530", cream="#faf4e2", red="#be412e", ochre="#f1b746", blue="#1d617e", green="#0b847a";
const box=(x:number,y:number,w:number,h:number,color:string)=>
  '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+color+'"/>';
const disc=(x:number,y:number,r:number,color:string)=>
  '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'"/>';
const path=(d:string,c:string)=>'<path d="'+d+'" fill="'+c+'"/>';
const word=(text:string,x:number,y:number,w:number,h:number,c:string,f=1,v=false)=>
  path(pathOf(text,x,y,w,h,f,{v}),c);
function banner(mountain:boolean) {
  const top=mountain?"#96c7ca":"#adddcf", dark=mountain?ink:blue;
  let s=box(0,0,256,480,top)+disc(mountain?86:180,211,57,ochre);
  if (mountain) {
    s+=path("M-14 358L148 166L277 333V400H-14Z",red)+
      path("M91 234L148 166L206 240L160 210L151 247L140 213L115 241L123 211Z",cream);
    for (let j=0;j<6;j++) s+=box(8+j*13,265+j*15,62+j*11,5,cream);
  } else {
    for (let j=0;j<7;j++) s+=path("M"+(j*42-2)+" 139l-86 157h3l86-157z",cream);
    s+=path("M-12 295Q107 192 285 231L283 252Q112 213 -12 325Z",dark)+
     path("M0 278L0 270Q108 172 266 209V215Q108 181 0 278Z",dark);
    for(let j=0;j<8;j++) s+=box(j*38,271-Math.sin(j*.29)*72,5,30,dark);
    for(let j=0;j<3;j++) s+=box(42+j*88,239-j*6,18,130,dark);
  }
  for (let j=0;j<4;j++) for(let i=-1;i<6;i++) {
    const x=i*62+(j%2)*30,y=342+j*21;
    for(let k=0;k<4;k++)s+=disc(x,y,32-6*k,k%2===1?dark:cream);
  }
  return s+box(0,0,256,70,cream)+word("街で出会う",128,38,197,32,dark,5)+
    word("浮世絵展",128,119,223,59,dark,6)+box(0,401,256,79,dark)+
    word("絵の中の江戸",128,440,199,32,cream,5);
}
function fest(night:boolean) {
  const bg=night?"#242956":cream, fg=night?cream:ink;
  let s=box(0,0,256,480,bg);
  for (let i=0;i<8;i++) {
    const x=(i*196+24)%272,y=40+(i%3)*55+(i>3?242:0);
    s+='<g transform="translate('+x+' '+y+')">';
    for(let k=0;k<9;k++)s+='<g transform="rotate('+(k*40)+')">'+disc(0,-36,15,[red,ochre,green,"#dd7a79"][i%4])+'</g>';
    s+=disc(0,0,10,fg)+'</g>';
  }
  return s+box(15,147,226,172,bg)+word("商店街",128,175,164,41,fg,3)+word("まつり",128,242,208,72,fg,7)+
    word("歩いて、楽しもう",128,301,188,23,fg,3);
}
const notice=(text:string,other:string,hue:string,key:string)=>
  box(0,0,176,336,hue)+box(9,9,158,318,cream)+box(14,14,148,308,hue)+
  disc(88,61,37,cream)+word(key,88,61,49,46,hue)+word(text,67,208,75,192,cream,2,true)+
  word(other,128,208,35,176,cream,3,true);
export function marketArt(district:string) {
  const art:Record<Print,string>={
    bridge:banner(false),mountain:banner(true),garden:fest(false),night:fest(true),
    district:box(0,0,832,208,"#f5f8fa")+
      '<g transform="translate(31 0) skewX(-16)">'+word(district,416,101,730,133,ink,0)+'</g>',
    watch:box(0,0,192,208,cream)+box(0,145,192,63,ink)+word("作動中",96,175,164,42,cream)+
      box(44,33,105,31,ink)+disc(96,68,45,ink)+disc(96,78,21,cream)+disc(96,77,14,ink)+word("防犯カメラ",96,129,167,22,ink),
    invite:notice("客引き","にご注意",green,"!"),
    litter:notice("ポイ捨て","禁止","#12658d","禁"),
    safe:notice("自転車","押して歩こう","#275544","歩"),
    square:notice("街を","きれいに","#bd542e","街"),
    clean:box(0,0,320,168,cream)+disc(59,85,41,green)+word("清",59,84,57,47,cream)+
      word("清掃活動中",207,62,185,46,ink)+word("まちを美しく",207,119,170,23,green,3),
    service:box(0,0,320,168,"#c8c9bf")+box(15,15,290,46,ink)+word("街路灯点検票",160,38,250,29,cream,3)+
      word("定期点検済",127,98,200,42,ink)+word("設備管理",128,137,147,19,ink,3)+
      disc(270,109,33,red)+word("済",270,107,46,41,cream,5),
  };
  return (Object.keys(prints) as Print[]).map(key=>{
    const [x,y,w,h]=prints[key];
    return '<svg x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" overflow="hidden">'+art[key]+'</svg>';
  }).join("");
}
