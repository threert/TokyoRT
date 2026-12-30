import { existsSync } from "node:fs";
import { join } from "node:path";
import { extendsBlock, frontageReach, gapToBox, type Bounds } from "../../src/street-bounds.ts";
import { key, split } from "./cache.ts";
import { blocks } from "./package.ts";

type Extension = { id:string; x:number; z:number; box:Bounds };

/** Match the native block test, using the same bounds from the compressed
 * district index. Most blocks cannot extend past the 72 m neighbourhood.
 * Only index exceptions, in the grid squares from which they can be seen. */
export class Frontages {
  private squares=new Map<string,Extension[]>();

  add(id:string,box:Bounds) {
    const [i,j]=split(id),x=i*128,z=j*128;
    if(!extendsBlock(x,z,128,72,box))return;
    // The longest covered review step is 14 m. Include a little extra
    // around its sample to cover both ends in the same sparse lookup.
    const pad=frontageReach+16;
    const start=(a:number)=>Math.floor((a-pad)/128),end=(a:number)=>Math.floor((a+pad)/128);
    for(let u=start(box.min.x);u<=end(box.max.x);u++)for(let v=start(box.min.z);v<=end(box.max.z);v++){
      const name=key(u,v),items=this.squares.get(name)??[];
      items.push({id,x,z,box});
      this.squares.set(name,items);
    }
  }

  /** The ordinary footprint has already visited every block in its disk. */
  visit(x:number,z:number,r:number,accept:(id:string)=>boolean) {
    const extra=r-72;
    if(extra<0)return true;
    const names=this.squares.get(key(Math.floor(x/128),Math.floor(z/128)));
    if(!names)return true;
    for(const o of names){
      const dx=Math.max(o.x-x,x-o.x-128,0),dz=Math.max(o.z-z,z-o.z-128,0);
      if(dx*dx+dz*dz<=r*r)continue;
      if(gapToBox(x,z,o.box)<=frontageReach+extra && !accept(o.id))return false;
    }
    return true;
  }

  /** Whole zones include their outer pavement, even at an unmarked lane. */
  includeOwners(inside:Iterable<string>,out:Set<string>){
    for(const id of inside){
      const names=this.squares.get(id);
      if(!names)continue;
      const [i,j]=split(id),x=i*128,z=j*128;
      for(const {id,box} of names){
        const dx=Math.max(box.min.x-x-128,x-box.max.x,0),dz=Math.max(box.min.z-z-128,z-box.max.z,0);
        if(dx*dx+dz*dz<=frontageReach*frontageReach)out.add(id);
      }
    }
  }
}

export function frontages(dir:string){
  const index=new Frontages();
  // StreetCache also supports unit-size fixtures without a distant scene.
  if(!existsSync(join(dir,"city","index.bin")))return index;
  blocks(dir,(id,{mesh:{center,size}})=>{
    const [i,j]=split(id),x=i*128+center[0],z=j*128+center[2];
    index.add(id,{min:{x:x-size[0]/2,z:z-size[2]/2},max:{x:x+size[0]/2,z:z+size[2]/2}});
  });
  return index;
}
