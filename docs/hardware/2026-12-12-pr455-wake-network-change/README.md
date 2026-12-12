# PR #455: update check after a wake that changed network (issue #397, row L-3c), on the Steam Deck

Continuation report. Both passes ran 2026-12-12 on the owner's Steam Deck. Neither brief named a target, so both used `deck`. The first pass deployed the build, took a Wi-Fi baseline and stopped for the owner, because the dock, sleep and undock steps are physical. The owner did those steps, and the second pass read the engine log over SSH. L-3c passed.

## Build

- Branch `fix/397-check-fresh-connections`, head `957578b` ("Check for updates: the folder scan's source requests are check requests too").
- Engine change, deployed with `deck up --engine`: `up: deployed engine · backup /home/deck/homebrew/data/wowdeck/test-backups/2026-12-12-165741-194140 · reloaded 1.4.0, engine pid 34554→36425`.
- Identified by hash. The Deck's `dist/index.js` is sha256 `d99c33197de894f5…`, the same as the local build. The Deck's `bin/wowdeck-x86_64` (`ee6a90908cd138cd…`, written 17:57:48) differs from the local `backend/out` binary (`b7c761ee32472f67…`) because `up` runs patchelf on it.
- WoW was not running before the deploy (`pgrep` found no `Wow*.exe`). The Deck was on Wi-Fi (`wlan0 10.10.1.39`) with no Ethernet.
- `deck down` ran after the baseline: autoUpdate is on again and the tunnel is closed. The tested build stays installed.
- Second pass, 18:05, over plain SSH to `10.10.1.39` (no `deck up`, no tunnel). The same engine process (pid 36425) still ran, and both hashes were unchanged: `bin/wowdeck-x86_64` `ee6a90908cd138cd…` (written 17:57:48) and `dist/index.js` `d99c33197de894f5…`. The build had not been auto-updated. The Deck's `package.json` says `1.4.1-pr.383.12`, a leftover from 2026-12-10 that `up` doesn't rewrite, so the version string doesn't identify this build.

## Fixture installations

No addons were installed or removed. My Addons' refresh checks all three installations:

| Installation | Addons checked | Sources called |
| --- | --- | --- |
| Forever | 14 | CurseForge (10), TradeSkillMaster (2), WowUp Hub (1) |
| Forever Beta | 6 | CurseForge (6) |
| Classic Era | 33 | CurseForge (31), WowUp Hub (1), TradeSkillMaster (1) |

## Baseline: a check on a Deck that stayed on Wi-Fi

DEVICE 2026-12-12 17:58, method RPC (`addons.refresh` with `everyInstallation: true`, then `log-wait` since a log mark). Every source answered on its first attempt:

```
[check] Forever Beta: CurseForge, 6 addons, 1 request, 1 attempt, 0.1 s, ok
[check] Forever Beta: checked 6 addons in 1.1 s, 0 failed
[check] Classic Era: CurseForge, 31 addons, 1 request, 1 attempt, 0.2 s, ok
[check] Classic Era: WowUp Hub, 1 addon, 1 request, 1 attempt, 0.5 s, ok
[check] Classic Era: TradeSkillMaster, 1 addon, 0 requests, 0 attempts, 0.0 s, ok
[check] Classic Era: checked 33 addons in 2.2 s, 0 failed
[check] Forever: CurseForge, 10 addons, 1 request, 1 attempt, 0.1 s, ok
[check] Forever: TradeSkillMaster, 2 addons, 0 requests, 0 attempts, 0.0 s, ok
[check] Forever: WowUp Hub, 1 addon, 1 request, 1 attempt, 0.4 s, ok
[check] Forever: checked 14 addons in 1.4 s, 0 failed
```

## Claims

### L-3c: after Ethernet dock, sleep, undock and wake on Wi-Fi, the check takes about 2 s per installation: passed

DEVICE 2026-12-12, method UI (the owner pressed refresh in My Addons) with the engine log and `journalctl` read over SSH afterwards. The log is `~/homebrew/logs/wowdeck/2026-12-12 17.57.49.log`.

The journal shows this sequence:

| Time | Event |
| --- | --- |
| 18:01:19.9 | Ethernet (`enp4s0f3u1u2`, `10.10.1.33`) activated. NetworkManager made "Wired connection 1" the default IPv4 route. Wi-Fi stayed connected. |
| 18:01:27.5 to 18:01:31.8 | A check of all three installations, after the switch to the wired route |
| 18:01:43 | Suspend entry. Wi-Fi went down for sleep 11 s after the check ended. |
| 18:05:17 | Resume after 3 min 33 s. The kernel logged the USB Ethernet adapter's disconnect. |
| 18:05:18.4 | Wi-Fi joined. NetworkManager made it the default route. |
| 18:05:21.2 to 18:05:27.8 | The check after the wake, 4 s after resume |

An earlier check ran from 18:01:17 to 18:01:23 while the Ethernet came up. Its first requests finished before the wired route took over, so the 18:01:27 check is the one that ran docked.

The docked check (every source answered on its first attempt):

```
[check] Forever: CurseForge, 10 addons, 1 request, 1 attempt, 0.1 s, ok
[check] Forever: WowUp Hub, 1 addon, 1 request, 1 attempt, 0.4 s, ok
[check] Forever: checked 14 addons in 1.1 s, 0 failed
[check] Forever Beta: CurseForge, 6 addons, 1 request, 1 attempt, 0.1 s, ok
[check] Forever Beta: checked 6 addons in 1.0 s, 0 failed
[check] Classic Era: CurseForge, 31 addons, 1 request, 1 attempt, 0.2 s, ok
[check] Classic Era: WowUp Hub, 1 addon, 1 request, 1 attempt, 0.4 s, ok
[check] Classic Era: checked 33 addons in 2.2 s, 0 failed
```

The check after the wake on Wi-Fi:

```
[check] Forever: CurseForge, 10 addons, 1 request, 1 attempt, 0.3 s, ok
[check] Forever: TradeSkillMaster, 2 addons, 0 requests, 0 attempts, 0.0 s, ok
[check] Forever: WowUp Hub, 1 addon, 1 request, 1 attempt, 0.3 s, ok
[check] Forever: checked 14 addons in 2.1 s, 0 failed
[check] Forever Beta: CurseForge, 6 addons, 1 request, 1 attempt, 0.1 s, ok
[check] Forever Beta: checked 6 addons in 1.0 s, 0 failed
[check] Classic Era: CurseForge, 31 addons, 1 request, 1 attempt, 0.2 s, ok
[check] Classic Era: WowUp Hub, 1 addon, 1 request, 1 attempt, 0.4 s, ok
[check] Classic Era: TradeSkillMaster, 1 addon, 0 requests, 0 attempts, 0.0 s, ok
[check] Classic Era: checked 33 addons in 3.5 s, 0 failed
```

| Installation | Wi-Fi baseline | Docked | After the wake |
| --- | --- | --- | --- |
| Forever | 1.4 s | 1.1 s | 2.1 s |
| Forever Beta | 1.1 s | 1.0 s | 1.0 s |
| Classic Era | 2.2 s | 2.2 s | 3.5 s |

The whole check after the wake took 6.6 s. Every source answered on its first attempt in at most 0.4 s. No request timed out or retried, and no source failed.

The extra 1.3 s in Classic Era is local work, not network. Its CurseForge request started 2.8 s after the installation's turn began, against 1.5 s in the baseline, and the request itself took 0.2 s in both. The folder scan before the request took longer, probably because file caches were cold after the wake.

The retry path (`attempt n of 3`, the 12 s deadline per attempt, a failed source named within about 40 s) didn't run, because every source answered. `backend/tests/check-requests.test.ts` covers it.

Known limitation: the engine log doesn't record which interface carried a request. The docked check ran after NetworkManager made the wired connection the default route, so its requests went over Ethernet, but the log alone doesn't show that.
