// The page of the program in the ThreeRT app: that of the browser without what only a browser needs, its styles inside. It stands in
// web/threert/page.html, since whatever builds this project reads threert.json, which names it:  node tools/web.ts page
import { readFileSync } from "node:fs";
import { join } from "node:path";
const web = join(import.meta.dirname, "../web"), read = (f: string) => readFileSync(join(web, f), "utf8").replaceAll("\r\n", "\n");
export const PAGE = join(web, "threert/page.html");
export function page(): string {
  const css = read("play/play.css"), html = read("play/index.html").replace(/\s*<!--browser-->[^]*?<!--\/browser-->/g, "").replace('<link rel="stylesheet" href="play.css">', () => `<style>\n${css}</style>`);
  if (/<script|href="\//.test(html)) throw new Error("the page for the app asks for something of the site"); return html.replace("url(/media/shibuya-1280.webp) center / cover ", "");
}
