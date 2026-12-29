/** The product illustrations on a vending machine are across the glass
 * from the customer. Controls, handle and retrieval bin have real depth. */
export const DISPLAYS="shop.inserts";
export const toys=["fish","cats","coffee","birds","bread","turtles","trains","pots"] as const;
export const displayCards={
  fish:[0,0,192,208],cats:[192,0,192,208],coffee:[384,0,192,208],birds:[576,0,192,208],
  bread:[0,208,192,208],turtles:[192,208,192,208],trains:[384,208,192,208],pots:[576,208,192,208],
  control:[768,0,256,160],bin:[768,160,256,112],machine:[768,272,256,144],
  ramen:[0,416,256,384],broil:[256,416,256,384],pasta:[512,416,256,384],mobile:[768,416,256,384],
  dial:[0,800,224,224],screen:[224,800,112,224],ocean:[336,800,112,224],
  appraisal:[448,800,288,144],restore:[736,800,288,144],
  size:[448,944,192,80],leather:[640,944,192,80],newest:[832,944,192,80]
} as const;
export type Insert=keyof typeof displayCards;
export function inset(key:Insert):[number,number,number,number] {
  const [x,y,w,h]=displayCards[key];
  return [(x+4)/1024,1-(y+h-4)/1024,(x+w-4)/1024,1-(y+4)/1024];
}
