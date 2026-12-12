/**
 * Where a path lives under DroidDeck's native runtime (DroidDeck 0.8 and
 * later), which runs the Linux side without proot. Its `LD_PRELOAD` hook
 * maps absolute guest paths (`/root/...`) into the rootfs for every C
 * library call, but Bun makes most file system calls directly, so the
 * kernel sees the guest path and answers ENOENT. `disk.ts` maps each path
 * through this view before such a call and maps the paths a call returns
 * back, so the rest of the engine keeps seeing guest paths.
 *
 * The rules follow the hook's `rewrite_path_in_root`
 * (Droid-Deck/DroidDeck `tools/nativeguest/hook/paths.c`), minus what the
 * engine never meets: `/proc/<pid>/root`, `/dev/shm` and links inside a
 * mounted folder. Pure string functions, so tests check them directly.
 */

export interface GuestPaths {
  /** The path the kernel finds for guest path `path`. */
  toHost(path: string): string;
  /** The guest path for a path the kernel returned (realpath, mkdtemp). */
  toGuest(path: string): string;
}

interface Bind {
  /** Where the folder really is. */
  src: string;
  /** Where the guest sees it. */
  dst: string;
  /** `src` as the kernel reports it, when that differs (`/data/user/0` is a link). */
  canonical: string;
}

/** Android's own mounts, which the hook never redirects into the rootfs. */
const ANDROID_PATHS = [
  "/apex", "/config", "/d", "/data", "/dev", "/linkerconfig", "/odm", "/oem", "/proc",
  "/product", "/sdcard", "/storage", "/sys", "/system", "/system_ext", "/vendor",
];

const under = (path: string, prefix: string) =>
  path === prefix || path.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`);

const trimSlashes = (path: string) => path.replace(/(.)\/+$/, "$1");

/**
 * The view for an environment, or `undefined` outside DroidDeck's native
 * runtime (SteamOS, a proot session), where paths need no mapping.
 * `canonical` is the kernel's name for a host path (`realpath`), or the
 * path itself when it has none.
 */
export function guestPathsFor(
  env: Record<string, string | undefined>,
  canonical: (path: string) => string,
): GuestPaths | undefined {
  const root = env.DDNATV_ROOT && trimSlashes(env.DDNATV_ROOT);
  if (!root?.startsWith("/") || root === "/") return undefined;
  const roots = [...new Set([root, canonical(root)])];
  const binds: Bind[] = [];
  for (const entry of (env.DDNATV_BINDS ?? "").split("|")) {
    const colon = entry.indexOf(":");
    const src = trimSlashes(colon < 0 ? entry : entry.slice(0, colon));
    const dst = trimSlashes(colon < 0 ? entry : entry.slice(colon + 1));
    if (!src.startsWith("/") || !dst.startsWith("/") || dst === "/") continue;
    binds.push({ src, dst, canonical: src === dst ? src : canonical(src) });
  }
  const identity = (b: Bind) => b.src === b.dst;

  const deepestFirst = [...binds].sort((a, b) => b.dst.length - a.dst.length);

  const toHost = (path: string): string => {
    if (!path.startsWith("/")) return path;
    const guest = path.replace(/^\/+/, "/");
    for (const b of deepestFirst) {
      if (under(guest, b.dst)) return identity(b) ? guest : b.src + guest.slice(b.dst.length);
    }
    if (roots.some((r) => under(guest, r))) return guest;
    for (const b of binds) {
      if (!identity(b) && (under(guest, b.src) || under(guest, b.canonical))) return guest;
    }
    if (ANDROID_PATHS.some((p) => under(guest, p))) return guest;
    return guest === "/" ? root : root + guest;
  };

  // A returned path goes back through the deepest of the rootfs and the
  // mounts whose source is outside it (inside it are DroidDeck's stand-ins
  // for /proc and /sys files); of one folder's mounts, through the first
  // listed, which the hook takes as the folder's guest path.
  const back = [
    ...roots.map((from) => ({ from, to: "", order: -1 })),
    ...binds
      .map((b, order) => ({ ...b, order }))
      .filter((b) => !roots.some((r) => under(b.canonical, r)))
      .flatMap((b) => [...new Set([b.src, b.canonical])].map((from) => ({ from, to: b.dst, order: b.order }))),
  ].sort((a, b) => b.from.length - a.from.length || a.order - b.order);

  const toGuest = (path: string): string => {
    if (!path.startsWith("/")) return path;
    const mount = back.find((m) => under(path, m.from));
    return mount ? mount.to + path.slice(mount.from.length) || "/" : path;
  };

  return { toHost, toGuest };
}
