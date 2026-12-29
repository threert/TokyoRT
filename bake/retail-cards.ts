/** Print layout in top-left pixel coordinates. Avoid cross-bleed at the
 * level where a card is about 32 pixels tall. Keep UV data independent of
 * the (variable) number of shop fascias that precede this page. */
export const STOCK = "retail.paper";
export const cards = {
  redL: [0, 0, 256, 112], redR: [256, 0, 256, 112],
  blueL: [512, 0, 256, 112], blueR: [768, 0, 256, 112],
  hands: [0, 112, 128, 112], noSmoke: [128, 112, 128, 112],
  push: [256, 112, 128, 112], step: [384, 112, 128, 112],
  price: [512, 112, 256, 112], sample: [768, 112, 256, 112],
  cosmetics: [0, 224, 512, 96], care: [512, 224, 512, 96],
  essentials: [0, 320, 512, 96], guides: [512, 320, 512, 96],
  handsets: [0, 416, 512, 96], displays: [512, 416, 512, 96],
  audio: [0, 512, 256, 512], camera: [256, 512, 256, 512],
  pure: [512, 512, 256, 512], hair: [768, 512, 256, 512],
} as const;
export type Card = keyof typeof cards;
export function paperUV(id: Card): [number, number, number, number] {
  const [x,y,w,h] = cards[id], inset = 4;
  return [(x+inset)/1024, 1-(y+h-inset)/1024, (x+w-inset)/1024, 1-(y+inset)/1024];
}
