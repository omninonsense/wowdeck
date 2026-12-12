# The engine reaches the file system through one module

Accepted 2026-12-12, for DroidDeck's native runtime (#396).

DroidDeck 0.8 runs its Linux side without proot. A library it preloads
into every program (`LD_PRELOAD`) maps guest paths such as `/root/...` to
where they are on Android, but it only sees calls made through the C
library. Bun makes most file system calls directly. On a DroidDeck 0.8
phone, Bun's `readFile`, `writeFile`, `stat`, `readdir`, `rename`,
`unlink` and `Bun.file` all failed with ENOENT on guest paths, and
`mkdir` failed with EEXIST on a folder that exists. Only `mkdir`, `mkdtemp`
and `symlink` reached the preload. The engine crashed at start, in its
first `mkdir` of the data folder. With the Android-side paths, every one
of those calls worked.

The engine now reaches the file system only through
`backend/src/wow/fs/disk.ts`. It exports the `node:fs` and
`node:fs/promises` functions the engine uses, and `Bun.file` and
`Bun.write` as `bunFile` and `bunWrite`. A test fails when any other file
in `backend/src` imports `node:fs` or calls `Bun.file` or `Bun.write`.

Off DroidDeck's native runtime, each export is the runtime's own function,
not a wrapper, so SteamOS runs as before. When `DDNATV_ROOT` is set,
`disk.ts` maps each path argument through `guest-paths.ts` and
maps the paths `realpath`, `mkdtemp` and a recursive `mkdir` return back to
guest paths. The rest of the engine, the frontend and saved state see
only guest paths. The mapping follows the preload's own rules
(Droid-Deck/DroidDeck `tools/nativeguest/hook/paths.c`): the session's
mounts from `DDNATV_BINDS`, Android's own folders left alone, everything
else under the rootfs.

We rejected these:

- Tolerating EEXIST in `mkdir`, the first draft. The engine then failed
  at its next file read.
- Handing the engine Android paths from `main.py`, the reporter's
  workaround. The data folder works, but WoW folders, Steam libraries and
  picked folders reach the engine as guest paths from saved state and
  detection, and those still failed.
- Mapping paths where they enter the engine. There are many entry points,
  and the frontend would show Android paths.
- Replacing `fs` functions at start-up. That would hide the mapping from
  anyone reading the code that uses them.

Tests that fake a file system failure spy on `disk.ts`'s export (for
example `spyOn(disk, "bunFile")`) instead of on `Bun` or `node:fs`.
