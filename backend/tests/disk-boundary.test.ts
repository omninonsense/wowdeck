/**
 * The engine reaches the file system only through `wow/fs/disk.ts`, so
 * DroidDeck's native runtime sees every path mapped (#396). A direct
 * `node:fs` import or `Bun.file` / `Bun.write` call elsewhere would work on
 * SteamOS and fail only there.
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = join(import.meta.dir, "../src");
const ALLOWED = new Set(["wow/fs/disk.ts"]);
const DIRECT = [
  /^\s*import\s+(?!type\b)[^;]*?from\s+"(node:)?fs(\/promises)?"/m,
  /\bimport\(\s*"(node:)?fs(\/promises)?"\s*\)(?!\.)/,
  /\brequire\(\s*"(node:)?fs(\/promises)?"\s*\)/,
  /\bBun\.(file|write)\s*\(/,
];

test("only disk.ts touches node:fs, Bun.file and Bun.write", async () => {
  const offenders: string[] = [];
  for await (const path of new Bun.Glob("**/*.ts").scan(SRC)) {
    const name = relative(SRC, join(SRC, path));
    if (ALLOWED.has(name)) continue;
    const source = readFileSync(join(SRC, path), "utf8");
    if (DIRECT.some((pattern) => pattern.test(source))) offenders.push(name);
  }
  expect(offenders).toEqual([]);
});
