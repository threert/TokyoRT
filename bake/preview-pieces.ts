export const species = /^(leaf|tree)\.(ginkgo|zelkova|camphor|oak|mast|cherry)\d?$/;
export function previewPiece(piece: string) {
  // Match trunks and crowns. Preserve each tree's surveyed position, scale and rotation.
  if (species.test(piece)) {
    const name = piece.replace(/\d$/, "");
    return name.replace(/zelkova|oak|camphor/, "zelkova").replace(/cherry/, "ginkgo");
  }
  if (/^prop\.bicycle/.test(piece)) return "prop.bicycle";
  if (/^leaf\.(shrub|mound|litter|drift|weed|pots)\d/.test(piece)) return piece.replace(/\d$/, "1").replace("shrub1", "shrub");
  // A van would overhang the ends of a compact truck's parking space.
  if (piece === "car.carry") return piece;
  if (piece.startsWith("car.") && piece !== "car.lamp") return /van|truck|nv|bus/.test(piece) ? "car.nv" : "car.march";
  return piece;
}
