// Embed the player styles in the offline page named by threert.json.
import { readFileSync } from "node:fs";
import { join } from "node:path";
const player = join(import.meta.dirname, "../web/threert");
const read = (file: string) => readFileSync(join(player, file), "utf8").replaceAll("\r\n", "\n");
export const PAGE = join(player, "page.html");
export function page(): string {
  const html = read("template.html").replace('<link rel="stylesheet" href="player.css">', () => `<style>\n${read("player.css")}</style>`);
  if (/<script|href="\/|url\(\//.test(html)) throw new Error("The app page must be self-contained");
  return html;
}
