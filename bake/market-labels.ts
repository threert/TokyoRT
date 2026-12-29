/** A sheet of fabric prints and metal-mounted notices. Coordinates
 * count from the top left of the sheet, as in the source artwork. */
export const MARKET = "shopstreet.post";
export const prints = {
  bridge:[0,0,256,480], mountain:[256,0,256,480],
  garden:[512,0,256,480], night:[768,0,256,480],
  district:[0,480,832,208], watch:[832,480,192,208],
  invite:[0,688,176,336], litter:[176,688,176,336],
  safe:[352,688,176,336], square:[528,688,176,336],
  clean:[704,688,320,168], service:[704,856,320,168]
} as const;
export type Print = keyof typeof prints;
export const panel=(key:Print,u=0,v=0,w=1,h=1):[number,number,number,number]=>{
  const [x,y,dx,dy]=prints[key], l=x+4,t=y+4;
  return [(l+u*(dx-8))/1024,1-(t+(v+h)*(dy-8))/1024,(l+(u+w)*(dx-8))/1024,1-(t+v*(dy-8))/1024];
};
