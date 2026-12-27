import { City } from "../bake/city/data.ts";
const [a, b, more] = process.argv.slice(2), c = new City(process.env.CITY_TILES ?? (process.env.CITY && !/^city/.test(process.env.CITY) ? new URL("../data/city/tiles/centre", import.meta.url).pathname : "data/city/tiles/shinjuku")), p = s => { const [x, z, h] = s.split(",").map(Number); return [x, c.ground(x, z) + h, z]; };
console.log(JSON.stringify({ eye: p(a), look: p(b), ...JSON.parse(more) }));
