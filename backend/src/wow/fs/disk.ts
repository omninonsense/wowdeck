/**
 * The engine's one way to the file system: everything in `backend/src`
 * imports file operations from here, never from `node:fs`,
 * `node:fs/promises`, `Bun.file` or `Bun.write` directly (a test keeps it
 * that way).
 *
 * Off DroidDeck's native runtime each export is the runtime's own function,
 * unwrapped. Under it, each path argument goes through `guest-paths.ts`
 * first, and the paths a call returns go back, so callers keep using guest
 * paths (`/root/...`) everywhere. Add a function here, with the positions of
 * its path arguments, before using it anywhere else.
 */

import * as nodeFs from "node:fs";
import * as nodeFsp from "node:fs/promises";
import { guestPathsFor } from "./guest-paths";

export type { Dirent, Stats } from "node:fs";
export type { FileHandle } from "node:fs/promises";

const paths = guestPathsFor(process.env, (path) => {
  try {
    return nodeFs.realpathSync(path);
  } catch {
    return path;
  }
});

// `any` lets F keep every overload of the function it wraps.
type Fn = (...args: any[]) => any;

/** `fn` with the path arguments at `indexes` mapped to where the kernel finds them. */
function at<F extends Fn>(fn: F, ...indexes: number[]): F {
  if (!paths) return fn;
  return ((...args: unknown[]) => {
    for (const i of indexes) {
      const arg = args[i];
      if (typeof arg === "string") args[i] = paths.toHost(arg);
    }
    return fn(...args);
  }) as F;
}

/** As `at`, and the path `fn` returns, or resolves to, mapped back to a guest path. */
function returningPath<F extends Fn>(fn: F, ...indexes: number[]): F {
  if (!paths) return fn;
  const mapped = at(fn, ...indexes);
  const back = (result: unknown) => (typeof result === "string" ? paths.toGuest(result) : result);
  return ((...args: unknown[]) => {
    const result = mapped(...args);
    return result instanceof Promise ? result.then(back) : back(result);
  }) as F;
}

// node:fs, synchronous and streams
export const { constants } = nodeFs;
export const accessSync = at(nodeFs.accessSync, 0);
export const chmodSync = at(nodeFs.chmodSync, 0);
export const closeSync = nodeFs.closeSync;
export const createReadStream = at(nodeFs.createReadStream, 0);
export const existsSync = at(nodeFs.existsSync, 0);
export const fstatSync = nodeFs.fstatSync;
export const fsyncSync = nodeFs.fsyncSync;
export const linkSync = at(nodeFs.linkSync, 0, 1);
export const lstatSync = at(nodeFs.lstatSync, 0);
export const mkdirSync = returningPath(nodeFs.mkdirSync, 0);
export const openSync = at(nodeFs.openSync, 0);
export const readdirSync = at(nodeFs.readdirSync, 0);
export const readFileSync = at(nodeFs.readFileSync, 0);
export const readSync = nodeFs.readSync;
export const renameSync = at(nodeFs.renameSync, 0, 1);
export const rmdirSync = at(nodeFs.rmdirSync, 0);
export const rmSync = at(nodeFs.rmSync, 0);
export const statSync = at(nodeFs.statSync, 0);
export const unlinkSync = at(nodeFs.unlinkSync, 0);
export const watch = at(nodeFs.watch, 0);
export const writeFileSync = at(nodeFs.writeFileSync, 0);
export const writeSync = nodeFs.writeSync;

// node:fs/promises
export const access = at(nodeFsp.access, 0);
export const copyFile = at(nodeFsp.copyFile, 0, 1);
export const lstat = at(nodeFsp.lstat, 0);
export const mkdir = returningPath(nodeFsp.mkdir, 0);
export const mkdtemp = returningPath(nodeFsp.mkdtemp, 0);
export const open = at(nodeFsp.open, 0);
export const opendir = at(nodeFsp.opendir, 0);
export const readdir = at(nodeFsp.readdir, 0);
export const readFile = at(nodeFsp.readFile, 0);
export const readlink = at(nodeFsp.readlink, 0);
export const realpath = returningPath(nodeFsp.realpath, 0);
export const rename = at(nodeFsp.rename, 0, 1);
export const rm = at(nodeFsp.rm, 0);
export const rmdir = at(nodeFsp.rmdir, 0);
export const stat = at(nodeFsp.stat, 0);
export const statfs = at(nodeFsp.statfs, 0);
/** `symlink(target, path)`: the target is the link's text and stays as given. */
export const symlink = at(nodeFsp.symlink, 1);
export const unlink = at(nodeFsp.unlink, 0);
export const writeFile = at(nodeFsp.writeFile, 0);

// Bun
/** `Bun.file`. */
export const bunFile = at(Bun.file, 0);
/** `Bun.write`: a path destination is mapped; a `bunFile(...)` destination already is. */
export const bunWrite = at(Bun.write, 0);
