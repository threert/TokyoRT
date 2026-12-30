// Named finish schedules shared by the compiler and the ray-geometry loader.
// The survey anchors live only in the bake. Unlisted buildings use a family
// derived from the survey and the original shell for ray queries.
type Finish = {
  frames?: boolean;
  equipment?: boolean;
  letters?: string[];
  crown?: boolean;
  mast?: number;
  split?: boolean;
  brows?: boolean;
  hotelWingStart?: number;
};
const finishes: Readonly<Record<string, Finish>> = {
  Square: { frames: true, equipment: true, letters: ["SHIBUYA", "SCRAMBLE SQUARE"] },
  Stream: { frames: true, equipment: true, crown: true, mast: 4.28 },
  Sakura: { frames: true, equipment: true, split: true },
  Hikarie: { frames: true, equipment: true, brows: true },
  Mark: { frames: true, equipment: true, hotelWingStart: 60, letters: ["SHIBUYA MARK CITY"] },
  West: { frames: true, equipment: true },
  SakuraSouth: { equipment: true },
};

export function towerFinish(name: string): Readonly<Finish> {
  return Object.hasOwn(finishes, name) ? finishes[name] : {};
}
