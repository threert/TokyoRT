// Mesh vertices contain seven 32-bit fields followed by a reserved zero word.
// Encode repeated fields as a distance to the last equal word. A bitmap in the
// reserved word marks small literals that would be mistaken for a distance.
// Leaf meshes have fewer exact repetitions and use signed deltas instead.
export type Prediction = "repeat" | "delta" | "split" | "compact";
const zig = (n: number) => ((n << 1) ^ (n >> 31)) >>> 0;
const unzig = (n: number) => (n >>> 1) ^ -(n & 1);
export function predict(bytes: Uint8Array, nv: number, nc: number, nr: number, mode: Prediction, decode: boolean) {
  const start = nv * 32, end = start + nc * 64 + nr * 4;
  if (end > bytes.length || bytes.byteOffset % 4) throw new Error("Invalid mesh predictor range");
  const src = new Uint32Array(bytes.buffer, bytes.byteOffset, nv * 8);
  const compact = mode === "compact";
  const out = decode && !compact && mode !== "split" ? bytes : new Uint8Array(bytes);
  const dst = new Uint32Array(out.buffer, out.byteOffset, nv * 8);
  if (compact || mode === "split") {
    // Within each attribute, references grow from the beginning of the field
    // and new values from the end. This separates small indices and mantissas
    // without a second page table. Everything here operates on integer bits.
    const dict = new Uint32Array(decode ? 0 : 65536);
    const xref = new Uint32Array(nv);
    for (let i = 7; i < nv * 8; i += 8) {
      if (!decode && src[i]) throw new Error("Unknown vertex layout");
      dst[i] = 0;
    }
    for (let j = 0; j < 7; j++) {
      if (!decode) dict.fill(0);
      let lo = j, hi = nv * 8 + j, large = j, last = 0;
      for (let k = 0; k < nv; k++) {
        const i = k * 8 + j;
        if (decode) {
          if (src[k * 8 + 7] & (1 << j)) {
            let code = src[lo];
            if (compact) {
              code &= 255;
              if (code >= 128) {
                code = (code & 127) | (src[large] >>> 8) << 7;
                large += 8;
              }
            }
            const d = code || (j === 2 ? xref[k] : 0);
            if (d > k || !d) throw new Error("Invalid split vertex reference");
            if (j === 0) xref[k] = d;
            dst[i] = dst[i - d * 8];
            lo += 8;
          } else {
            hi -= 8;
            dst[i] = j < 3 ? last + unzig(src[hi]) : last ^ src[hi];
          }
          last = dst[i];
        } else {
          const v = src[i], h = Math.imul(v, 0x9e3779b1) >>> 16, prior = dict[h] - 1;
          if (prior >= 0 && k - prior <= 65535 && src[prior * 8 + j] === v) {
            const d = k - prior;
            // Upright edges share both horizontal coordinates.
            if (j === 0) xref[k] = d;
            const code = j === 2 && d === xref[k] ? 0 : d;
            // The upper bytes for long distances occupy the first reference
            // words of the same plane. No literal is overwritten: large <= lo.
            if (compact && code >= 128) {
              dst[lo] = (code & 127) | 128;
              dst[large] |= (code >>> 7) << 8;
              large += 8;
            } else dst[lo] = code;
            dst[k * 8 + 7] |= 1 << j;
            lo += 8;
          } else {
            hi -= 8;
            dst[hi] = j < 3 ? zig(v - last) : v ^ last;
          }
          dict[h] = k + 1;
          last = v;
        }
      }
    }
  } else if (mode === "delta") {
    for (let j = 0; j < 7; j++) {
      let last = 0;
      for (let i = j; i < nv * 8; i += 8) {
        const a = src[i];
        dst[i] = decode ? last + unzig(a) : zig(a - last);
        last = decode ? dst[i] : a;
      }
    }
  } else {
    if (decode) {
      for (let i = 0; i < nv * 8; i += 8) {
        const mask = dst[i + 7]; dst[i + 7] = 0;
        for (let j = 0; j < 7; j++) {
          const word = dst[i + j];
          if (word && word <= 65535 && !(mask & (1 << j))) {
            if (word * 8 > i) throw new Error("Invalid vertex reference");
            dst[i + j] = dst[i - word * 8 + j];
          }
        }
      }
    } else {
      const dict = new Uint32Array(65536);
      for (let i = 7; i < nv * 8; i += 8) if (src[i]) throw new Error("Unknown vertex layout");
      for (let j = 0; j < 7; j++) {
        dict.fill(0);
        for (let i = j; i < nv * 8; i += 8) {
          const v = src[i];
          if (!v) continue;
          const h = Math.imul(v, 0x9e3779b1) >>> 16, previous = dict[h] - 1;
          if (previous >= 0 && i - previous <= 65535 * 8 && src[previous] === v) dst[i] = (i - previous) / 8;
          else if (v <= 65535) dst[i - j + 7] |= 1 << j;
          dict[h] = i + 1;
        }
      }
    }
  }
  // First encounters in each cluster are numbered consecutively. Give them
  // code zero and measure back from the next unused vertex for all others.
  let at = end;
  for (let k = 0; k < nc; k++) {
    const n = 3 * bytes[start + 64 * k + 60];
    if (at + n > bytes.length) throw new Error("Invalid cluster triangle count");
    let next = 0;
    for (let i = 0; i < n; i++) {
      const code = bytes[at], value = (next - code) & 255;
      out[at++] = value;
      if (next === (decode ? value : code)) next++;
    }
  }
  return out;
}

/** Ray shapes use a different vertex order. Leave tint and emissive bytes as
 *  runs, then predict indices and each coordinate at their original precision.
 *  Deltas wrap at their word size and are reversible across the 16-bit seam. */
export function predictShell(raw: Uint8Array, vertices: number, indices: number, decode: boolean): Uint8Array {
  const colors = vertices * 4, wide = vertices > 65535, stride = wide ? 4 : 2;
  const base = colors + indices * stride, end = base + 6 * vertices;
  if (![vertices, indices].every(n => Number.isSafeInteger(n) && n >= 0) || end > raw.length) throw new Error("Invalid ray shape");
  const out = new Uint8Array(raw.length), src = new DataView(raw.buffer, raw.byteOffset, raw.length);
  const dst = new DataView(out.buffer);
  out.set(raw.subarray(0, colors)); out.set(raw.subarray(end), end);
  // Unaligned positions after 16-bit indices are legal in the shell format.
  const numbers = (offset: number, step: number, n: number, plane: number, u32: boolean) => {
    let last = 0;
    for (let i = 0; i < n; i++) {
      const a = offset + i * step, p = plane + i;
      if (decode) {
        let v = raw[p] | raw[p+n] << 8;
        if (u32) v |= raw[p+2*n] << 16 | raw[p+3*n] << 24;
        last = (last + unzig(v)) & (u32 ? -1 : 65535);
        if (u32) dst.setUint32(a, last, true);
        else dst.setUint16(a, last, true);
      } else {
        const v = u32 ? src.getUint32(a, true) : src.getUint16(a, true);
        const d = v - last, z = zig(u32 ? d : (d << 16) >> 16);
        out[p] = z; out[p+n] = z >>> 8;
        if (u32) { out[p+2*n] = z >>> 16; out[p+3*n] = z >>> 24; }
        last = v;
      }
    }
  };
  numbers(colors, stride, indices, colors, wide);
  for (let k = 0; k < 3; k++) numbers(base + k * 2, 6, vertices, base + k * 2 * vertices, false);
  return out;
}
