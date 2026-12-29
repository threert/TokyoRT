// Printed slips shared by the window, back wall and counter. A dish has
// one price throughout the generated shop. Each row can also be printed
// as a complete board without repeating the same slip twice.
const price={
  "生ビール":480,"日本酒一合":580,"ハイボール":380,"烏龍茶":280,"レモンサワー":420,"梅酒":450,
  "もつ煮":480,"冷奴":280,"枝豆":320,"ポテサラ":380,"焼おにぎり":280,"唐揚げ":580,
  "出し巻玉子":480,"漬物盛合せ":380,"塩キャベツ":280,"もろきゅう":350,
  "ねぎま":180,"つくね":220,"砂肝":180,"手羽先":240,"焼鳥五本":880,"ししとう":160,
  "串揚げ五本":850,"れんこん":160,"海老":280,"豚バラ":220,"紅しょうが":150,"うずら卵":180,
  "梅茶漬":450
} as const;
export type Dish=keyof typeof price;
const lists:readonly (readonly Dish[])[]=[
  ["ねぎま","つくね","砂肝","手羽先","焼鳥五本","ししとう","塩キャベツ","出し巻玉子","生ビール","烏龍茶","ハイボール","梅酒"],
  ["串揚げ五本","れんこん","海老","豚バラ","紅しょうが","うずら卵","冷奴","もろきゅう","生ビール","ポテサラ","烏龍茶","レモンサワー"],
  ["もつ煮","枝豆","ポテサラ","生ビール","冷奴","出し巻玉子","唐揚げ","焼おにぎり","ハイボール","日本酒一合","漬物盛合せ","梅茶漬"]
];
export function menuLine(row:number,column:number){
  const dish=lists[row][column];
  return {dish,price:price[dish]};
}
export function menuRow(name:string){
  return /焼き?鳥|やきとり/.test(name)?0:/串揚げ|串カツ/.test(name)?1:2;
}
export function menuTicket(row:number,column:number,n=1):[number,number,number,number] {
  if(![row,column,n].every(Number.isInteger)||row<0||row>=3||column<0||n<1||column+n>12)throw Error("menu slip outside sheet");
  return [column/12+.002,(2-row)/3+.002,(column+n)/12-.002,(3-row)/3-.002];
}
/** A four-slip selection from the same row as the back wall. */
export function windowTickets(name:string,variant:number) {
  const row=menuRow(name);
  const section=row===2?[[0,4,5,3],[6,7,9,10],[1,2,3,8]]:[[0,1,2,8],[3,4,5,10],[4,6,7,11]];
  return section[variant%3].map(column=>menuTicket(row,column));
}
