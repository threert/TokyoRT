/** Each block of sixteen tenants shares one 1024² sheet. The long and
 * short signs of a business come from the same column. Floors are kept
 * separate, since they depend on the particular building. */
export const DIRECTORY = "arcade.directory.";
export const perPage = 16;
export const directoryPages = 2;
export type Label = "case" | "name" | "floor";
export const panelRect = (type: Label, slot: number) => {
  const x = slot % 8 * 128, row = Math.floor(slot / 8);
  if (type === "case") return [x, row*396, 128, 396] as const;
  if (type === "name") return [x, 868+row*76, 128, 76] as const;
  return [slot*64, 792, 64, 76] as const;
};
export function panelUV(type: Label, slot: number): [number, number, number, number] {
  const [x, y, w, h] = panelRect(type, slot), a = 4;
  return [(x+a)/1024, 1-(y+h-a)/1024, (x+w-a)/1024, 1-(y+a)/1024];
}
