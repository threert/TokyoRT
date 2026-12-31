import { cached, files, sources } from "../cached.ts";
import { City, type Shared } from "./data.ts";
import { crossings } from "./crossings.ts";
import { carParks } from "./open.ts";

// Keep the numbering, ground samples and random seeds identical for a
// native bake, a standalone preview and a preview exported from a city.
export function surveyOf(tiles: string): Shared {
  const make = (): Shared => {
    const city = new City(tiles), firsts = city.number(), raster = city.rasterize();
    return { raster, firsts, posts: crossings(city).posts, parks: carParks(city) };
  };
  // City loads joined areas in order. The combined Tokyo raster exceeds
  // 7 GB. Keep its shared arrays in memory, avoiding a second contiguous
  // allocation and a cache write beyond Node's single-buffer I/O limit.
  if (tiles.includes("+")) return make();
  const here = (name: string) => new URL(name, import.meta.url);
  const key = sources(here("data.ts"), here("crossings.ts"), here("open.ts")) + files(tiles);
  return cached<Shared>("city", key, make);
}
