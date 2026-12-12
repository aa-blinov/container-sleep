# Product

<!-- impeccable:product-schema 1 -->

## Platform

Web. A single-page control-plane simulator that runs entirely in the browser and is published on GitHub Pages. It models container lifecycle without touching any real infrastructure; execution belongs to the user's proxy or runner.

## Users

Developers and platform engineers running dev and staging containers that sit idle 22 hours a day, plus anyone evaluating scale-to-zero settings (`auto_stop_machines`, Cloud Run minimum instances) before flipping them on a real deployment.

## Product Purpose

Container Sleep rehearses the scale-to-zero contract: idle containers stop themselves, incoming requests wake them, production stays warm, and every transition is logged with its cost consequence. Success is an operator who has already watched a weekend of idleness, a Monday-morning cold start and an exempt production database play out in fast-forward, instead of discovering them in the bill.

## Positioning

Platforms implement scale-to-zero themselves (Fly Machines autostop/autostart with stop or suspend, Cloud Run scaling to zero with minimum instances as the opt-out), and their docs carry the caveats that matter: background work is invisible to the proxy, replicated databases must not autostop, suspend is not a guaranteed warm restart. Container Sleep is the rehearsal room for those policies: the same lifecycle as a pure, inspectable state machine you can fast-forward, poke with synthetic requests, and read the savings off directly.

## Operating Context

The engineer registers the dev and staging fleet they run, sets idle timeouts per environment, fast-forwards a day to see what would have slept and saved, sends requests to sleeping containers to watch cold starts queue, then takes the verified policy values to their Fly or Cloud Run configuration.

## Capabilities and Constraints

Confirmed capabilities:

- Fleet registry with per-container environment, idle timeout and sleep mode (stop versus suspend resume time).
- Automatic sleep on idle timeout with an idle burn-down bar per running container; production exempt by policy.
- Wake on request: sleeping containers start waking and queue requests until ready; suspend resumes faster than stop cold-starts.
- Simulated clock with hour/day fast-forward and reset; tape, log and offset persist in browser storage.
- Savings accounting per container at environment rates, banked sleep time and a fleet total in the header.
- Seeded demo fleet covering running, sleeping, starting, exempt-production and about-to-sleep states. Light/dark themes from the house kit.
- Local execution path: mapping JSON export from the UI plus a bundled Docker watcher (`scripts/watcher.py`) that stops or pauses idle Compose services by CPU activity, with Fly.io and Cloud Run settings documented in `docs/local-setup.md`.

Constraints that future work must preserve:

- Production never auto-sleeps. The exempt policy is the minimum-instances-running rule made visible; removing it silently would teach the wrong default.
- Wake happens on request only. Timers, cron and background loops invisible to the proxy are documented as needing a wake-up request or a warm minimum, exactly as platform docs warn.
- Savings are estimates from stated per-hour rates, labeled as such. Sleep time banks only while asleep, and manual sleep counts the same as idle sleep.
- The simulation is a control plane: nothing here stops or starts a real container, and the UI footer says so.

Explicitly not built, and not to be assumed: an actual proxy or webhook receiver, real infrastructure connections of any kind, per-request latency measurement on live traffic, replica-aware safety checks beyond the documented policy panel, and any autoscaling beyond the one-to-zero transition.

## Brand Commitments

The name Container Sleep in the top bar (`container-sleep`) with the descriptor "Stop idle. Wake on request." The voice is plain and operational: buttons say "Sleep now" and "Request", transitions say "went to sleep (idle)". The state vocabulary (Running, Starting, Sleeping, Suspended) mirrors platform terminology on purpose, because the page exists to rehearse platform behavior.

## Evidence on Hand

Real and verifiable in this repository: the running simulator (`src/App.svelte` on `@monos/ui`), the pure lifecycle module and its unit tests (`tests/container-sleep.test.mjs`, 8 checks), the production build into `dist/`, the screenshot in `docs/screenshots/main.png`, and the deployed site at <https://aa-blinov.github.io/container-sleep/>. Platform behavior referenced in the policies panel follows Fly.io autostop/autostart documentation and Cloud Run minimum-instances documentation, linked from `docs/architecture.md`.

Not on hand, and not to be invented: measured cold-start times or savings from any real deployment (the rates and wake latencies here are illustrative model values, labeled by the footer), user counts, or testimonials. There is no telemetry in the product.

## Product Principles

1. **Sleep is the default, warmth is the exception you pay for.** The fleet should drift toward sleeping unless a policy says otherwise.
2. **A request is a wake-up call, not a hope.** Queued-while-starting behavior is visible state, because cold starts are where latency surprises live.
3. **Production stays awake on purpose.** Exemption is a policy with a reason (minimum instances, replicated databases), printed where the exemption happens.
4. **Built on the house kit.** Chrome comes from `@monos/ui`; the lifecycle engine stays framework-free underneath so Node tests pin semantics.
5. **Simulation honesty.** This page models the control plane; it never pretends to have stopped anything real.

## Accessibility & Inclusion

Containers are listed as labeled groups with status in text, actions are named buttons reachable by keyboard, idle progress is duplicated as words ("sleeps in 27m"), and themes come from the kit with a persisted choice. Known limits, stated honestly: burn-down bars update every second, which is visual noise for screen readers mitigated by the textual remaining time beside each bar, and the simulated clock's fast-forward buttons are the intended way to experience long idles without waiting.
