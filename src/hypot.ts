/** The length of a vector. `Math.hypot` also gets numbers near the ends of the range right, and takes ten times as long. */
export const hypot = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);
