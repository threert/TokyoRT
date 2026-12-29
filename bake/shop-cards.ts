// A different print for each switch and a matching label on the rack.
// Nothing names a price or assigns an actual menu to a surveyed address.
export const SPECIALTIES="shop.labels";
export const servings={
  ramen:["醤油","味玉","チャーシュー","ねぎ","辛味噌","特製"],
  pasta:["トマト","クリーム","バジル","たらこ","ボロネーゼ","ペペロンチーノ"],
  broil:["ねぎま","もも","つくね","ししとう","砂肝","盛り合わせ"]
} as const;
export const switches=[
  "取消","領収書","小ライス","ライス","大ライス",
  "味玉","のり","メンマ","白髪ねぎ","焼豚",
  "替玉","大盛","辛味","餃子","半炒飯",
  "ねぎ","辛味噌","特製","つけ麺","塩",
  "醤油","味玉","チャーシュー","味噌","豚骨"
] as const;
export type PrintLabel = `switch${number}`|`sample${number}`|"runner"|"barcode"|"pair"|"run"|"court"|"street"|"clock"|"ticket"|"pickup";
type Rect=readonly [number,number,number,number];
export const labels:Partial<Record<PrintLabel,Rect>>={
  runner:[640,0,384,560],barcode:[0,752,256,136],pair:[256,752,256,136],ticket:[512,752,256,136],pickup:[768,752,256,136],
  run:[0,888,256,136],court:[256,888,256,136],street:[512,888,256,136],clock:[768,888,256,136]
};
for(let i=0;i<switches.length;i++)labels[`switch${i}`]=[i%5*128,Math.floor(i/5)*112,128,112];
for(let i=0;i<18;i++)labels[`sample${i}`]=[i%6*170,560+Math.floor(i/6)*64,170,64];
export function menuLabel(kind:keyof typeof servings,variant:number):PrintLabel{
  return `sample${(kind==="ramen"?0:kind==="pasta"?6:12)+variant%6}`;
}
export function printUV(key:PrintLabel):[number,number,number,number]{
  const rect=labels[key];
  if(!rect)throw Error("Unknown display label "+key);
  const [x,y,w,h]=rect;
  return [(x+4)/1024,1-(y+h-4)/1024,(x+w-4)/1024,1-(y+4)/1024];
}
