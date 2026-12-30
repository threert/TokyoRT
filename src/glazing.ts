// The high flag bits of an instance only have meaning for its own material.
// On flat transparent panes it identifies a low-reflection display finish.
// The RGB is still neutral. Legacy clear panes carry a 24-bit tint only.
export const DISPLAY_GLASS = 0x01ffffff;
// Stronger treatment on a small nearby cabinet. The shop window still
// reflects more than the cabinet, especially when seen from along the street.
export const CASE_GLASS = 0x02ffffff;
export const DINING_GLASS = 0x03ffffff;
// Tunable normal-incidence reflectance of one surface. At grazing angles
// both materials still approach a mirror. The shader combines the two faces.
export const PLAIN_FACE = 0.04;
export const DISPLAY_FACE = 0.016;
export const CASE_FACE = 0.004;
export const DINING_FACE = 0.012;
export const dumplingShop=(name:string)=>/餃子|ギョーザ|ぎょうざ/.test(name.normalize("NFKC"));

export function storefrontGlass(trade: string) {
  return trade === "goods" || trade === "books" || trade === "clothes" ? DISPLAY_GLASS : 0xffffff;
}
