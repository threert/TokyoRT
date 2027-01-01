// The colour hint is the survey's approximate average, often from an
// oblique or aerial image. Let it influence the hue, never the exact albedo.
import type { Building } from "../city/data.ts";

export type Cladding = {
  wall: number; pane: number; reveal: number; family: number;
  profile: "bronze" | "hotel" | "civic" | "ribbon" | "glass";
};

const blend = (a: number, b: number, amount: number) => {
  const c = (s: number) => Math.round(((a >> s) & 255) * (1 - amount) + ((b >> s) & 255) * amount);
  return c(16) << 16 | c(8) << 8 | c(0);
};

export function cladding(q: Pick<Building, "hint" | "usage" | "height">, seed: number): Cladding {
  const measured = Boolean(q.hint >>> 31), sample = q.hint & 0xffffff;
  const material = (q.hint >>> 24) & 7;
  const warm = measured ? (sample >> 16) - (sample & 255) : 0;
  const tint = (colour: number, amount: number) => measured ? blend(colour, sample, amount) : colour;
  const finish = (profile: Cladding["profile"], family: number, colour: number, glass: number) => {
    const wall = tint(colour, .31);
    return { profile, family, wall, pane: tint(glass, .135), reveal: blend(wall, 0x16232c, .73) };
  };
  if (q.usage === 403) return finish("hotel", 4, seed % 2 ? 0xcebfa9 : 0xd6d3cd, 0x554641);
  if (q.usage === 412) return finish("glass", 7, 0xc6c3b9, 0x667079);
  if (q.usage === 421 || q.usage === 422)
    return finish("civic", 6, seed % 2 ? 0xc6c4bf : 0x9ea6a9, 0x394958);
  if (material === 4 || warm >= 13)
    return finish("bronze", 6, warm >= 26 ? 0xbc9766 : 0xb48e78, 0x453b37);
  if (material === 2 || (q.height < 170 && warm > -14 && seed % 3 === 0))
    return finish("ribbon", 5, 0xe0dbd1, 0x414f5a);
  if (material === 6 || warm < -19)
    return finish("glass", seed % 2 ? 3 : 0, 0xd4dce1, seed % 3 ? 0x567598 : 0x537a81);
  const families = [1, 2, 8, 5, 3];
  const panes = [0x436877, 0x425968, 0x354353, 0x45566e, 0x768996];
  const trims = [0xc6cecf, 0xa5b8ba, 0x829099, 0xbcb5aa, 0xe1ded5];
  const index = seed % families.length;
  return finish("glass", families[index], trims[index], panes[index]);
}
