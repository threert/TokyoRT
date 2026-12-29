// Fictitious upper-floor businesses. No survey marks or photographic art.
// Keep these designs paired with their directory entries down at the door.
import { panelRect, perPage, directoryPages, type Label } from "./arcade-cards.ts";
import { pathOf } from "./city/text.ts";

type Design = [string,string,string,string,string,string,number];
const linen="#fff6e5", white="#fffefe", coal="#171616", black="#151923", red="#ba1824", rose="#d12245", gold="#ffd032";
export const designs: Design[] = [
  ["焼肉","七輪","炭火焼",red,white,coal,0],
  ["鉄板焼","こて吉亭","お好み焼",linen,coal,red,6],
  ["カラオケ","歌の森","個室","#d11335",white,gold,1],
  ["もんじゃ","月の舟","下町の味","#cf2437",white,coal,4],
  ["酒場","八の字","大衆居酒屋","#f6eecc",coal,red,5],
  ["まんが","本の島","ネット席","#00807d",white,"#ffe99a",2],
  ["鶏屋","青空","やきとり",coal,linen,red,6],
  ["餃子","福まる","手作り","#f4be19",red,coal,7],
  ["牛かつ","稲穂","定食",linen,"#2e1711","#aa401a",5],
  ["ダーツ","RELAY","BAR","#19203e",gold,"#1976b1",0],
  ["寿司","魚舟","江戸前",black,white,"#b72f21",6],
  ["珈琲","こもれび","純喫茶","#542d22",linen,"#bc8650",5],
  ["麻雀","東風","四人打ち","#f7ca26",coal,red,0],
  ["天ぷら","汐風","揚げたて","#21346b",white,red,5],
  ["うどん","石臼堂","讃岐",white,coal,"#ba3721",1],
  ["焼鳥","こがね","備長炭","#cf291d",linen,coal,7],
  ["足つぼ","ゆらぎ","手もみ","#266946",linen,"#f5c25d",3],
  ["ネイル","Lilas","SALON","#fff4fa","#912d69","#e2a7b8",3],
  ["眼鏡","メガネ舎","調整無料","#1976a9",white,coal,2],
  ["英会話","STEPS","個別指導","#124997",white,"#f2c227",2],
  ["美容室","iro","HAIR","#edece8",coal,"#bc9262",4],
  ["写真館","小鳥","証明写真","#f6b518",black,red,6],
  ["金券","一番館","買取","#c60823",gold,coal,0],
  ["スマホ","修理工房","即日修理","#137bc5",white,"#feae0f",2],
  ["古着","街角","VINTAGE","#153d37",linen,"#bc8243",5],
  ["占い","月灯","手相","#703c7e",white,"#e8925b",5],
  ["レコード","円盤堂","USED",coal,gold,red,0],
  ["スタジオ","トーン","音楽練習室","#2a4387",white,red,3],
  ["居酒屋","市松","旬の魚",red,linen,black,6],
  ["韓国料理","明月","家庭の味",white,red,coal,1],
  ["串揚げ","花道","揚げたて","#c51421",linen,"#e9a127",7],
  ["喫茶","まどい","自家焙煎",linen,"#2c2119","#936536",6],
];
const box=(x:number,y:number,w:number,h:number,c:string,r=0)=>
  '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'" rx="'+r+'"/>';
const word=(t:string,x:number,y:number,w:number,h:number,c:string,f=1,v=false)=>
  '<path fill="'+c+'" d="'+pathOf(t,x,y,w,h,f,{v})+'"/>';
const dark=(c:string)=>parseInt(c.slice(1,3),16)*.27+parseInt(c.slice(3,5),16)*.65+parseInt(c.slice(5),16)*.08<148;
const contrast=(c:string)=>dark(c)?white:coal;
function longCard([trade,name,note,paper,ink,spot,font]:Design,i:number) {
  const a=box(0,0,128,396,paper), other=contrast(spot);
  switch(i%5){
    case 0:return a+box(12,10,104,70,spot,4)+word(note,64,45,98,29,other)+
      word(trade,64,198,102,211,ink,font,true)+box(11,312,106,2,ink)+
      word(name,64,348,103,52,ink,font);
    case 1:return a+box(9,9,110,378,ink)+box(11,11,106,374,paper)+
      word(note,98,103,23,172,ink,5,true)+word(trade,53,159,72,273,ink,font,true)+
      box(19,304,90,64,spot,16)+word(name,64,335,85,37,other,font);
    case 2:return a+box(0,0,128,58,spot)+word(note,64,31,112,36,other,2)+
      word(trade,64,191,106,247,ink,font,true)+box(0,323,128,73,ink)+word(name,64,356,105,41,paper,font);
    case 3:return a+word(name,64,47,110,51,ink,font)+box(14,85,100,3,ink)+
      word(trade,64,210,98,228,ink,font,true)+box(13,333,102,50,spot,14)+word(note,64,358,90,26,other);
    default:return a+box(18,20,92,66,spot,32)+word(note,64,53,85,28,other)+
      word(trade,64,204,108,217,ink,font,true)+word(name,64,351,100,52,ink,6);
  }
}
export function directoryArt(page:number) {
  if (designs.length!==perPage*directoryPages) throw Error("The directory and its sheets disagree");
  let out="";
  for (let i=0;i<perPage;i++) {
    const j=page*perPage+i, d=designs[j], [trade,name,,bg,ink,,font]=d;
    const add=(type:Label,s:string)=>{
      const [x,y,w,h]=panelRect(type,i);
      out+='<svg x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" overflow="hidden">'+s+'</svg>';
    };
    add("case",longCard(d,j));
    add("name",box(0,0,128,76,bg)+word(trade,64,18,103,19,ink)+word(name,64,48,109,29,ink,font));
    const floor=i%8+2, paper=i<8?black:linen;
    add("floor",box(0,0,64,76,paper)+word(floor+"F",32,38,52,54,contrast(paper),2));
  }
  return out;
}
