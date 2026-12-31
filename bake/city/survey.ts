import { cached, files, sources } from "../cached.ts";
import { City, type Shared } from "./data.ts";
import { crossings } from "./crossings.ts";
import { carParks } from "./open.ts";

// Keep the numbering, ground samples and random seeds identical for a
// native bake, a standalone preview and a preview exported from a city.
export function surveyOf(tiles: string): Shared {
  const here = (name: string) => new URL(name, import.meta.url);
  const key = sources(here("data.ts"), here("crossings.ts"), here("open.ts")) + files(tiles);
  return cached<Shared>("city", key, () => {
    const city = new City(tiles), firsts = city.number(), raster = city.rasterize();
    return { raster, firsts, posts: crossings(city).posts, parks: carParks(city) };
  });
}
