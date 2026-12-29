// The upper garment mask takes a tint in sRGB. Keep the choices finite
// because the renderer caches the corresponding linear values. Model sets
// share neutrals but use different dyed wool, denim, knit and shirt colours.
const basics=[0x222328,0x384566,0x485051,0x6f7076,0x969695,0x685245,
              0x4e342f,0xb8a18c,0xd5cec0,0x343c2b,0x271e34,0x47222c];
const street=[0x3c624e,0x6e734e,0x2b566a,0x547a99,0x725973,0x9a664a,
              0x9e4952,0x93512e,0xb78033,0x207478,0x63534b,0x819297];
const formal=[0x2c384b,0x505f7e,0x263944,0x383336,0x5a475a,0x454858,
              0x837052,0x77434e,0x4c6069,0x25302f,0x6c849a,0x3b2b4d];
// A subdued green survives in outdoor jackets. Two olive suit dyes
// otherwise converge to the same grey-green wool under direct sun.
const office=[...basics.slice(0,8),0x2c2c30,...basics.slice(10),...formal];
const twill=[...basics,0x213747,0x3c537a,0x527e8e,0x5776a7,0x73929a,
             0x92a9c4,0xafbfd1,0x254851,0x3d6758,0x786746,0x93915d,0x6f3734];
const woven=[...basics,0x506a8f,0x829ebc,0xbac5cf,0x9dc0be,0xc29199,0x957257,
             0x866e8e,0x617f6d,0x9a4750,0x793642,0xbca05e,0x737e9e];
const outer=[...basics,...street.slice(0,8),0x674639,0x8c7a5c,0x979e87,0x8b6784];
const leisure=[...basics,...street];
const range=(name:string)=>
  name.startsWith("suit_")?office:name.startsWith("denim_")?twill:
  name.startsWith("shirt_")?woven:/^(coat|boots|jacket)_/.test(name)?outer:leisure;

/** The pinned Rocketbox patterns put facial details in the right-hand
 * panel. Small independent eyelid and eye joints can be mistaken for
 * sleeves. On shirt_f, cloth below the waist follows the thighs but
 * still belongs to the jacket, between the two denim panels.
 * Correct the two dye masks before filtering. RGB, normals, roughness
 * and the source pack remain intact, including any last vehicle layer. */
export function clothMasks(a: Uint8Array, b: Uint8Array, size: number,
  people: readonly { name?: string; plain?: boolean }[]) {
  const texel = (x: number) => Math.round(size*x/1024);
  const face = texel(672), first = texel(216), last = texel(456);
  people.forEach(({ name, plain }, i) => {
    if (plain || !/^(jacket_f|denim_m|boots_f|suit_[mf]|track_m|shirt_f|coat_m)$/.test(name ?? "")) return;
    for (let y=0; y<size; y++) {
      const row = ((i*size+y)*size)*4+3;
      for (let k=row+face*4; k<row+size*4; k+=4) a[k] = b[k] = 0;
      if (name === "shirt_f" && y >= texel(576)) {
        for (let k=row+first*4; k<row+last*4; k+=4) {
          b[k] = Math.min(255, b[k]+a[k]);
          a[k] = 0;
        }
      }
    }
  });
}

type Person={who:number;tint:number;band?:number};
// Oklab. Test contrast once at entry, keeping near-black coats from
// counting as unrelated on the strength of their different hex values.
function lab(c:number){
  const [r,g,b]=[c>>16,(c>>8)&255,c&255].map(x=>Math.pow(x/255,2.2));
  const l=Math.cbrt(.41222*r+.53633*g+.05145*b),
        m=Math.cbrt(.2119*r+.6807*g+.1074*b),s=Math.cbrt(.0883*r+.28172*g+.62998*b);
  return [.21045*l+.79362*m-.00407*s,1.978*l-2.42859*m+.45059*s,.0259*l+.78277*m-.80867*s];
}
const shades=new Map([...new Set([...office,...twill,...woven,...outer,...leisure])].map(c=>[c,lab(c)]));
export function similarCloth(a:number,b:number){
  if(a===b)return true;
  if(a<0||b<0)return false;
  const p=shades.get(a)??lab(a),q=shades.get(b)??lab(b);
  return (p[0]-q[0])**2+1.84*((p[1]-q[1])**2+(p[2]-q[2])**2)<.108**2;
}

// Bright folds and shade swallow many lightness differences. A second
// test only for matching patterns gives hue more weight on the street.
export function sameDye(a:number,b:number){
  if(a===b)return true;
  if(a<0||b<0)return false;
  const p=shades.get(a)??lab(a),q=shades.get(b)??lab(b);
  return .36*(p[0]-q[0])**2+3*((p[1]-q[1])**2+(p[2]-q[2])**2)<.095**2;
}

/** The relative speed at which the two headings close, in units of
 * walking pace. Two opposing streams meet well beyond earshot. */
export function encounterBand(dx:number,dz:number,ux:number,uz:number,otherHeading:number){
  const d=dx*dx+dz*dz;
  if(d<9.6**2)return 4;
  if(d<20**2)return 3;
  const closing=dx*(ux-Math.cos(otherHeading))+dz*(uz-Math.sin(otherHeading));
  if(closing>0 && closing*closing>=1.35**2*d)return 2;
  return d<38**2?1:0;
}

/** Use the existing random draw. The ensemble stays fixed for the entire trip. */
export function outerwear(name:string,who:number,choice:number,seed:number,others:readonly Person[]){
  if(choice<0&&!name.startsWith("suit_")&&!others.some(o=>o.who===who&&o.tint<0&&o.band!==0))return -1;
  const palette=range(name),start=Math.floor((choice<0?seed:choice)*palette.length);
  let least=Infinity,best=palette[start];
  for(let i=0;i<palette.length;i++){
    const candidate=palette[(start+i*7)%palette.length];
    let cost=0;
    for(const o of others){
      if(o.tint<0)continue;
      const same=o.who===who;
      if(same){
        const weight=o.band??4;
        if(o.tint===candidate)cost+=38+39*weight;
        else if(sameDye(o.tint,candidate))cost+=9*weight;
        else if(similarCloth(o.tint,candidate))cost+=4*weight;
      }else if(o.tint===candidate)cost+=18;
      else if(similarCloth(o.tint,candidate))cost+=5;
    }
    if(cost<least){best=candidate;least=cost;}
    if(!cost)break;
  }
  return best;
}
