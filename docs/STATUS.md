# Status, 1 January 2027

Release 1.1. How to build, bake and check is in [DEVELOPMENT.md](DEVELOPMENT.md), what a change must keep to in [RULES.md](RULES.md).

## What there is

- The middle 50 km² of Tokyo as cells that stream, 251 km² from afar, day and night, weather and traffic. The bake puts people on the pavements, up to 3,000 round the viewer; the 1.1 package was made before that and has none.
- The newest street rules are baked for 400 cells, 1.6 km² from Shibuya to Harajuku. Beyond them the streets are those of the blocks: houses, road markings, trees and lines, but no shops, signs or parts.
- Four browser walks, cut from the same bake, and a district of Shibuya for [Places](https://github.com/threert/Places).

## Where things belong

- **ThreeRT** has what another city would need too: the renderer, virtual geometry, previews, the content store. What is still here and would serve others: split and ASTC surfaces (`src/atlas.ts`), the opening archive (`src/packed.ts`), the preparation steps (`src/entry.ts`). They move when a second project needs them.
- **Rules** in `bake/` and `src/` know no place, no shop by name, no camera and no device. They ask for what they need: a distance, a kind of ground, a texture format, room in memory.
- **Places** are data: `src/places.ts`, `src/preview/data.ts`, `place.json`, and what the surveys say.
- Light comes from lamps, sky and sun. A glow painted into a material, or a gain for one view, hides an error that the next view shows.

## Measured

On a laptop RTX 5070 with 8 GB, 1080p output with DLSS, along a route of 900 m in Shibuya, on 28 December 2026:

| | |
|---|---|
| Moving, crossing and street | 41 to 48 frames a second |
| The same while recording the screen | 30 to 40 |
| Longest frames | 0.2 to 0.4 s, a few on the route |
| Error of the geometry in the street | 1.6 to 1.9 pixels, wanted is 1 |
| Graphics memory | 6.8 GB at its highest |

Release 1.1 has not been measured again on that machine.

## Realism

The goal is that at most 60 % of pairs of a rendering and a photograph are told apart in two seconds at eye height, and at most 65 % in five seconds of a moving camera. Every round so far, with a language model as the judge, told apart 24 of 24. People have not been asked.

Next, in this order:

1. Light against a reference ([LIGHT.md](LIGHT.md)): transport, the camera and the roads are done; lamps of shops and signs are only checked by sample.
2. Wear that has a cause: rain below sills, dust at the foot of walls, hands and feet, sun on signs. With it, what glass and lacquer reflect.
3. Curtain walls and trees, then shops; more kinds of people, and what they carry.
