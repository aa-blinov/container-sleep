# Architecture

Container Sleep is a pure lifecycle engine with a browser shell that ticks it. The engine knows environments, rates, idle budgets and wake latencies; the shell knows buttons, bars and localStorage. Time is always an explicit argument, which is what makes a weekend of idleness testable in milliseconds and rehearsable in fast-forward.

## The model

`src/lib/containersleep.js` defines environments with hourly rates and an `allowSleep` policy flag: development and staging may sleep, production may not (the minimum-instances-running rule). Sleep modes carry their resume latencies, stop (cold start, seconds) versus suspend (fast resume), mirroring Fly.io's documented stop/suspend trade-off. A container entry tracks status, last request time, sleep start, wake-ready time, queued requests, banked sleep milliseconds and sleep count.

Transitions live in three functions. `recordRequest` is the traffic path: on a sleeper it banks the slept duration, flips to `starting` with a timestamp for when it will be ready and queues the request; on a starter it only queues; on a running container it resets the idle clock. `sleepNow` forces sleep idempotently. `tickContainers` is the clock path: starters whose wake time passed become running and absorb their queue, and running containers past their idle timeout fall asleep, production exempt. Both return events, which the shell logs and toasts without re-deriving causes.

Savings are computed, never stored incrementally: `savedMs(container, now)` adds the in-progress sleep to the banked total, and `savedUsd` prices it at the environment rate. That keeps the displayed fleet total correct at any virtual instant, including mid-sleep.

## The shell

`App.svelte` ticks once per second with virtual now (real time plus a persisted offset), renders idle burn-down bars from `idleRemainingMs`, and persists containers, log and offset to localStorage. Fast-forward buttons move only the offset, so rehearsing a day never rewrites timestamps, and resetting the clock returns to real time with history intact. The seeded fleet covers every phase on first load, including a production database that demonstrates the exemption by simply never sleeping.

## How platforms do it

Fly.io's autostop/autostart stops or suspends Machines when the proxy sees no traffic (evaluated every few minutes, excess capacity only), starts them on the next request (about two seconds cold, a few hundred milliseconds suspended), and bills nothing for CPU/RAM while stopped. Its docs carry the two warnings this tool teaches: background work is invisible to the traffic-based stopper, and replicated database machines must keep autostop off because a stale primary can lose newer writes. Cloud Run scales to zero by default, keeps idle instances briefly (up to 15 minutes), triggers scale-from-zero only on requests, and charges for minimum instances kept warm. Container Sleep models exactly those semantics as inspectable state transitions; your proxy or runner executes them for real.

## Stack: Svelte plus the house kit

Svelte owns rendering and the kit owns the look, which keeps the framework out of the lifecycle: `src/lib/containersleep.js` stays plain dependency-free JavaScript that Node tests directly, including time travel. Vite is only the dev server and bundler for `dist/`, which GitHub Pages deploys; the relative `base` keeps that bundle working under the `/container-sleep/` sub-path. The `@monos/ui` dependency is pinned to a specific commit (see `AGENTS.md`) after upstream's newer tree broke `npm ci` peer resolution in CI.
