/**
 * Path mapping under DroidDeck's native runtime (#396): the environment is
 * a trimmed copy of a DroidDeck 0.8 session's, and `canonical` stands in
 * for realpath (`/data/user/0` is a link to `/data/data`).
 */

import { describe, expect, test } from "bun:test";
import { guestPathsFor } from "../src/wow/fs/guest-paths";

const ROOT = "/data/data/com.droiddeck.launcher/files/linuxfs";
const APP = "/data/user/0/com.droiddeck.launcher";
const BINDS = [
  "/dev:/dev",
  "/proc:/proc",
  "/sys:/sys",
  `${APP}/files/linuxfs/etc/droiddeck-device-controls/backlight:/sys/class/backlight`,
  `${APP}/files/linuxfs/etc/droiddeck/empty:/sys/fs/selinux`,
  `${APP}/files:${APP}/files`,
  `${APP}/files/.wayland-rt:/run/droiddeck`,
  "/storage/emulated/0:/storage/emulated/0",
  "/system/fonts:/usr/local/share/fonts/android",
  "/storage/emulated/0:/root/Storage",
  "/storage/emulated/0:/sdcard",
].join("|");

const canonical = (path: string) => path.replace(/^\/data\/user\/0\//, "/data/data/");
const env = { DDNATV_ROOT: ROOT, DDNATV_BINDS: BINDS };

describe("guestPathsFor", () => {
  test("is undefined outside DroidDeck's native runtime", () => {
    expect(guestPathsFor({}, canonical)).toBeUndefined();
    expect(guestPathsFor({ DDNATV_ROOT: "" }, canonical)).toBeUndefined();
    expect(guestPathsFor({ DDNATV_ROOT: "/" }, canonical)).toBeUndefined();
  });

  const paths = guestPathsFor(env, canonical)!;

  test("maps a guest path into the rootfs", () => {
    expect(paths.toHost("/root/homebrew/data/wowdeck")).toBe(`${ROOT}/root/homebrew/data/wowdeck`);
    expect(paths.toHost("/root/Games/Stores/Battle.net/World of Warcraft/_retail_")).toBe(
      `${ROOT}/root/Games/Stores/Battle.net/World of Warcraft/_retail_`,
    );
    expect(paths.toHost("/tmp")).toBe(`${ROOT}/tmp`);
    expect(paths.toHost("//etc//os-release")).toBe(`${ROOT}/etc//os-release`);
    expect(paths.toHost("/")).toBe(ROOT);
  });

  test("maps a mounted folder to its source", () => {
    expect(paths.toHost("/root/Storage/Download/addon.zip")).toBe("/storage/emulated/0/Download/addon.zip");
    expect(paths.toHost("/run/droiddeck/socket")).toBe(`${APP}/files/.wayland-rt/socket`);
    expect(paths.toHost("/sys/class/backlight/panel")).toBe(
      `${APP}/files/linuxfs/etc/droiddeck-device-controls/backlight/panel`,
    );
  });

  test("leaves Android's own paths, identity mounts and host paths alone", () => {
    for (const path of [
      "/proc/self/fd/3",
      "/dev/null",
      "/storage/emulated/0/Download",
      `${ROOT}/root/x`,
      `${APP}/files/linuxfs/root/x`,
      "/system/fonts/Roboto.ttf",
    ]) {
      expect(paths.toHost(path)).toBe(path);
    }
  });

  test("leaves relative paths alone", () => {
    expect(paths.toHost("Interface/AddOns")).toBe("Interface/AddOns");
    expect(paths.toGuest("Interface/AddOns")).toBe("Interface/AddOns");
  });

  test("a prefix only matches whole folder names", () => {
    expect(paths.toHost("/system_extra/x")).toBe(`${ROOT}/system_extra/x`);
    expect(paths.toHost("/root/Storagebox")).toBe(`${ROOT}/root/Storagebox`);
  });

  test("maps a returned path back to the guest path", () => {
    expect(paths.toGuest(`${ROOT}/root/homebrew/data/wowdeck/tmp-abc`)).toBe("/root/homebrew/data/wowdeck/tmp-abc");
    expect(paths.toGuest("/data/data/com.droiddeck.launcher/files/session")).toBe(
      "/data/data/com.droiddeck.launcher/files/session",
    );
    expect(paths.toGuest(ROOT)).toBe("/");
    expect(paths.toGuest(`${APP}/files/.wayland-rt/socket`)).toBe("/run/droiddeck/socket");
    expect(paths.toGuest("/proc/self/exe")).toBe("/proc/self/exe");
  });

  test("of one folder's mounts, the first listed is its guest path", () => {
    expect(paths.toGuest("/storage/emulated/0/Download")).toBe("/storage/emulated/0/Download");
  });

  test("a rootfs file a mount stands in for keeps its rootfs path", () => {
    expect(paths.toGuest(`${ROOT}/etc/droiddeck/empty`)).toBe("/etc/droiddeck/empty");
  });

  test("round-trips guest paths", () => {
    for (const path of ["/root/homebrew/data/wowdeck/state.json", "/root/Storage/Download", "/run/droiddeck/x", "/opt"]) {
      const back = paths.toGuest(paths.toHost(path));
      expect(paths.toHost(back)).toBe(paths.toHost(path));
    }
  });
});
