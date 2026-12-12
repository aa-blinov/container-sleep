# AGENTS.md — agent context for `container-sleep`

Container Sleep is a scale-to-zero control-plane simulator: register containers per environment, watch idle containers stop themselves at their timeout, wake them with incoming requests (queued while starting), bank the savings, and fast-forward a simulated clock to rehearse weekends of idleness. Production never auto-sleeps.

## Run / build / test

```bash
npm ci                            # install from the committed lockfile (Node >= 20)
npm run dev                       # Vite dev server
npm test                          # node tests/container-sleep.test.mjs
npm run check                     # svelte-check over src/**/*.svelte
npm run build                     # production build into dist/
npm run preview                   # serve the production build locally
python ../golden-repo/scripts/housecheck.py --strict .   # house standard check
```

On this machine the sibling `golden-repo` directory is empty and the standard lives in `../_ref/golden-repo`, so the local command is `python ../_ref/golden-repo/scripts/housecheck.py --strict .`. In CI the pinned `house-style` workflow runs the same checker from `aa-blinov/golden-repo`.

## Where things live

| Path | What it is |
| --- | --- |
| `src/lib/containersleep.js` | Pure lifecycle model: environments and rates, sleep modes, idle ticking, request wake/queueing, savings accounting, seed fleet. No DOM. |
| `src/App.svelte` | The browser shell on `@monos/ui`: register form, fleet rows with idle bars, simulated clock, activity log, policies panel, localStorage persistence. |
| `src/app.css` | Kit styles import plus Tailwind directives and the theme-switch guard. |
| `src/main.js` | Mounts `App.svelte`. Nothing else. |
| `scripts/watcher.py` | Local executor for Docker Compose fleets: polls CPU activity, stops/pauses idle services from the UI-exported mapping, wakes on demand. `--dry-run` prints commands only. |
| `examples/` | Runnable starter compose stack and example mapping for the watcher. |
| `tests/container-sleep.test.mjs` | Plain-Node unit tests for transitions, wake queueing, exemptions and savings. |

## Commands

- `npm run dev` starts the Vite dev server.
- `npm test` runs the unit tests directly with Node, no bundling.
- `npm run check` runs `svelte-check`.
- `npm run build` produces the production bundle in `dist/` for GitHub Pages.

## Traps

- **Production is exempt by policy, not by accident.** `envOf(...).allowSleep` is false for production and `tickContainers` skips it. This mirrors minimum-instances-running on real platforms; removing the exemption without rewriting `PRODUCT.md` teaches exactly the wrong default.
- **Wake completes through `starting`, never instantly.** A request to a sleeper sets `wakeReadyAt` from the sleep mode (stop: seconds, suspend: a fraction of that, per Fly.io's documented timings) and queues in `pendingRequests`. Collapsing starting into running would erase cold starts, which are the latency this tool exists to rehearse.
- **Savings bank at wake, but display accrues live.** `savedMs` in storage only grows when a sleeper wakes; the displayed figure adds current sleep duration on the fly via `savedMs(container, now)`. Do not "simplify" this into mutating stored values on every tick.
- **The clock is an offset, not rewritten timestamps.** Entries store real timestamps; `offsetMs` shifts only the UI's now. Persisting the offset means a refreshed page continues the rehearsal instead of resurrecting expired sleepers. Reset returns to real time without rewriting history.
- **Background work is invisible to the proxy.** Containers doing cron or async jobs look idle to a traffic-based stopper (Fly.io documents this failure mode at length). The policies panel states the mitigation (wake-up request or warm minimum); do not add a hidden "busy" flag that pretends traffic detection can see CPU work it cannot.
- **`@monos/ui` is pinned to a commit**, deliberately: `"@monos/ui": "github:aa-blinov/monos-ui#78158dc01b46833d3f8b56b0922babf1985eaf91"` (the 2.1.0 tree the siblings were built against). Unpinned, CI's npm re-resolves git-head metadata and upstream's newer dev tree (tailwind v4 in devDependencies against a `^3.4.0` peer) fails `npm ci` with ERESOLVE. Bump the pin deliberately, with a build and CI run to prove it. Locally, install with `npm install --allow-git all` if your npm refuses git dependencies.
- **Reach for a kit component before hand-rolling.** Custom markup stays for fleet rows and burn-down bars; a second lookalike select next to a kit one is a defect.
- **The watcher approximates activity with CPU percent.** That is a local stand-in for proxy traffic detection, not the real signal: a cheap-response server can look idle while busy. Real wake-on-traffic belongs in front with a proxy calling `watcher.py wake`; see `docs/local-setup.md`.

## Style / safety rails

- **Comments explain *why*, never *what*.**
- **No emojis**, in any file. The house style bans them and the checker fails the build.
- **Keep `src/lib/containersleep.js` DOM-free and clock-free** (time is always an argument) so `npm test` runs under plain Node.
- **Simulation honesty.** The page models the control plane only; it never stops, starts or connects to a real container, and the footer says so.
