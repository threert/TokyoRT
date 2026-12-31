import * as THREE from "three/webgpu";
import type { Clock } from "./clock.ts";

/** What the device can do. A browser gives a page the least that all devices have, 128 MB to a buffer, unless it asks for more. */
export async function limits(): Promise<Record<string, number> | undefined> {
  if ((globalThis as any).ThreeRT || !navigator.gpu) return undefined; const a = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }), of = a?.limits as unknown as Record<string, number>;
  return a ? Object.fromEntries(["maxBufferSize", "maxStorageBufferBindingSize", "maxStorageBuffersPerShaderStage", "maxSampledTexturesPerShaderStage", "maxColorAttachmentBytesPerSample", "maxTextureArrayLayers"].filter(k => of[k] !== undefined).map(k => [k, of[k]])) : undefined;
}

export class SkyLight {
  /** Where no rays go to the sky, its light comes from a picture of it, soft to several degrees. That is made anew when the light has
   *  changed so far that one would see it, and brighter or darker by as much as is missing in between. */
  update(clock: Clock, scene: THREE.Scene, up: number) {
    const { sky, to, cover } = clock, { made } = this, low = 1 - Math.min(1, Math.max(0, (up - 25) / 120)); sky.skyline.value = low; const now = Math.max(1e-5, sky.irradiance.r + sky.irradiance.g + sky.irradiance.b), ratio = now / made.light;
    if (++made.age > 8 && (Math.abs(Math.log(ratio)) > 0.05 || made.to.distanceToSquared(to) > 6e-4 || Math.abs(cover - made.cover) > 0.04 || Math.abs(low - made.low) > 0.08)) { sky.environment.needsPMREMUpdate = true; Object.assign(made, { light: now, cover, low, age: 0 }); made.to.copy(to); }
    // What walls and streets give back is missing here. By day the sky makes up for it, by night nothing would.
    scene.environmentIntensity = Math.min(4, Math.max(0.25, now / made.light)) * (1 + 2.6 * clock.night);
  }
  private readonly made = { light: 1, cover: -1, low: -1, age: 99, to: new THREE.Vector3() };
}
