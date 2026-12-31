/** At publication, look along streets from inside the playable rectangle.
 * An ordinary building at the end of a road can show more of its wall than
 * a tall one just behind a neighbour. Use the existing roof survey to keep
 * the visible walls and leave the rest of the skyline as outlines. */
import type { Place } from "../src/preview/data.ts";
import type { City } from "../bake/city/data.ts";

export const SKYLINE_RADIUS = 760;
type Survey = Pick<City, "ground" | "topAt" | "buildingAt">;

export function visibleFacades(city: Survey, place: Pick<Place, "view" | "walk">) {
  const visible = new Set<number>();
  const [left, north, right, south] = place.walk;
  const across = Math.max(1, Math.ceil((right - left) / 14));
  const deep = Math.max(1, Math.ceil((south - north) / 14));
  // Half a degree per ray. Stop once a nearby wall fills the lower 45°
  // above the horizon. Only the exporter pays for these samples.
  const rays = 720, degrees = 360 / rays;
  function sample(x: number, z: number) {
    if (city.buildingAt(x, z)) return;
    const eye = city.ground(x, z) + 1.64;
    const reach = SKYLINE_RADIUS + Math.hypot(x - place.view[0], z - place.view[1]);
    const area = new Map<number, number>();
    for (let i = 0; i < rays; i++) {
      const angle = i * 2 * Math.PI / rays, dx = Math.cos(angle), dz = Math.sin(angle);
      let horizon = 0;
      // A finer stride close to the eye catches narrow foreground walls.
      for (let d = 1; d <= reach; d += d < 100 ? 0.85 : 1.75) {
        const u = x + dx * d, v = z + dz * d;
        const slope = (city.topAt(u, v) - eye) / d;
        if (slope <= horizon) continue;
        const id = city.buildingAt(u, v);
        if (!id) continue;
        // Apparent wall area, in square degrees, above the nearest roof.
        const rise = (Math.atan(slope) - Math.atan(horizon)) * 180 / Math.PI;
        area.set(id, (area.get(id) ?? 0) + degrees * rise);
        horizon = slope;
        if (horizon >= 1) break;
      }
    }
    // Two square degrees in any one view. Repeated glimpses through a slit
    // must not add up to one large facade when the walking area gets longer.
    for (const [id, score] of area) if (score >= 2) visible.add(id);
  }
  // Include the entrance and both ends of the walk, even on narrow streets.
  sample(place.view[0], place.view[1]);
  for (let i = 0; i <= across; i++) for (let j = 0; j <= deep; j++) {
    sample(left + (right - left) * i / across, north + (south - north) * j / deep);
  }
  return visible;
}
