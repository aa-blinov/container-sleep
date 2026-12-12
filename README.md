# Container sleep

Idle containers stop themselves and wake on the next request. Rehearse scale-to-zero policies in the browser before your proxy enforces them for real.

[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Live site](https://img.shields.io/badge/live_site-GitHub_Pages-blue)](https://aa-blinov.github.io/container-sleep/)

---

## Quick start

Hosted version: <https://aa-blinov.github.io/container-sleep/> — it opens on a seeded fleet (a running dev web, a suspended staging API, a starting worker, an exempt production database and a staging cache about to sleep). Press Request on the sleeper and watch it wake.

From a clean machine, with Node 20 or newer:

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (usually http://localhost:5173). The production build is `npm run build` into `dist/`, and `npm run preview` serves that build locally.

## What it does

- **Idle means asleep.** A running container that sees no request for its idle timeout stops (or suspends). The fleet list shows each container's idle budget burning down, and seconds later it sleeps.
- **Requests wake it.** Send a request to a sleeping container and it starts waking: requests queue while it boots, then land once it is running. Stop mode cold-starts in seconds; suspend mode resumes in a fraction of that, exactly the trade Fly.io documents for Machines.
- **Policies that matter.** Production containers never auto-sleep (the minimum-instances-running rule). The policies panel spells out the other two rules from platform docs: background work invisible to the proxy needs a wake-up request or a warm minimum, and replicated database machines must keep autostop off because a stale primary can lose newer writes.
- **Money, made visible.** Sleeping time is banked per container at its environment rate (dev, staging), and the fleet header totals saved dollars live as the simulated clock runs.
- **Time travel.** Fast-forward one hour or one day (or fall back to real time) to rehearse a weekend of idleness in seconds. Tape, log and clock offset persist in this browser between visits.
- **Light and dark themes.** Built from the house `@monos/ui` kit (gruvbox theme), remembered across visits.
- **Runs against your real containers.** Export the fleet mapping and drive local Docker with the bundled watcher (stop or pause by CPU activity, verified end to end), or copy the Fly.io / Cloud Run settings from `docs/local-setup.md`.

## Screenshots

| Fleet with a suspended staging API and an idle bar about to trip |
| :---: |
| ![Container Sleep fleet list with running, suspended and starting containers](docs/screenshots/main.png) |

## Configuration

| Option | Default | What it does |
| --- | --- | --- |
| Environment | Development | Rate and policy: development and staging may sleep; production never auto-sleeps. |
| Idle timeout | 30 minutes (5m to 8h presets) | Request-free time after which a container sleeps. |
| Sleep mode | Stop (cold start) | Stop boots in seconds; Suspend resumes in a fraction of that, with platform caveats. |
| Simulated clock | Real time + offset | +1 hour / +1 day fast-forward, persisted across visits. |

## How it works

All lifecycle logic is a pure module, `src/lib/containersleep.js`, with time as an explicit argument: `createContainer` stamps the idle clock, `recordRequest` resets it or starts a wake with queued requests, `sleepNow` forces sleep, and `tickContainers` applies idle timeouts and wake completions, returning transition events. Savings accrue from banked sleep duration at the environment rate, including time still being slept right now. `src/App.svelte` is the browser shell on `@monos/ui` components: a one-second tick drives the engine with virtual now (real time plus the persisted offset), renders idle burn-down bars, and logs every transition. This page models the control plane; your proxy or runner executes the real stop/start on incoming traffic, the same split Fly Proxy and Cloud Run implement server-side.

## Run it against real containers

The page models the control plane; execution paths by platform are documented in [docs/local-setup.md](docs/local-setup.md): three Fly.io settings lines for Fly Machines, min-instances tuning for Cloud Run, or the bundled `scripts/watcher.py` against your local Docker Compose stack using the mapping exported from the fleet panel (stop and suspend modes both verified against real Docker).

## Development

```bash
npm ci              # bootstrap, from the committed lockfile
npm test            # unit tests for lifecycle, wake queueing and savings
npm run check       # svelte-check over the Svelte sources
npm run build       # production build into dist/
npm run dev         # local development server
```

Before opening a pull request, also run the house-standard check from the `golden-repo` checkout (see `AGENTS.md`). CI runs the tests, the check and the build on every push and pull request; GitHub Pages deploys `dist/` from `main`.

## License

[MIT](LICENSE), © Alexander Blinov.
