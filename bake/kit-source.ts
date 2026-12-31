import { join } from "node:path";
import type { MeshRecord, PackIndex } from "@threert/three/virtual";

/** Only a publisher's working directory may refer to the sculpture cache.
 * In a native pack, offsets refer to a self-contained kit.bin as usual. */
export const LOCAL_KIT = "cached-pieces-v1";
export function cachedPiece(index: PackIndex, mesh: MeshRecord) {
  if (index.file !== LOCAL_KIT) return;
  const key = (index.user as Record<string, string> | undefined)?.[mesh.name];
  if (!key || !/^[0-9a-f]{16}$/.test(key) || !/^[\w][\w.-]*$/.test(mesh.name) || mesh.offset !== 0) {
    throw new Error("Invalid local kit reference for " + mesh.name);
  }
  return join("cache", "kit", mesh.name + "-" + key + ".bin");
}
