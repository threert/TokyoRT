// One copy of generation inputs per host. Workers share the same typed arrays.
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { serialize, deserialize } from "node:v8";
import { zstdCompressSync, zstdDecompressSync } from "node:zlib";
import { shared } from "../cached.ts";

export function writeArchive(file: string, value: unknown): void {
  const tmp = file + ".tmp." + process.pid;
  writeFileSync(tmp, zstdCompressSync(serialize(value)));
  renameSync(tmp, file);
}
export function readArchive<T>(file: string): T {
  return shared(deserialize(zstdDecompressSync(readFileSync(file))));
}
