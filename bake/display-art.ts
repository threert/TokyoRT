// Original miniature product drawings. Each cell has a four-pixel
// margin so that a neighbour does not bleed into the first few mips.
import {pathOf} from "./city/text.ts";
import {displayCards,toys,type Insert} from "./display-cards.ts";

const cream="#fff6de",ink="#172032",slate="#37404c",white="#fff",tomato="#d74036",tangerine="#ed843b",
  aqua="#1b95a7",herb="#31764a",honey="#ffcd48",tan="#c78750",rose="#ec7291",toast="#a34b26";
const rect=(x:number,y:number,w:number,h:number,c:string,r=0)=>
  '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>';
const spot=(x:number,y:number,r:number,c:string,q=r)=>
  '<ellipse cx="'+x+'" cy="'+y+'" rx="'+r+'" ry="'+q+'" fill="'+c+'"/>';
const path=(d:string,c:string)=>'<path d="'+d+'" fill="'+c+'"/>';
const word=(s:string,x:number,y:number,w:number,h:number,c:string,f=1)=>path(pathOf(s,x,y,w,h,f),c);
const group=(s:string,x:number,y:number,angle=0,k=1)=>
  '<g transform="translate('+x+' '+y+') rotate('+angle+') scale('+k+')">'+s+'</g>';
const row=(n:number,f:(i:number)=>string)=>Array.from({length:n},(_,i)=>f(i)).join("");

function toy(k:number,i:number){
  const c=[tomato,honey,aqua,tan,rose,ink][i%6],dark=i===5?cream:ink;
  switch(k){
    case 0:return path("M-14 1L-25 -11Q-20 0 -25 11Z",c)+spot(2,0,18,c,12)+spot(11,-3,4,white)+spot(12,-3,2,ink)+
      path("M-7 -11L-3 -17L7 -10L-5 0L3 8L-6 5Z",dark);
    case 1:return path("M-17 5L-18 -18L-7 -10H7L18 -18L17 5Z",c)+spot(0,2,17,c,13)+spot(0,7,9,white,6)+
      spot(0,5,2,ink)+row(2,j=>spot(-8+16*j,0,2.5,dark))+rect(-11,14,22,3,tomato);
    case 2:return spot(0,13,21,aqua,5)+spot(13,0,9,c)+spot(13,0,5,white)+rect(-14,-9,27,22,c,5)+
      spot(0,-8,14,cream,5)+spot(0,-8,11,toast,3)+spot(2,-9,5,white,1)+spot(-3,3,5,white);
    case 3:return spot(0,4,16,c,12)+spot(7,-6,11,c)+spot(11,-8,2,dark)+path("M17 -8L25 -4H16Z",honey)+
      path("M4 5Q-1 15 -19 0L-12 1Q-9 -6 4 5",cream)+rect(3,16,9,3,tangerine);
    case 4:return rect(-14,-6,28,23,toast,4)+spot(0,-5,18,toast,10)+rect(-11,-7,22,21,cream,4)+
      spot(0,-5,15,cream,7)+spot(0,3,8,c,6)+rect(-3,-1,4,3,white);
    case 5:return spot(14,-1,8,c)+spot(17,-4,1.5,dark)+row(4,j=>spot(j%2?-11:6,j>1?11:-10,5,herb))+
      spot(-3,0,16,c,13)+spot(-3,0,11,cream,9)+spot(-3,0,8,c);
    case 6:return rect(-17,-16,34,32,c,6)+rect(-14,-12,28,6,ink)+rect(-13,-3,26,8,slate)+
      rect(-10,-10,19,2,white)+row(2,j=>spot(-10+j*20,10,3,cream))+rect(-11,15,22,4,ink);
    default:return spot(12,1,10,ink)+spot(12,1,6,cream)+spot(0,3,16,c,12)+path("M-9 4L-22 -8L-12 -6Z",c)+
      rect(-10,-10,20,4,dark)+spot(0,-11,4,dark)+spot(-5,3,6,cream,3);
  }
}
function advert(k:number){
  const titles=["海のなかま","まるい猫","喫茶の時間","小鳥図鑑","パンの朝","かめ日和","駅の電車","小さな急須"];
  const hue=[aqua,rose,toast,herb,tangerine,"#54ac7e","#30588e","#775195"][k];
  return rect(0,0,192,208,hue)+rect(9,48,174,127,cream,12)+
    word(titles[k],96,27,154,29,white,k%2?0:1)+row(6,i=>{
      const x=39+(i%3)*57,y=80+Math.floor(i/3)*59;
      return spot(x,y,26,white)+group(toy(k,i),x,y,(i*7+k*5)%23-11)+spot(x,y+22,11,hue,2);
    })+word("全６種",45,189,62,17,white)+word("１回",99,189,27,14,white)+
    rect(118,178,62,21,honey,5)+word("３００円",149,188,54,14,ink);
}
function food(k:number){
  const bg=[tomato,"#2d2520","#185343"][k];
  let s=rect(0,0,256,384,bg)+rect(14,18,228,348,cream)+rect(19,23,218,338,bg)+
    word(["自家製麺","炭火焼鳥","生パスタ"][k],128,69,184,57,cream,0)+
    word(["こだわりの一杯","香ばしい串焼き","トマトとバジル"][k],128,115,164,18,cream,3);
  s+=spot(128,229,106,ink,85)+spot(128,222,104,white,86)+spot(128,222,91,k===0?"#994d26":k===1?slate:cream,74);
  if(k===1){
    s+=row(4,j=>group(rect(-101,-2,199,5,tan)+row(5,i=>group(rect(-14,-13,29,27,i%2?toast:tangerine,7)+
      rect(-10,-5,6,14,"#53231f",2)+rect(3,-7,4,8,honey,1),-40+i*30,0,(i*j*13)%19-9)),120,173+j*31,-15+j*9));
  }else{
    s+=row(22,i=>group('<path d="M-60 0Q-40 -24 0 0T60 0" fill="none" stroke="'+
      [honey,k===0?"#efc986":tangerine,"#d79544"][i%3]+'" stroke-width="6"/>',128,197+i*2.5,i*98,1));
    if(k===0)s+=row(3,i=>spot(86+i*35,194-i*9,26,tan,21)+spot(86+i*35,194-i*9,20,"#f9c3a0",16)+
      spot(86+i*35,194-i*9,12,tan,9))+spot(170,248,27,white,23)+spot(170,248,19,tangerine,16)+
      group(rect(-17,-31,35,62,"#25332a"),200,188,18);
    else s+=row(6,i=>spot(103+46*Math.sin(3*i),195+i*11,15,tomato,13)+spot(99+46*Math.sin(3*i),191+i*11,5,rose));
    s+=row(14,i=>spot(70+(i*31)%60,221+(i*43)%48,5,i%3?herb:"#a3c244",4));
  }
  return s+word(["濃厚とんこつ","焼きたて","ランチセット"][k],128,333,175,24,cream);
}
function phone(i:number){
  return rect(0,0,112,224,i?aqua:"#724889")+spot(25,136,86,i?"#58ccb9":rose)+
    spot(102,207,83,i?"#2b66a6":tangerine)+word("10 28",56,37,75,24,white)+
    row(12,j=>rect(15+j%4*22,124+Math.floor(j/4)*23,16,16,[white,honey,aqua,herb,tomato][(i+j*3)%5],4));
}
export function displayArt(){
  const cells:Record<Insert,string>={
    ...Object.fromEntries(toys.map((t,i)=>[t,advert(i)])) as Record<typeof toys[number],string>,
    control:rect(0,0,256,160,white)+spot(80,80,72,slate)+spot(80,80,64,white)+
      path("M31 63A52 52 0 0 1 121 46L131 39L132 69L103 61L113 54A42 42 0 0 0 41 71Z",tomato)+
      rect(163,12,81,36,ink,3)+word("100円",204,30,65,20,white)+word("×3",203,73,51,27,tomato)+
      rect(161,104,85,42,honey,4)+word("返却",204,125,60,22,ink),
    bin:rect(0,0,256,112,slate)+word("とりだしぐち",128,46,201,30,white)+path("M105 72H151L128 93Z",white),
    machine:rect(0,0,256,144,ink)+word("カプセル",90,45,145,33,white)+word("コレクション",124,98,211,34,white)+
      spot(207,45,32,aqua)+path("M175 45A32 32 0 0 0 239 45Z",honey),
    ramen:food(0),broil:food(1),pasta:food(2),
    mobile:rect(0,0,256,384,"#168251")+word("スマホ",128,56,185,56,cream)+word("体験コーナー",128,105,166,23,white)+
      group(rect(-7,-7,126,238,ink,14)+phone(0),63,130,10,0.79)+group(rect(-7,-7,126,238,ink,14)+phone(1),117,164,-9,0.72)+
      word("ご相談ください",128,350,184,22,white),
    screen:phone(0),ocean:phone(1),
    dial:rect(0,0,224,224,ink)+spot(112,112,106,"#123847")+row(60,i=>group(rect(i%5?-1:-4,-99,i%5?2:8,i%5?7:18,i%5?white:honey),112,112,6*i))+
      group(rect(-4,-68,8,78,cream),112,112,-57)+group(rect(-3,-85,6,100,white),112,112,56)+
      group(rect(-1,-90,2,114,tomato),112,112,143)+spot(112,112,5,honey),
    appraisal:rect(0,0,288,144,"#24342b")+word("時計・宝飾",144,51,223,41,cream)+word("買取のご相談",144,104,230,28,honey),
    restore:rect(0,0,288,144,cream)+word("バッグ・小物",144,52,236,37,ink)+word("お取り扱い",144,101,159,26,toast),
    size:rect(0,0,192,80,white)+word("サイズ展開",96,40,157,27,ink),
    leather:rect(0,0,192,80,cream)+word("本革製品",96,40,149,29,toast),
    newest:rect(0,0,192,80,tomato)+word("新入荷",96,40,128,41,white)
  };
  return (Object.keys(cells) as Insert[]).map(k=>{
    const [x,y,w,h]=displayCards[k];
    return '<svg x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" overflow="hidden">'+cells[k]+'</svg>';
  }).join("");
}
