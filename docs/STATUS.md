# Status, 27 December 2026

## What there is

- The middle 50 km² of Tokyo as cells that stream, 251 km² from afar, day and night, weather, traffic and people.
- The newest rules have been baked for one route (Shibuya along Meiji-dōri, about 900 m, 400 cells) and for the 24 views of `tools/eyes.json`. The bake of the whole city is older than they are.
- What is seen from afar (`afar.bin`) is of 25 December, before the list of materials changed: some distant buildings come out in a wrong material, for example a glass tower in red brick. Baked again (`bake/afar.ts`), they are right. This has to be done for the whole city.

## Measured

On a laptop RTX 5070 with 8 GB, 1080p output with DLSS, along that route:

| | |
|---|---|
| Moving, crossing and street | 41 to 48 frames a second |
| The same while recording the screen | 30 to 40 |
| Longest frames | 0.2 to 0.4 s, a few on the route |
| Start until the street is ready | 17 to 19 s, at times 23 to 25 (25 s is the limit after which it starts regardless) |
| Error of the geometry in the street | 1.6 to 1.9 pixels, wanted is 1 |
| Graphics memory | 6.8 GB at its highest |

Steering by hand, sharp turns and long distances have not been measured.

## Realism

The goal is that at most 60 % of pairs of a rendering and a photograph are told apart in two seconds at eye height, and at most 65 % in five seconds of a moving camera.
Every round that was scored, with a language model as the judge, told apart 24 of 24. People have not been asked, and moving pictures have not been tried.
What gave the pictures away most: cars, ground that is too even, trees that repeat, few wires and little clutter, signs and props that stand as if arranged.

## Not looked at yet

These changes compile and have not been judged in pictures:

- Printed shop signs: `bake/fascia.ts`, `bake/fascia-of.ts`, `bake/signs.ts`, `bake/city/signs.ts`.
- The last change of the white balance in `src/picture.ts`, and the red lenses of tail lamps in `src/material.ts`.
- The sides of edging stones in `bake/city/build.ts`.
- Eight car models were made smaller (quantized).
