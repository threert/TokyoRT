// A pedestrian street has a shallow channel, level shop entrances and
// ramps at the ends. The occupied road rises to the shops. Baked meshes,
// walkers and tyres use the same continuous profile in metres.
export type PedestrianWay = { pts: number[] };
export const pedestrianPaths = (tiles: {ways: PedestrianWay[]}[]) => tiles.flatMap(t => t.ways.map(w => w.pts));
export const promenadeWidth = 6.5; // reach on each side of its centreline
export const promenadeRise = 0.124;
type Span = {
  order: number;
  x: number; z: number; tx: number; tz: number;
  start: number; length: number; total: number; bearing: number;
};
const grid = 24, key = (i: number,j: number) => i*65536+j;
const ramp = (t: number) => t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);
export class Promenades {
  private readonly paths: Span[][] = [];
  private readonly spans = new Map<number,Span[]>();
  constructor(paths: readonly number[][]) {
    const w = promenadeWidth;
    for (let order=0;order<paths.length;order++) {
      const pts = paths[order], path: Span[] = [];
      this.paths.push(path);
      const axis = Math.atan2(pts.at(-1)!-pts[1],pts.at(-2)!-pts[0]);
      const bearing = 1+Math.round(((axis/Math.PI+1)%1)*253);
      let start = 0, total = 0;
      for (let i=2;i+1<pts.length;i+=2) total += Math.hypot(pts[i]-pts[i-2],pts[i+1]-pts[i-1]);
      for (let i=2;i+1<pts.length;i+=2) {
        const x = pts[i-2], z = pts[i-1], x1 = pts[i], z1 = pts[i+1];
        const length = Math.hypot(x1-x,z1-z);
        if (!length) continue;
        const span = {x,z,tx:(x1-x)/length,tz:(z1-z)/length,start,length,total,bearing,order};
        path.push(span);
        start += length;
        for (let a=Math.floor((Math.min(x,x1)-w)/grid);a<=Math.floor((Math.max(x,x1)+w)/grid);a++)
          for (let b=Math.floor((Math.min(z,z1)-w)/grid);b<=Math.floor((Math.max(z,z1)+w)/grid);b++) {
            const k = key(a,b), bucket = this.spans.get(k);
            if (bucket) bucket.push(span); else this.spans.set(k,[span]);
          }
      }
    }
  }
  private at(x: number,z: number) {
    return this.spans.get(key(Math.floor(x/grid),Math.floor(z/grid)));
  }
  /** A commercial wall must face the side of a sustained pedestrian way.
   * Distinguish an alley behind the shops and a gable facing the path end. */
  frontage(x: number,z: number,nx: number,nz: number) {
    for (const s of this.at(x+nx*5,z+nz*5)??[]) {
      if (s.total<28 || Math.abs(nx*s.tx+nz*s.tz)>.55) continue;
      const along=(x-s.x)*s.tx+(z-s.z)*s.tz;
      if (along<-.35 || along>s.length+.35 || s.start+along<2 || s.start+along>s.total-2) continue;
      const d=(s.x+s.tx*along-x)*nx+(s.z+s.tz*along-z)*nz;
      if (d>=2 && d<=8.7) return true;
    }
    return false;
  }
  // Nearby paths are destinations in their own right. Find the nearest
  // sustained pedestrian street and sample its arc length, never its
  // number of survey nodes. A route crossing a tile edge stays one route.
  access(x: number,z: number,reach: number) {
    const radius=18;
    let closest: Span | undefined, mark=0, best=radius*radius;
    for (let i=Math.floor((x-radius)/grid);i<=Math.floor((x+radius)/grid);i++)
      for (let j=Math.floor((z-radius)/grid);j<=Math.floor((z+radius)/grid);j++)
        for (const s of this.spans.get(key(i,j))??[]) {
          if (s.total<25) continue;
          const dx=x-s.x, dz=z-s.z, t=Math.max(0,Math.min(dx*s.tx+dz*s.tz,s.length));
          const d=(dx-t*s.tx)**2+(dz-t*s.tz)**2;
          if (d<best) { closest=s; best=d; mark=s.start+t; }
        }
    if (!closest) return;
    const path=this.paths[closest.order];
    const a=Math.max(1,mark-reach*1.16), b=Math.min(closest.total-1,mark+reach*1.16);
    if (b<=a) return;
    const strength = ramp((radius-Math.sqrt(best))/12)*Math.min(1,(b-a)/95);
    const point = (u: number,side: number) => {
      const d=a+(b-a)*u, s=path.find(k=>k.start+k.length>=d)!;
      return {x:s.x+s.tx*(d-s.start)-s.tz*side,z:s.z+s.tz*(d-s.start)+s.tx*side,tx:s.tx,tz:s.tz};
    };
    return {strength,point};
  }
  // One joint direction through all tiles of a street. The value goes in
  // one material byte, with zero reserved for ordinary paving.
  bond(x: number,z: number) {
    let best=Infinity, bearing=0;
    for (const s of this.at(x,z)??[]) {
      const dx=x-s.x, dz=z-s.z, t=Math.max(0,Math.min(dx*s.tx+dz*s.tz,s.length));
      const d=(dx-t*s.tx)**2+(dz-t*s.tz)**2;
      if (d<best) { best=d; bearing=s.bearing; }
    }
    return bearing;
  }
  // Take the upper envelope when paths meet. Ease off sideways into
  // vehicle streets and leave the existing crossing height at either end.
  lift(x: number,z: number) {
    const spans = this.at(x,z);
    if (!spans) return 0;
    let h = 0;
    for (const s of spans) {
      const dx=x-s.x, dz=z-s.z, along=dx*s.tx+dz*s.tz;
      const t = Math.max(0,Math.min(along,s.length));
      const side = dx*s.tz-dz*s.tx, r2 = side*side+(along-t)**2;
      if (r2>=promenadeWidth**2) continue;
      const end = Math.min(s.start+along,s.total-s.start-along);
      const top = ramp((end-1.5)/4.1)*ramp((promenadeWidth-Math.sqrt(r2))/2.45);
      if (top>=1) return promenadeRise;
      h = Math.max(h,top);
    }
    return h*promenadeRise;
  }
}
